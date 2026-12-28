/** Keeps inter-system position sync jumps from becoming impossible speed or battery telemetry. */
export function sanitizeExternalSpeedMps(
  movedDistanceM: number,
  deltaSeconds: number,
  reportedSpeedMps: number,
  maximumSpeedMps = 3,
): number {
  const maxSpeed = Number.isFinite(maximumSpeedMps) && maximumSpeedMps > 0 ? maximumSpeedMps : 3;
  const distanceSpeed = Number.isFinite(movedDistanceM) && movedDistanceM >= 0
    && Number.isFinite(deltaSeconds) && deltaSeconds > 0
    ? movedDistanceM / deltaSeconds
    : 0;
  const reportedSpeed = Number.isFinite(reportedSpeedMps) && reportedSpeedMps >= 0
    ? reportedSpeedMps
    : 0;
  return Math.min(maxSpeed, Math.max(distanceSpeed, reportedSpeed));
}
