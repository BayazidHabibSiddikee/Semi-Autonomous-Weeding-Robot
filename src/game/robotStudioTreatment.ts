import type { FieldWeed3D } from './types';

export interface RobotStudioTreatmentPose {
  x: number;
  z: number;
  yaw: number;
}

export interface RobotStudioTreatmentResult {
  weedId: number;
  x: number;
  z: number;
  eliminated: boolean;
}

/** Advances the custom rover's forward laser against the nearest weed in its tool corridor. */
export function applyRobotStudioLaser(
  weeds: FieldWeed3D[],
  pose: RobotStudioTreatmentPose,
  fieldOffset: Pick<RobotStudioTreatmentPose, 'x' | 'z'>,
  deltaSeconds: number,
): RobotStudioTreatmentResult | null {
  const dt = Math.max(0, Math.min(0.1, Number.isFinite(deltaSeconds) ? deltaSeconds : 0));
  if (dt === 0) return null;

  let target: FieldWeed3D | null = null;
  let targetDistance = Infinity;
  for (const weed of weeds) {
    if (weed.eliminated) continue;
    const dx = weed.x + fieldOffset.x - pose.x;
    const dz = weed.z + fieldOffset.z - pose.z;
    const forward = dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw);
    const lateral = dx * Math.cos(pose.yaw) - dz * Math.sin(pose.yaw);
    if (forward < 0.18 || forward > 0.62 || Math.abs(lateral) > 0.13) continue;
    const distance = Math.hypot(forward - 0.38, lateral);
    if (distance < targetDistance) {
      target = weed;
      targetDistance = distance;
    }
  }
  if (!target) return null;

  target.treatProgress = Math.min(1, Math.max(0, target.treatProgress) + dt * 1.9);
  const eliminated = target.treatProgress >= 1;
  if (eliminated) target.eliminated = true;
  return { weedId: target.id, x: target.x, z: target.z, eliminated };
}
