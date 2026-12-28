export type FieldGamepad = { mapping: string; axes: readonly number[]; buttons: readonly { pressed: boolean }[] };
export const FIELD_ACTIONS = ['forward','reverse','left','right','tool'] as const;
export type FieldAction = typeof FIELD_ACTIONS[number];
export interface FieldInputSettings {
  version: 1;
  keys: Record<FieldAction,string>;
  deadzone: number;
  toolButton: number;
  touchLayout: 'right' | 'left';
}
export const DEFAULT_FIELD_INPUT: FieldInputSettings = {
  version:1, keys:{ forward:'KeyW', reverse:'KeyS', left:'KeyA', right:'KeyD', tool:'KeyF' },
  deadzone:0.25, toolButton:0, touchLayout:'right',
};
const aliases: Record<FieldAction,string> = {
  forward:'ArrowUp', reverse:'ArrowDown', left:'ArrowLeft', right:'ArrowRight', tool:'Space',
};
const bits: Record<FieldAction,number> = { forward:1, reverse:2, left:4, right:8, tool:16 };
const STORAGE_KEY = 'agrifarma_verified_field_controls_v1';
export function isFieldKey(code: unknown): code is string {
  return typeof code === 'string' && /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space)$/.test(code);
}
export function fieldKeyBit(code: string, settings: FieldInputSettings): number {
  for (const action of FIELD_ACTIONS) if (settings.keys[action] === code || aliases[action] === code) return bits[action];
  return 0;
}
export function canBindFieldKey(action: FieldAction, code: string, settings: FieldInputSettings): boolean {
  return isFieldKey(code) && FIELD_ACTIONS.every(other =>
    other === action || (settings.keys[other] !== code && aliases[other] !== code));
}
export function normalizeFieldInput(value: unknown): FieldInputSettings {
  const fallback: FieldInputSettings = { ...DEFAULT_FIELD_INPUT, keys:{ ...DEFAULT_FIELD_INPUT.keys } };
  if (!value || typeof value !== 'object') return fallback;
  const input = value as Partial<FieldInputSettings>;
  if (input.version !== 1 || !input.keys || typeof input.keys !== 'object') return fallback;
  const keys = input.keys;
  if (!FIELD_ACTIONS.every(action => isFieldKey(keys[action])) ||
      FIELD_ACTIONS.some(action => !canBindFieldKey(action, keys[action], { ...fallback, keys }))) return fallback;
  return { version:1, keys:{ ...keys },
    deadzone:typeof input.deadzone === 'number' && Number.isFinite(input.deadzone) && input.deadzone >= 0.15 && input.deadzone <= 0.6
      ? input.deadzone : fallback.deadzone,
    toolButton:Number.isInteger(input.toolButton) && input.toolButton! >= 0 && input.toolButton! <= 11 ? input.toolButton! : fallback.toolButton,
    touchLayout:input.touchLayout==='left' ? 'left' : 'right' };
}
export function loadFieldInput(): FieldInputSettings {
  try { return normalizeFieldInput(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')); }
  catch { return normalizeFieldInput(null); }
}
export function saveFieldInput(settings: FieldInputSettings): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeFieldInput(settings))); } catch { /* Storage may be unavailable. */ }
}
export function fieldKeyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code.replace('Arrow','Arrow ');
}
/** Standard controller layout with an adjustable deadzone to suppress stick drift. */
export function verifiedFieldGamepadMask(pad: FieldGamepad | null, settings: FieldInputSettings = DEFAULT_FIELD_INPUT): number {
  if (!pad || pad.mapping !== 'standard') return 0;
  const x = Number.isFinite(pad.axes[0]) ? pad.axes[0] : 0;
  const y = Number.isFinite(pad.axes[1]) ? pad.axes[1] : 0;
  const pressed = (index: number) => Boolean(pad.buttons[index]?.pressed);
  const forward = y < -settings.deadzone || pressed(12), backward = y > settings.deadzone || pressed(13);
  const left = x < -settings.deadzone || pressed(14), right = x > settings.deadzone || pressed(15);
  return (forward !== backward ? forward ? 1 : 2 : 0) |
    (left !== right ? left ? 4 : 8 : 0) | (pressed(settings.toolButton) ? 16 : 0);
}

/** Normalized pad coordinates. The center and dragging outside the pad release drive commands. */
export function touchDriveMask(x: number, y: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.max(Math.abs(x), Math.abs(y)) > 1) return 0;
  const edge = .34;
  return (y < -edge ? 1 : y > edge ? 2 : 0) | (x < -edge ? 4 : x > edge ? 8 : 0);
}
