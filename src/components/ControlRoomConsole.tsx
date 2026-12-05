import React from 'react';
import {
  BatteryCharging,
  Compass,
  DoorOpen,
  Eye,
  Flame,
  Gamepad2,
  Home,
  Pause,
  Play,
  RadioTower,
  Sprout,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  BotCommandMode,
  BotManualInput,
  FleetDigitalTwinSnapshot,
} from '../game/fleetNetworkSimulator';
import { TreatmentToolType } from '../game/types';
import { ESTATE_FIELD_BY_ID, ESTATE_FIELDS, EstateFieldId } from '../game/worldLayout';

export type RoomViewMode = 'console' | 'spectate';

interface Props {
  open: boolean;
  snapshot: FleetDigitalTwinSnapshot;
  selectedField: EstateFieldId | 'all';
  onSelectField: (fieldId: EstateFieldId | 'all') => void;
  selectedBotId: string;
  onSelectBot: (deviceId: string) => void;
  roomViewMode: RoomViewMode;
  onChangeRoomViewMode: (mode: RoomViewMode) => void;
  onCommandBot: (target: string | 'all' | EstateFieldId, mode: BotCommandMode) => void;
  onSetTool: (target: string | 'all' | EstateFieldId, tool: TreatmentToolType) => void;
  onManualInput: (key: keyof BotManualInput, active: boolean) => void;
  onExitRoom: () => void;
}

export const ControlRoomConsole: React.FC<Props> = ({
  open,
  snapshot,
  selectedField,
  onSelectField,
  selectedBotId,
  onSelectBot,
  roomViewMode,
  onChangeRoomViewMode,
  onCommandBot,
  onSetTool,
  onManualInput,
  onExitRoom,
}) => {
  if (!open) return null;

  const visibleBots =
    selectedField === 'all'
      ? snapshot.nodes
      : snapshot.nodes.filter((n) => n.field_id === selectedField);

  const selectedBot =
    snapshot.nodes.find((n) => n.device_id === selectedBotId) ?? snapshot.nodes[0];

  const isManualDriving = selectedBot?.command_mode === 'manual';

  return (
    <section
      aria-label="Control Center Room Console"
      className="pointer-events-auto absolute bottom-20 left-4 z-30 w-[min(500px,calc(100vw-2rem))] rounded-xl border border-emerald-400/25 bg-[#0d1612]/95 p-3.5 text-white shadow-2xl space-y-2.5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
            <RadioTower className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Control Center Desk · {snapshot.total_devices}-Bot Live Ops
            </span>
          </div>
          <p className="text-[11px] text-slate-400 tabular-nums truncate">
            {snapshot.online_devices}/{snapshot.total_devices} online · {snapshot.nodes.filter((n) => n.firing).length} treating ·{' '}
            {snapshot.charging_devices} charging · {snapshot.pests_cleared} mice caught · {snapshot.teleop.last_rtt_ms} ms link
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              onChangeRoomViewMode(roomViewMode === 'console' ? 'spectate' : 'console')
            }
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              roomViewMode === 'spectate'
                ? 'bg-sky-600 text-white'
                : 'bg-white/10 hover:bg-white/15 text-slate-200'
            }`}
            title="Switch between Control Room desk monitors and live bot follow camera"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{roomViewMode === 'spectate' ? 'Back to Desk' : 'Watch Bot'}</span>
          </button>

          <button
            type="button"
            onClick={onExitRoom}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/10 hover:bg-rose-600/80 text-slate-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            title="Exit Control Center room (Esc)"
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span>Exit Room</span>
          </button>
        </div>
      </div>

      {/* Field Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-white/[0.06] p-1 text-[11px]">
        <button
          type="button"
          onClick={() => onSelectField('all')}
          className={`px-2 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors ${
            selectedField === 'all'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          All ({snapshot.total_devices})
        </button>
        {ESTATE_FIELDS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelectField(f.id)}
            className={`px-2 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors ${
              selectedField === f.id
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {f.shortLabel}
          </button>
        ))}
      </div>

      {/* Fleet-Wide / Field-Wide Batch Commands */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
        <span className="text-slate-400 flex items-center gap-1.5">
          <Sprout className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            {selectedField === 'all'
              ? `All Estate (${snapshot.weeding_devices}W · ${snapshot.surveillance_devices}S · ${snapshot.water_feeder_devices}AQ · ${snapshot.transport_devices}CG)`
              : ESTATE_FIELDS.find((f) => f.id === selectedField)?.label}
          </span>
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCommandBot(selectedField, 'auto')}
            className="px-2.5 py-1 rounded-md bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/35 text-emerald-200 font-medium cursor-pointer whitespace-nowrap"
          >
            Run {selectedField === 'all' ? `All ${snapshot.total_devices}` : 'Field'}
          </button>
          <button
            type="button"
            onClick={() => onCommandBot(selectedField, 'hold')}
            className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/15 text-slate-200 font-medium cursor-pointer whitespace-nowrap"
          >
            Hold
          </button>
          <button
            type="button"
            onClick={() => onCommandBot(selectedField, 'return')}
            className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/15 text-slate-200 font-medium cursor-pointer whitespace-nowrap"
          >
            Recall
          </button>
          <button
            type="button"
            onClick={() => onCommandBot(selectedField, 'charge')}
            className="px-2.5 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <BatteryCharging className="h-3 w-3" />
            <span>Charge</span>
          </button>
        </div>
      </div>

      {/* Live Fleet Activity Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
        {visibleBots.map((bot: FleetDigitalTwinSnapshot['nodes'][number]) => {
          const active = bot.device_id === selectedBot?.device_id;
          const shortId = bot.device_id.startsWith('scout-')
            ? bot.device_id.replace('scout-', 'Scout ')
            : bot.role === 'pest_control'
            ? bot.device_id.replace('pest-', 'Guard ')
            : bot.role === 'water_feeder'
            ? bot.device_id.replace('aqua-', 'Aqua ')
            : bot.role === 'transport'
            ? bot.device_id.replace('cargo-', 'Cargo ')
            : bot.device_id.replace('rover-', 'Bot ');
          const stateCol =
            bot.command_mode === 'manual'
              ? 'text-amber-300'
              : bot.command_mode === 'hold'
              ? 'text-slate-400'
              : bot.command_mode === 'charge'
              ? 'text-emerald-300 font-semibold'
              : bot.command_mode === 'return'
              ? 'text-sky-300'
              : bot.role === 'water_feeder'
              ? 'text-teal-300'
              : bot.role === 'transport'
              ? 'text-amber-300'
              : bot.role === 'surveillance'
              ? 'text-cyan-300'
              : bot.role === 'pest_control'
              ? 'text-lime-300'
              : bot.firing
              ? 'text-orange-300'
              : !bot.online
              ? 'text-rose-300'
              : 'text-emerald-300';
          return (
            <button
              key={bot.device_id}
              type="button"
              onClick={() => onSelectBot(bot.device_id)}
              className={`rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-sky-400 bg-emerald-950/85'
                  : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span
                  className={
                    bot.role === 'water_feeder'
                      ? 'text-teal-200'
                      : bot.role === 'transport'
                      ? 'text-amber-200'
                      : bot.role === 'surveillance'
                      ? 'text-cyan-200'
                      : bot.role === 'pest_control'
                      ? 'text-lime-200'
                      : 'text-white'
                  }
                >
                  {shortId}{' '}
                  <span className="text-[9.5px] font-normal text-slate-400 uppercase">
                    {bot.role === 'water_feeder'
                      ? bot.payload.target_field_label
                      : ESTATE_FIELD_BY_ID[bot.field_id as EstateFieldId]?.shortLabel ?? bot.field_id}
                  </span>
                </span>
                <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                  {bot.payload.battery_pct}% ·{' '}
                  {bot.role === 'water_feeder'
                    ? `${bot.anomalies_detected}f`
                    : bot.role === 'transport'
                    ? `${Math.round(bot.payload.cargo_feed_kg ?? 0)}kg`
                    : bot.role === 'surveillance'
                    ? `${bot.anomalies_detected}f`
                    : bot.role === 'pest_control'
                    ? `${bot.weeds_cleared}p`
                    : `${bot.weeds_cleared}w`}
                </span>
              </div>
              <div className={`text-[10px] font-mono truncate ${stateCol}`}>
                {bot.payload.state}
                {bot.firing ? (bot.role === 'water_feeder' ? ' · FEEDING' : bot.role === 'transport' ? ' · UNLOADING' : ' · FIRING') : ''}
              </div>
              <div className="text-[10px] text-slate-300 truncate" title={bot.activity}>
                {bot.activity}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Bot Independent Command Deck */}
      {selectedBot && (
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-white truncate">
                {selectedBot.device_id}{' '}
                <span className="text-slate-400 font-normal">
                  · {selectedBot.field_id} · {selectedBot.weeds_cleared} weeds · (
                  {selectedBot.payload.farm_coords_m.x}m, {selectedBot.payload.farm_coords_m.y}m)
                </span>
              </div>
              <div className="text-[11px] text-emerald-300 truncate">
                Doing: {selectedBot.activity}
              </div>
            </div>
            <span className="font-mono text-[11px] text-slate-300 tabular-nums shrink-0">
              {selectedBot.payload.rssi_dbm} dBm / {selectedBot.payload.snr_db} dB
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => onCommandBot(selectedBot.device_id, 'auto')}
              className={`px-2.5 py-1.5 rounded-md font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                selectedBot.command_mode === 'auto'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200'
              }`}
            >
              <Play className="h-3 w-3" /> Auto Weed
            </button>

            <button
              type="button"
              onClick={() => onCommandBot(selectedBot.device_id, 'patrol')}
              className={`px-2.5 py-1.5 rounded-md font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                selectedBot.command_mode === 'patrol'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200'
              }`}
            >
              <Compass className="h-3 w-3" /> Patrol
            </button>

            <button
              type="button"
              onClick={() => onCommandBot(selectedBot.device_id, 'hold')}
              className={`px-2.5 py-1.5 rounded-md font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                selectedBot.command_mode === 'hold'
                  ? 'bg-slate-600 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200'
              }`}
            >
              <Pause className="h-3 w-3" /> Hold
            </button>

            <button
              type="button"
              onClick={() => onCommandBot(selectedBot.device_id, 'return')}
              className={`px-2.5 py-1.5 rounded-md font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                selectedBot.command_mode === 'return'
                  ? 'bg-sky-600 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200'
              }`}
            >
              <Home className="h-3 w-3" /> Recall
            </button>

            <button
              type="button"
              onClick={() => onCommandBot(selectedBot.device_id, 'charge')}
              className={`px-2.5 py-1.5 rounded-md font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                selectedBot.command_mode === 'charge'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
              }`}
            >
              <BatteryCharging className="h-3.5 w-3.5" /> Charge
            </button>

            <button
              type="button"
              onClick={() =>
                onCommandBot(
                  selectedBot.device_id,
                  isManualDriving ? 'auto' : 'manual'
                )
              }
              className={`px-2.5 py-1.5 rounded-md font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                isManualDriving
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-amber-500/20 border border-amber-400/50 text-amber-200 hover:bg-amber-500/30'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              {isManualDriving ? 'Stop Driving' : 'Drive Bot'}
            </button>
          </div>

          {/* Attachment Tool Switcher */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10 text-[11px]">
            <span className="text-slate-400">Attachment Tool ({selectedBot.device_id})</span>
            <div className="flex items-center gap-1 rounded-md bg-white/[0.06] p-0.5">
              {(
                [
                  { id: 'flame', label: 'Flame', Icon: Flame },
                  { id: 'grinder', label: 'Grinder', Icon: Wrench },
                  { id: 'laser', label: 'Laser', Icon: Zap },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSetTool(selectedBot.device_id, id)}
                  className={`px-2 py-1 rounded font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    selectedBot.tool === id
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Direct On-Screen Drive Pad when driving this bot independently from the Control Center */}
          {isManualDriving && (
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1">
                {(
                  [
                    { key: 'forward', label: 'Fwd (W)' },
                    { key: 'backward', label: 'Rev (S)' },
                    { key: 'left', label: 'Left (A)' },
                    { key: 'right', label: 'Right (D)' },
                  ] as const
                ).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onPointerDown={() => onManualInput(key, true)}
                    onPointerUp={() => onManualInput(key, false)}
                    onPointerLeave={() => onManualInput(key, false)}
                    onPointerCancel={() => onManualInput(key, false)}
                    className="px-2 py-1.5 rounded bg-white/10 active:bg-emerald-600 text-white font-medium cursor-pointer whitespace-nowrap"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onPointerDown={() => onManualInput('fire', true)}
                onPointerUp={() => onManualInput('fire', false)}
                onPointerLeave={() => onManualInput('fire', false)}
                onPointerCancel={() => onManualInput('fire', false)}
                className="px-2.5 py-1.5 rounded bg-orange-600 active:bg-orange-500 text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                Fire Tool (F)
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
