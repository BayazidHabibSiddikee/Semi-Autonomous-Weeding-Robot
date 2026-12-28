import React from 'react';
import type { VerifiedField } from '../game/verifiedField';
import { fieldToolFeedback } from '../game/fieldToolFeedback';

export function FieldToolOverlay({field}:{field:VerifiedField}) {
  const {target,inRange,x,z,radius}=fieldToolFeedback(field);
  if (!target) return null;
  return <g aria-hidden="true" fill="none" strokeWidth=".012" stroke={inRange?'#bbf7d0':'#fef3c7'}>
    <circle cx={x} cy={z} r={radius} strokeDasharray=".035 .025" />
    <circle cx={target.x} cy={target.z} r={field.kind==='patrol' ? .114 : .06} />
  </g>;
}

export function FieldToolMeter({field,practice=false,map=true}:{field:VerifiedField;practice?:boolean;map?:boolean}) {
  const feedback=fieldToolFeedback(field);
  const patrol=field.kind==='patrol', mode=field.robot?.mode;
  const action=mode==='program' ? 'Run program' : mode==='assist' ? 'Enable tool program' :
    patrol ? (practice ? 'Respond' : 'Alert') : 'Laser';
  const text=field.engine.batteryPct<=0 ? 'Battery empty' :
    !feedback.target ? (patrol ? 'All alerts cleared' : 'All weeds cleared') :
    !feedback.inRange ? (patrol ? 'Move closer to a wildlife marker' : map ? 'Bring a yellow weed inside the dashed ring' : 'Move closer to a weed') :
    patrol ? 'Stay in range and hold '+action+' for one second' : 'Weed in range · Hold '+action;
  return <div className="rounded-lg bg-emerald-950 px-3 py-2 text-sm text-white">
    <div className="flex items-center justify-between gap-2"><span>{text}</span>
      {feedback.inRange && <strong>{Math.floor(feedback.progress*100)}%</strong>}</div>
    <progress aria-label="Tool progress" className="block h-1.5 w-full accent-lime-400 mt-1.5" max={1}
      value={feedback.inRange ? feedback.progress : 0} />
  </div>;
}
