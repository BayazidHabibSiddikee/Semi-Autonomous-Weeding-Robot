import { expect, it } from 'vitest';
import { verifiedFieldGamepadMask } from '../src/game/verifiedFieldInput';

it('maps standard controllers with deadzones and cancels opposing directions', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
  const pad = { mapping: 'standard', axes: [-0.8, -0.9], buttons };
  buttons[0].pressed = true;
  expect(verifiedFieldGamepadMask(pad)).toBe(1 | 4 | 16);
  buttons[13].pressed = true;
  expect(verifiedFieldGamepadMask(pad)).toBe(4 | 16);
  expect(verifiedFieldGamepadMask({ ...pad, mapping: '' })).toBe(0);
  expect(verifiedFieldGamepadMask({ ...pad, axes: [0.1, 0.1], buttons: [] })).toBe(0);
});

import { canBindFieldKey, DEFAULT_FIELD_INPUT, fieldKeyBit, normalizeFieldInput } from '../src/game/verifiedFieldInput';

it('validates remaps and keeps alternative keys and actions distinct', () => {
  const settings = normalizeFieldInput({ ...DEFAULT_FIELD_INPUT, keys:{ ...DEFAULT_FIELD_INPUT.keys, forward:'KeyI' }, deadzone:0.45, toolButton:2 });
  expect(fieldKeyBit('KeyI',settings)).toBe(1);
  expect(fieldKeyBit('KeyW',settings)).toBe(0);
  expect(fieldKeyBit('ArrowUp',settings)).toBe(1);
  expect(fieldKeyBit('Space',settings)).toBe(16);
  expect(canBindFieldKey('forward','KeyS',settings)).toBe(false);
  expect(canBindFieldKey('forward','ArrowDown',settings)).toBe(false);
  expect(canBindFieldKey('forward','Escape',settings)).toBe(false);
  expect(normalizeFieldInput({ ...settings, keys:{ ...settings.keys, forward:'KeyS' } })).toEqual(DEFAULT_FIELD_INPUT);
  expect(normalizeFieldInput({ ...settings, deadzone:NaN, toolButton:99 }).deadzone).toBe(0.25);
});

it('honors the configured gamepad tool and deadzone', () => {
  const buttons = Array.from({length:16}, () => ({pressed:false}));
  buttons[2].pressed = true;
  const settings = { ...DEFAULT_FIELD_INPUT, deadzone:0.5, toolButton:2 };
  expect(verifiedFieldGamepadMask({mapping:'standard',axes:[0.3,-0.4],buttons},settings)).toBe(16);
  expect(verifiedFieldGamepadMask({mapping:'standard',axes:[0.6,-0.8],buttons},settings)).toBe(1|8|16);
});

it('preserves left-handed touch layout and defaults older or invalid settings',()=>{
  expect(normalizeFieldInput({...DEFAULT_FIELD_INPUT,touchLayout:'left'}).touchLayout).toBe('left');
  expect(normalizeFieldInput({...DEFAULT_FIELD_INPUT,touchLayout:'invalid'}).touchLayout).toBe('right');
  const {touchLayout:_,...legacy}=DEFAULT_FIELD_INPUT;
  expect(normalizeFieldInput(legacy).touchLayout).toBe('right');
});

import { touchDriveMask } from '../src/game/verifiedFieldInput';
it('supports diagonal steering and coasting without triggering a tool',()=>{
  expect(touchDriveMask(0,0)).toBe(0);
  expect(touchDriveMask(-.2,.3)).toBe(0);
  expect(touchDriveMask(-.8,-.8)).toBe(1|4);
  expect(touchDriveMask(.8,-.8)).toBe(1|8);
  expect(touchDriveMask(.8,.8)).toBe(2|8);
  expect(touchDriveMask(-.8,.8)).toBe(2|4);
  expect(touchDriveMask(.2,1)).toBe(2);
  expect(touchDriveMask(1.1,.8)).toBe(0);
  expect(touchDriveMask(NaN,1)).toBe(0);
});
