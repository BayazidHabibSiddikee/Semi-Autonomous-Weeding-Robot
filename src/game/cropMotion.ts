import profilesJson from '../../godot-farm/crop_motion.json?raw';

interface CropMotionProfile {
  amplitude_mrad: number;
  rate_centi: number;
  frequency_centi: number;
}

// Generated from godot-farm/blood/motion/motion.blood.
export const cropMotionProfiles: CropMotionProfile[] = JSON.parse(profilesJson);

export interface CropSpring { angle: number; velocity: number }

/** Exact critically damped response for a target held constant over this frame. */
export function stepCropSpring(state: CropSpring, target: number, rate: number, dt: number): void {
  const h = Math.max(0, Math.min(dt, 0.25));
  const offset = state.angle - target;
  const impulse = state.velocity + rate * offset;
  const decay = Math.exp(-rate * h);
  state.angle = target + (offset + impulse * h) * decay;
  state.velocity = (state.velocity - rate * impulse * h) * decay;
}
