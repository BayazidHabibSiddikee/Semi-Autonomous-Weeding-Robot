import React from 'react';
import { History, Play, Pause, RotateCcw, FastForward, Rewind } from 'lucide-react';
import { FleetWeedingBotOverlay } from './D3FieldGridMap';

export interface FleetReplayRobotPose {
  deviceId: string;
  xM: number;
  zM: number;
  headingRad: number;
  firing: boolean;
  tool: string;
  speedMps: number;
  batteryPct: number;
  recharging?: boolean;
}

export interface FleetReplayFrame {
  timestampSec: number;
  timeLabel: string;
  robots: FleetReplayRobotPose[];
}

interface Props {
  frames: FleetReplayFrame[];
  isPlaying: boolean;
  playbackIndex: number;
  playbackSpeed: number;
  isRecording: boolean;
  onTogglePlay: () => void;
  onSetSpeed: (speed: number) => void;
  onSeek: (index: number) => void;
  onReset: () => void;
}

export const FleetReplayPanel: React.FC<Props> = ({
  frames,
  isPlaying,
  playbackIndex,
  playbackSpeed,
  isRecording,
  onTogglePlay,
  onSetSpeed,
  onSeek,
  onReset,
}) => {
  const currentFrame = frames[Math.max(0, Math.min(playbackIndex, frames.length - 1))] ?? {
    timestampSec: 0,
    timeLabel: '0s',
    robots: [],
  };

  const totalFrames = frames.length;
  const progressPct = totalFrames > 1 ? Math.round((playbackIndex / (totalFrames - 1)) * 100) : 0;

  return (
    <section
      aria-label="Fleet Movement Replay Controller"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#174D36]" />
            <h2 className="text-base font-semibold text-[#17211D]">
              60-Second Fleet Movement Replay &amp; Analysis
            </h2>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            {isRecording ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                Recording rolling 60s buffer ({totalFrames} frames captured)
              </span>
            ) : (
              <span>Buffer paused ({totalFrames} frames stored)</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]">
            {[0.5, 1, 2, 5].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onSetSpeed(spd)}
                className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  playbackSpeed === spd
                    ? 'bg-white text-[#17211D] shadow-xs'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onReset}
            className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] border border-[#174D36]/15 text-[#17211D] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Reset replay buffer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#174D36]" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Scrubbing Bar & Play Controls */}
      <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-3 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-mono text-[#526457]">
          <span>Frame: {playbackIndex + 1} / {Math.max(1, totalFrames)}</span>
          <span className="text-[#17211D] font-semibold">{currentFrame.timeLabel}</span>
          <span>{currentFrame.robots.length} active robots</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={totalFrames === 0}
            className="px-3 py-2 rounded-md bg-[#174D36] hover:bg-[#123A29] text-white flex items-center gap-1.5 text-xs font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4" />
                <span>Pause Replay</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Play Replay</span>
              </>
            )}
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(0, totalFrames - 1)}
            value={playbackIndex}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="w-full accent-[#174D36] cursor-pointer"
          />

          <span className="font-mono text-xs text-[#17211D] w-10 text-right tabular-nums">
            {progressPct}%
          </span>
        </div>
      </div>
    </section>
  );
};
