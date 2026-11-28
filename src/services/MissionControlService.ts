export const MISSION_CONTROL_ENDPOINTS = {
  start: 'local://mission/start',
  stop: 'local://mission/stop',
  pause: 'local://mission/pause',
  resume: 'local://mission/resume',
  recover: 'local://mission/recover',
  status: 'local://mission/status',
} as const;

export type MissionLifecycleAction = 'start' | 'stop' | 'pause' | 'resume' | 'recover';
export type MissionLifecycleState = 'IDLE' | 'ACTIVE' | 'PAUSED' | 'ERROR';
export type PiConnectionMode = 'pi_live' | 'pi_auth_error' | 'pi_unreachable' | 'sim_only' | 'checking';

export interface MissionLifecycleSummary {
  state: MissionLifecycleState;
  sourceEndpoint: string;
  httpStatus: number | null;
  reason: string;
  blockers: string[];
  updatedAt: string | null;
}

export interface MissionStartRequest {
  source_type?: 'live_capture' | 'live_stream' | 'simulated' | 'field_mission';
  nav_only: boolean;
  operator_confirmed: boolean;
  start_row?: number;
  end_row?: number;
  speed_limit_mps?: number;
}

export interface MissionRecoverRequest {
  operator_confirmed: boolean;
  relocalize_pose?: [number, number, number];
}

export interface MissionControlStatus {
  ok: boolean;
  configured: boolean;
  connected: boolean;
  mode: PiConnectionMode;
  workerRunning: boolean;
  detail: string;
  piState: string | null;
  checkedAt: string;
  raw: Record<string, unknown> | null;
}

export interface MissionCommandResult {
  action: MissionLifecycleAction;
  endpoint: string;
  ok: boolean;
  httpStatus: number;
  configured: boolean;
  piExecuted: boolean;
  simOnly: boolean;
  ackVerified: boolean;
  hardwareStopped: boolean;
  state: string | null;
  reason: string | null;
  blockers: string[];
  checkpoint: Record<string, unknown> | null;
  detail: string;
  executedAt: string;
  raw: Record<string, unknown> | null;
}

/**
 * Pure client-side MissionControlService for static Vercel hosting.
 * Runs the rover mission lifecycle entirely in the browser with zero server calls.
 */
export class MissionControlService {
  private lastStatus: MissionControlStatus | null = null;
  private lastResult: MissionCommandResult | null = null;

  getLastStatus(): MissionControlStatus | null {
    return this.lastStatus;
  }

  getLastResult(): MissionCommandResult | null {
    return this.lastResult;
  }

  async getStatus(): Promise<MissionControlStatus> {
    const status: MissionControlStatus = {
      ok: true,
      configured: false,
      connected: false,
      mode: 'sim_only',
      workerRunning: false,
      detail: 'Running in browser simulation mode.',
      piState: null,
      checkedAt: new Date().toISOString(),
      raw: null,
    };
    this.lastStatus = status;
    return status;
  }

  async startMission(_payload: MissionStartRequest): Promise<MissionCommandResult> {
    return this.localResult('start', MISSION_CONTROL_ENDPOINTS.start, 'ACTIVE', 'Mission started in browser simulator.');
  }

  async stopMission(): Promise<MissionCommandResult> {
    return this.localResult('stop', MISSION_CONTROL_ENDPOINTS.stop, 'IDLE', 'Mission stopped in browser simulator.');
  }

  async pauseMission(): Promise<MissionCommandResult> {
    return this.localResult('pause', MISSION_CONTROL_ENDPOINTS.pause, 'PAUSED', 'Mission paused in browser simulator.');
  }

  async resumeMission(): Promise<MissionCommandResult> {
    return this.localResult('resume', MISSION_CONTROL_ENDPOINTS.resume, 'ACTIVE', 'Mission resumed in browser simulator.');
  }

  async recoverMission(_payload: MissionRecoverRequest): Promise<MissionCommandResult> {
    return this.localResult('recover', MISSION_CONTROL_ENDPOINTS.recover, 'PAUSED', 'Fault cleared in browser simulator.');
  }

  private localResult(
    action: MissionLifecycleAction,
    endpoint: string,
    state: string,
    detail: string
  ): MissionCommandResult {
    const result: MissionCommandResult = {
      action,
      endpoint,
      ok: true,
      httpStatus: 200,
      configured: false,
      piExecuted: false,
      simOnly: true,
      ackVerified: false,
      hardwareStopped: false,
      state,
      reason: null,
      blockers: [],
      checkpoint: null,
      detail,
      executedAt: new Date().toISOString(),
      raw: null,
    };
    this.lastResult = result;
    return result;
  }
}

export const missionControlService = new MissionControlService();

export function deriveMissionLifecycleState(params: {
  piStatus: MissionControlStatus | null;
  lastCommand: MissionCommandResult | null;
  missionStarted: boolean;
  running: boolean;
  estopActive: boolean;
  isFaulted: boolean;
  faultReason: string | null;
  telemetryPhase: string;
}): MissionLifecycleSummary {
  const {
    piStatus,
    lastCommand,
    missionStarted,
    running,
    estopActive,
    isFaulted,
    faultReason,
    telemetryPhase,
  } = params;

  const sourceEndpoint = lastCommand ? lastCommand.endpoint : MISSION_CONTROL_ENDPOINTS.status;
  const httpStatus = 200;
  const updatedAt = lastCommand?.executedAt ?? piStatus?.checkedAt ?? null;

  if (estopActive) {
    return {
      state: 'ERROR',
      sourceEndpoint,
      httpStatus,
      reason: 'Emergency stop engaged — motion halted until cleared.',
      blockers: [],
      updatedAt,
    };
  }

  if (isFaulted) {
    return {
      state: 'ERROR',
      sourceEndpoint,
      httpStatus,
      reason: faultReason || 'Navigation safety fault latched — Validate & Recover required.',
      blockers: [],
      updatedAt,
    };
  }

  if (missionStarted && running && telemetryPhase !== 'MISSION_COMPLETE') {
    return {
      state: 'ACTIVE',
      sourceEndpoint,
      httpStatus,
      reason: `Mission active (${telemetryPhase}).`,
      blockers: [],
      updatedAt,
    };
  }

  if (missionStarted && !running && telemetryPhase !== 'MISSION_COMPLETE') {
    return {
      state: 'PAUSED',
      sourceEndpoint,
      httpStatus,
      reason: 'Mission paused — zero velocity commanded.',
      blockers: [],
      updatedAt,
    };
  }

  return {
    state: 'IDLE',
    sourceEndpoint,
    httpStatus,
    reason:
      telemetryPhase === 'MISSION_COMPLETE'
        ? 'Mission completed — ready for next field.'
        : 'Standby — ready to start mission.',
    blockers: [],
    updatedAt,
  };
}
