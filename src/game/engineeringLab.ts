import stages from '../../godot-farm/engineering_stages.json';

export const ENGINEERING_STAGES = stages;
export const CONTROL_SEQUENCES = [
  'Drive → Stop', 'Drive → Scan → Stop', 'Drive → Scan → Work → Stop', 'Work → Drive → Scan → Stop',
];
export function labCompleted(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const result: number[] = [];
  for (const [i, v] of value.slice(0, stages.length).entries()) {
    const s = stages[i];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < s.min || v > s.max || !evaluateLab(i, v, true).passed) break;
    result.push(v);
  }
  return result;
}
function detection(scores: number[], crops: number[], threshold: number) {
  const tp = scores.filter(x => x >= threshold).length, fp = crops.filter(x => x >= threshold).length;
  return { tp, fp, recall: tp / scores.length, precision: tp + fp ? tp / (tp + fp) : 0 };
}
export function evaluateLab(index: number, value: number, test = false): { passed: boolean; lines: string[] } {
  const stage = stages[index];
  if (!stage || !Number.isFinite(value) || value < stage.min || value > stage.max ||
    Math.abs((value-stage.min)/stage.step - Math.round((value-stage.min)/stage.step)) > 1e-7)
    return { passed: false, lines: [] };
  switch (stage.id) {
    case 'torque': {
      const force = value / 0.25;
      return { passed: force >= 80 && force <= 110, lines: [`Wheel force: ${force.toFixed(1)} N / 80–110 N`] };
    }
    case 'energy': {
      const left = 240 - 135 - 60 * value;
      return { passed: value >= .75 && left >= 30 - 1e-8, lines: [`Battery remaining: ${left.toFixed(1)} Wh / 30 Wh minimum`] };
    }
    case 'sensor': {
      const d = detection([96,87,78,69], [82,64,44,25], value);
      return { passed: d.tp >= 3 && d.fp <= 1, lines: [`Weeds: ${d.tp}/4 · crop false alarms: ${d.fp}/4`] };
    }
    case 'program':
      return { passed: value === 2, lines: [CONTROL_SEQUENCES[value] ?? 'Choose a sequence'] };
    case 'model': {
      const d = test ? detection([94,86,79,72], [76,61,41,20], value)
        : detection([97,90,81,73], [74,60,42,18], value);
      return { passed: d.precision >= .8 && d.recall >= .75,
        lines: [`${test ? 'Held-out test' : 'Calibration'} · precision ${Math.round(d.precision*100)}% · recall ${Math.round(d.recall*100)}%`] };
    }
  }
  return { passed: false, lines: [] };
}
export function labAccess(completed: number, level: number, deployed: boolean): string {
  const stage = stages[completed];
  if (!stage) return 'All engineering certificates earned.';
  if (level < stage.level) return `Reach farm level ${stage.level}.`;
  if (stage.id === 'model' && !deployed) return 'Deploy a rover from Robot Studio first.';
  return '';
}

/** Synthetic scores for the current field, not predictions from a real model. */
export function simulatedFieldScan(plots: string[], threshold: number) {
  const positive = [94,86,79,72], negative = [76,61,41,20];
  const detected: number[] = [];
  let targets=0, hits=0, falseAlarms=0;
  plots.forEach((state,i) => {
    if (state === 'locked') return;
    const ripe=state === 'ripe', score=(ripe ? positive : negative)[i%4];
    if (ripe) targets++;
    if (score < threshold) return;
    detected.push(i+1);
    if (ripe) hits++; else falseAlarms++;
  });
  return {detected, hits, targets, falseAlarms, missed:targets-hits};
}
