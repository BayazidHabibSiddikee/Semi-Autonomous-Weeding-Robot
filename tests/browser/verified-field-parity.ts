import type { VerifiedRobot } from '../../src/game/verifiedRobot';
import fixtures from './verified-field-parity.json';
import { initializeSnapGridRoverDynamics, getMechaCoreRuntime } from '../../src/game/snapGridRoverDynamics';
import type { VerifiedFieldLocation } from '../../src/game/verifiedFieldPhysics';
import type { CropFieldId } from '../../src/game/types';
import { replayVerifiedField, type VerifiedMissionKind } from '../../src/game/verifiedField';

const result = document.getElementById('result')!;
initializeSnapGridRoverDynamics().then(() => {
  const runtime = getMechaCoreRuntime();
  result.textContent = JSON.stringify(fixtures.map(f => replayVerifiedField(f.seed, f.trace, f.kind as VerifiedMissionKind, runtime, f.cropId as CropFieldId, f.location as VerifiedFieldLocation, ('robot' in f ? f.robot : null) as VerifiedRobot | null)));
}).catch(error => { result.textContent = String(error); });
