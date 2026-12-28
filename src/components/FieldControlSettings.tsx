import React, { useState } from 'react';
import {
  canBindFieldKey, DEFAULT_FIELD_INPUT, FIELD_ACTIONS, fieldKeyLabel,
  type FieldAction, type FieldInputSettings,
} from '../game/verifiedFieldInput';

const actionLabels: Record<FieldAction,string> = { forward:'Forward', reverse:'Reverse', left:'Turn left', right:'Turn right', tool:'Tool / program' };
const buttons = ['A / Cross','B / Circle','X / Square','Y / Triangle','Left bumper','Right bumper',
  'Left trigger','Right trigger','Back / Share','Start / Options','Left stick click','Right stick click'];

export function FieldControlSettings({ settings, onChange }: { settings: FieldInputSettings; onChange: (settings: FieldInputSettings) => void }) {
  const [capture,setCapture] = useState<FieldAction | null>(null);
  const [message,setMessage] = useState('');
  return <details className="rounded-lg border border-emerald-900/20 p-3">
    <summary className="cursor-pointer font-semibold">Field control settings</summary>
    <div className="mt-3 space-y-3 text-sm">
      <p>Choose a key for each action. Arrow keys and Space remain available as alternatives. Use Escape to cancel key capture.</p>
      <div className="grid gap-2 sm:grid-cols-2">{FIELD_ACTIONS.map(action =>
        <div key={action} className="flex items-center justify-between gap-2 rounded border border-emerald-900/15 p-2">
          <span>{actionLabels[action]}</span>
          <button type="button" className="rounded border px-3 py-1 font-mono" onBlur={() => { if (capture === action) setCapture(null); }}
            onClick={() => { setCapture(action); setMessage('Press a key for ' + actionLabels[action] + '.'); }}
            onKeyDown={event => {
              if (capture !== action) return;
              if (event.key === 'Tab') { setCapture(null); return; }
              event.preventDefault(); event.stopPropagation();
              if (event.key === 'Escape') { setCapture(null); setMessage('Key capture cancelled.'); return; }
              if (event.ctrlKey || event.altKey || event.metaKey || !canBindFieldKey(action,event.code,settings)) {
                setMessage('Choose an unused letter, number, or an alternative key for this action.'); return;
              }
              onChange({ ...settings, keys:{ ...settings.keys, [action]:event.code } });
              setCapture(null); setMessage(actionLabels[action] + ' updated.');
            }}>
            {capture === action ? 'Press key…' : fieldKeyLabel(settings.keys[action])}
          </button>
        </div>)}</div>
      <label className="flex flex-wrap items-center gap-2">Controller tool button
        <select className="rounded border px-2 py-1" value={settings.toolButton}
          onChange={event => onChange({ ...settings, toolButton:Number(event.target.value) })}>
          {buttons.map((name,i) => <option key={name} value={i}>{name}</option>)}
        </select>
      </label>
      <label className="block">Stick deadzone · {Math.round(settings.deadzone * 100)}%
        <input type="range" min="0.15" max="0.60" step="0.05" value={settings.deadzone}
          onChange={event => onChange({ ...settings, deadzone:Number(event.target.value) })} className="block w-full accent-emerald-800" />
      </label>
      <label className="flex flex-wrap items-center gap-2">Touch layout
        <select className="rounded border px-2 py-1" value={settings.touchLayout}
          onChange={event=>onChange({...settings,touchLayout:event.target.value==='left' ? 'left' : 'right'})}>
          <option value="right">Tool on right</option>
          <option value="left">Tool on left</option>
        </select>
      </label>
      <button type="button" className="rounded border px-3 py-1" onClick={() => {
        onChange({ ...DEFAULT_FIELD_INPUT, keys:{ ...DEFAULT_FIELD_INPUT.keys } }); setCapture(null); setMessage('Default controls restored.');
      }}>Reset controls</button>
      <p role="status" className="text-xs">{message}</p>
    </div>
  </details>;
}
