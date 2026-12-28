import type { VerifiedField } from './verifiedField';

/** Read-only targeting. Keep the same local offsets and strict range as manual treatment. */
export function fieldToolFeedback(field: VerifiedField) {
  const e=field.engine;
  if (field.kind==='patrol') {
    let nearest: typeof field.patrolTargets[number] | undefined;
    let gap=Infinity;
    for (const target of field.patrolTargets) {
      if (target.deterred) continue;
      const d=Math.hypot(target.x-e.x,target.z-e.z);
      if (d<gap) { nearest=target; gap=d; }
    }
    return { target:nearest, inRange:gap<=.4, progress:(nearest?.progress ?? 0)/20, radius:.4, x:e.x, z:e.z };
  }
  const c=Math.cos(e.headingRad), s=Math.sin(e.headingRad);
  let closest: typeof e.weeds[number] | undefined;
  let gap=Infinity;
  for (const w of e.weeds) {
    if (w.eliminated) continue;
    const dx=w.x-e.x, dz=w.z-e.z;
    const d=Math.hypot(dx*c-dz*s-.06,dx*s+dz*c);
    if (d<gap) { gap=d; closest=w; }
  }
  return {target:closest,inRange:gap<.26,progress:closest?.treatProgress ?? 0,
    radius:.26,x:e.x+c*.06,z:e.z-s*.06};
}
