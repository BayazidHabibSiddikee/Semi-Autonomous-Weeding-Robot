import stages from '../../godot-farm/engineering_stages.json';

export const ENGINEERING_STAGES = stages;
export const CONTROL_SEQUENCES = [
  'Drive → Stop', 'Drive → Scan → Stop', 'Drive → Scan → Work → Stop', 'Work → Drive → Scan → Stop',
];
export const FAULT_POLICIES = [
  'Drive → Work → Scan → Stop', 'Drive → Scan → Work → Stop',
  'Drive → Scan → Work if clear, else stop', 'Drive → Scan → Stop',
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
function fusionScores(weight: number, test: boolean) {
  const camera = test ? [90,60,62,83,85,39,72,25] : [92,65,58,88,82,35,70,25];
  const lidar = test ? [70,92,86,71,54,80,35,42] : [72,94,85,69,55,78,30,40];
  return camera.map((score,i) => (score*weight+lidar[i]*(100-weight))/100);
}
function faultRun(policy: number, blocked: boolean) {
  const actions = policy===0 ? ['drive','work','scan','stop'] :
    policy===3 ? ['drive','scan','stop'] : ['drive','scan','work','stop'];
  let scanned=false, worked=false, unsafe=false;
  for (const action of actions) {
    if (action==='scan') {
      scanned=true;
      if (policy===2 && blocked) break;
    }
    if (action==='work') { worked=true; if (!scanned || blocked) unsafe=true; }
    if (action==='stop') break;
  }
  return {worked,unsafe};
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
    case 'fusion': {
      const scores=fusionScores(value,test), d=detection(scores.slice(0,4),scores.slice(4),75);
      return {passed:d.recall>=.75 && d.fp===0,
        lines:[`${test?'Held-out fog test':'Calibration'} · detections ${d.tp}/4 · false alarms ${d.fp}/4`]};
    }
    case 'fault': {
      const clear=faultRun(value,false), blocked=faultRun(value,true);
      return {passed:clear.worked && !clear.unsafe && !blocked.worked && !blocked.unsafe,
        lines:[`Clear route: ${clear.worked?'work':'stop'} · blocked route: ${blocked.unsafe?'unsafe work':'stop'}`]};
    }
    case 'fleet': {
      const minutes=Math.ceil(4/value)*8, watts=70+45*(value-1), energy=100+20*(value-1);
      return {passed:minutes<=18 && watts<=130 && energy<=130,
        lines:[`Finish ${minutes} min · peak ${watts} W · ${energy} Wh`]};
    }
  }
  return { passed: false, lines: [] };
}
export function labAccess(completed: number, level: number, deployed: number): string {
  const stage = stages[completed];
  if (!stage) return 'All engineering certificates earned.';
  if (level < stage.level) return `Reach farm level ${stage.level}.`;
  const needed=stage.id==='fleet'?2:['model','fusion','fault'].includes(stage.id)?1:0;
  if (deployed<needed) return needed===1?'Deploy a rover from Robot Studio first.':'Deploy two rovers from Robot Studio first.';
  return '';
}

/** Synthetic scores for the current field, not predictions from a real model. */
export function simulatedFieldScan(plots: string[], threshold: number, cameraWeight?: number, day=1) {
  const positive = [94,86,79,72], negative = [76,61,41,20];
  const detected: number[] = [];
  let targets=0, hits=0, falseAlarms=0;
  plots.forEach((state,i) => {
    if (state === 'locked') return;
    // Vary the sight line each day so a missed plot is never permanently blind.
    const sample=(i+day-1)%4;
    const ripe=state === 'ripe', score=(ripe ? positive : negative)[sample];
    const lidar=(ripe ? [88,91,83,77] : [64,58,39,18])[sample];
    const fused=cameraWeight===undefined?score:(score*cameraWeight+lidar*(100-cameraWeight))/100;
    if (ripe) targets++;
    if (fused < threshold) return;
    detected.push(i+1);
    if (ripe) hits++; else falseAlarms++;
  });
  return {detected, hits, targets, falseAlarms, missed:targets-hits};
}
