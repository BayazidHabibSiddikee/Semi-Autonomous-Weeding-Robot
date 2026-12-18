import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Cable,
  CheckCircle2,
  Cpu,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ELECTRICAL_PRESETS,
  ElectricalBusVoltage,
  ElectricalPresetId,
  computeElectricalStudioReport,
} from '../game/electricalStudioEngine';
import {
  PlacedRobotModule,
  ROS_MODULE_CATALOG,
  RosModuleId,
} from '../game/rosPhysicsEngine';

interface Props {
  rosModules: PlacedRobotModule[];
  busVoltage: ElectricalBusVoltage;
  onChangeBusVoltage: (v: ElectricalBusVoltage) => void;
  onLoadElectricalPreset: (presetId: ElectricalPresetId) => void;
  onAddModule: (moduleId: RosModuleId, parentLink?: string) => void;
  onRemoveModule: (instanceId: string) => void;
  onFocusModule: (instanceId: string) => void;
  onSendBuildToCheckout: (includeHarnessKit: boolean, harnessLengthM: number) => void;
  fullStudio?: boolean;
}

const CORE_ELECTRICAL_MODULE_IDS: RosModuleId[] = [
  'battery_4s_15ah',
  'battery_3s_10ah',
  'solar_canopy_24w',
  'mppt_solar_ctrl',
  'pdu_fuse_block',
  'estop_contactor_40a',
  'dcdc_buck_24_5',
  'bq25792_bms_pmic',
  'canfd_dist_hub',
  'ina226_power_mon',
  'stm32h7_rt_mcu',
  'esp32_s3_mcu',
  'tmc2209_stepper_drv',
  'pca9685_pwm_mux',
];

export const ElectricalRoverStudioPanel: React.FC<Props> = ({
  rosModules,
  busVoltage,
  onChangeBusVoltage,
  onLoadElectricalPreset,
  onAddModule,
  onRemoveModule,
  onFocusModule,
  onSendBuildToCheckout,
  fullStudio = false,
}) => {
  const [harnessLengthM, setHarnessLengthM] = useState<number>(1.4);
  const [includeHarnessKit, setIncludeHarnessKit] = useState<boolean>(true);
  const [schematicFilter, setSchematicFilter] = useState<'power' | 'signal'>('power');

  const audit = useMemo(
    () => computeElectricalStudioReport(rosModules, busVoltage, harnessLengthM),
    [rosModules, busVoltage, harnessLengthM]
  );

  const mountedById = useMemo(() => {
    const map = new Map<RosModuleId, PlacedRobotModule[]>();
    for (const m of rosModules) {
      if (!m.enabled) continue;
      const arr = map.get(m.moduleId) ?? [];
      arr.push(m);
      map.set(m.moduleId, arr);
    }
    return map;
  }, [rosModules]);

  const findInstance = (ids: RosModuleId[]): PlacedRobotModule | undefined => {
    for (const id of ids) {
      const hit = mountedById.get(id)?.[0];
      if (hit) return hit;
    }
    return undefined;
  };

  const batInst = findInstance(['battery_4s_15ah', 'battery_3s_10ah']);
  const solarInst = findInstance(['solar_canopy_24w', 'mppt_solar_ctrl']);
  const pduInst = findInstance(['pdu_fuse_block']);
  const estopInst = findInstance(['estop_contactor_40a']);
  const buckInst = findInstance(['dcdc_buck_24_5', 'bq25792_bms_pmic']);
  const mcuInst = findInstance(['stm32h7_rt_mcu', 'jetson_orin_stack', 'esp32_s3_mcu']);
  const canInst = findInstance(['canfd_dist_hub', 'sx1262_lora_rf']);
  const drvInst = findInstance(['tmc2209_stepper_drv', 'pca9685_pwm_mux']);

  const focusIfMounted = (inst?: PlacedRobotModule, fallbackId?: RosModuleId) => {
    if (inst) {
      onFocusModule(inst.instanceId);
    } else if (fallbackId) {
      onAddModule(fallbackId, 'base_link');
    }
  };

  const passCount = audit.checks.filter((c) => c.status === 'pass').length;
  const totalEstimatedUsd =
    audit.hardwareBomSubtotalUsd + (includeHarnessKit ? audit.harnessKitEstimateUsd : 0);

  return (
    <div
      className={
        fullStudio
          ? 'p-4 space-y-3.5 flex-1 min-h-0 overflow-y-auto'
          : 'p-4 space-y-3.5 max-h-[545px] overflow-y-auto'
      }
    >
      {/* 1. Electrical Architecture Rover Presets */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-600" />
            <span>Build New Electrical Rover</span>
          </h4>
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md text-[10px] font-mono">
            {([12, 24, 48] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => onChangeBusVoltage(v)}
                className={`px-2 py-0.5 rounded cursor-pointer whitespace-nowrap shrink-0 ${
                  busVoltage === v
                    ? 'bg-[#174D36] text-white font-semibold'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {v}V Bus
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {ELECTRICAL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onChangeBusVoltage(preset.busVoltage);
                onLoadElectricalPreset(preset.id);
              }}
              className="p-2 rounded-lg border border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/40 bg-white text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-slate-900 truncate">
                  {preset.name}
                </span>
                <span className="font-mono text-[9.5px] text-emerald-800 shrink-0">
                  {preset.badge}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2 leading-snug">
                {preset.summary}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* 2. Interactive Electrical Wiring & Bus Schematic */}
      <div className="rounded-xl border border-slate-200 bg-[#0c131c] p-3 text-white space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold text-sky-300 flex items-center gap-1.5">
            <Cable className="w-3.5 h-3.5" />
            <span>Live Electrical Harness Schematic</span>
          </div>
          <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded text-[10px]">
            <button
              type="button"
              onClick={() => setSchematicFilter('power')}
              className={`px-2 py-0.5 rounded cursor-pointer whitespace-nowrap ${
                schematicFilter === 'power'
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'text-slate-300'
              }`}
            >
              Power Rails
            </button>
            <button
              type="button"
              onClick={() => setSchematicFilter('signal')}
              className={`px-2 py-0.5 rounded cursor-pointer whitespace-nowrap ${
                schematicFilter === 'signal'
                  ? 'bg-sky-400 text-slate-950 font-semibold'
                  : 'text-slate-300'
              }`}
            >
              CAN / I2C / PWM
            </button>
          </div>
        </div>

        <svg
          viewBox="0 0 360 156"
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Interactive rover electrical wiring schematic"
        >
          {/* Power / Signal Connection Lines */}
          {schematicFilter === 'power' ? (
            <g strokeWidth="2" fill="none">
              <path
                d="M 78 36 L 116 36"
                stroke={solarInst ? '#38bdf8' : '#334155'}
                strokeDasharray={solarInst ? undefined : '4 3'}
              />
              <path
                d="M 78 96 L 116 96"
                stroke={batInst ? '#10b981' : '#ef4444'}
                strokeDasharray={batInst ? undefined : '4 3'}
              />
              <path d="M 184 36 L 204 36 L 204 96 L 184 96" stroke="#f59e0b" />
              <path
                d="M 204 66 L 222 66"
                stroke={estopInst ? '#ef4444' : '#64748b'}
              />
              <path d="M 252 94 L 252 106 L 184 106" stroke="#10b981" />
              <path d="M 288 66 L 302 66" stroke="#f59e0b" />
            </g>
          ) : (
            <g strokeWidth="1.8" fill="none">
              <path d="M 150 56 L 150 80" stroke="#38bdf8" />
              <path d="M 184 126 L 222 126" stroke="#38bdf8" />
              <path d="M 288 126 L 304 126" stroke="#a78bfa" />
              <path d="M 255 92 L 255 104" stroke="#34d399" />
            </g>
          )}

          {/* Node 1: Solar PV / MPPT */}
          <g
            className="cursor-pointer"
            onClick={() => focusIfMounted(solarInst, 'mppt_solar_ctrl')}
          >
            <rect
              x="8"
              y="14"
              width="70"
              height="44"
              rx="6"
              fill={solarInst ? '#0f294a' : '#161f2c'}
              stroke={solarInst ? '#38bdf8' : '#334155'}
              strokeWidth="1.3"
            />
            <text x="43" y="31" textAnchor="middle" fill="#e2e8f0" fontSize="8" fontWeight="700">
              SOLAR / MPPT
            </text>
            <text x="43" y="45" textAnchor="middle" fill="#7dd3fc" fontSize="7" fontFamily="monospace">
              {audit.solarHarvestW > 0 ? `+${audit.solarHarvestW}W PV` : '+ Mount PV'}
            </text>
          </g>

          {/* Node 2: Main Battery Pack */}
          <g
            className="cursor-pointer"
            onClick={() => focusIfMounted(batInst, 'battery_4s_15ah')}
          >
            <rect
              x="8"
              y="74"
              width="70"
              height="44"
              rx="6"
              fill={batInst ? '#064e3b' : '#2a161b'}
              stroke={batInst ? '#10b981' : '#f43f5e'}
              strokeWidth="1.3"
            />
            <text x="43" y="91" textAnchor="middle" fill="#ecfdf5" fontSize="8" fontWeight="700">
              BATTERY
            </text>
            <text x="43" y="105" textAnchor="middle" fill="#6ee7b7" fontSize="7" fontFamily="monospace">
              {batInst ? `${audit.batteryWh}Wh · ${busVoltage}V` : 'Missing Pack'}
            </text>
          </g>

          {/* Node 3: 40A Blade PDU */}
          <g
            className="cursor-pointer"
            onClick={() => focusIfMounted(pduInst, 'pdu_fuse_block')}
          >
            <rect
              x="116"
              y="14"
              width="68"
              height="44"
              rx="6"
              fill={pduInst ? '#451a03' : '#161f2c'}
              stroke={pduInst ? '#f59e0b' : '#475569'}
              strokeWidth="1.3"
            />
            <text x="150" y="31" textAnchor="middle" fill="#fef3c7" fontSize="8" fontWeight="700">
              40A PDU
            </text>
            <text x="150" y="45" textAnchor="middle" fill="#fcd34d" fontSize="7" fontFamily="monospace">
              {pduInst ? `${audit.recommendedFuseA}A Fuse` : '+ Mount PDU'}
            </text>
          </g>

          {/* Node 4: DC-DC Buck / BMS */}
          <g
            className="cursor-pointer"
            onClick={() => focusIfMounted(buckInst, 'dcdc_buck_24_5')}
          >
            <rect
              x="116"
              y="74"
              width="68"
              height="68"
              rx="6"
              fill={buckInst ? '#064e3b' : '#161f2c'}
              stroke={buckInst ? '#34d399' : '#475569'}
              strokeWidth="1.3"
            />
            <text x="150" y="92" textAnchor="middle" fill="#ecfdf5" fontSize="8" fontWeight="700">
              DC-DC BUCK
            </text>
            <text x="150" y="106" textAnchor="middle" fill="#a7f3d0" fontSize="6.8" fontFamily="monospace">
              5V: {(audit.rail5vMa / 1000).toFixed(1)}A
            </text>
            <text x="150" y="118" textAnchor="middle" fill="#a7f3d0" fontSize="6.8" fontFamily="monospace">
              3.3V: {audit.rail3v3Ma}mA
            </text>
            <text x="150" y="131" textAnchor="middle" fill="#6ee7b7" fontSize="6.5" fontFamily="monospace">
              {buckInst ? 'Regulated' : '+ Add Buck'}
            </text>
          </g>

          {/* Node 5: 40A E-Stop Contactor */}
          <g
            className="cursor-pointer"
            onClick={() => focusIfMounted(estopInst, 'estop_contactor_40a')}
          >
            <rect
              x="222"
              y="44"
              width="66"
              height="44"
              rx="6"
              fill={estopInst ? '#450a0a' : '#161f2c'}
              stroke={estopInst ? '#ef4444' : '#475569'}
              strokeWidth="1.3"
            />
            <text x="255" y="61" textAnchor="middle" fill="#fee2e2" fontSize="7.8" fontWeight="700">
              E-STOP RLY
            </text>
            <text x="255" y="75" textAnchor="middle" fill="#fca5a5" fontSize="7" fontFamily="monospace">
              {estopInst ? '<4ms Cutoff' : '+ Add Relay'}
            </text>
          </g>

          {/* Node 6: MCU & CAN-FD Bus */}
          <g
            className="cursor-pointer"
            onClick={() => focusIfMounted(mcuInst ?? canInst, 'stm32h7_rt_mcu')}
          >
            <rect
              x="222"
              y="102"
              width="66"
              height="40"
              rx="6"
              fill={mcuInst ? '#172554' : '#2a161b'}
              stroke={mcuInst ? '#60a5fa' : '#f43f5e'}
              strokeWidth="1.3"
            />
            <text x="255" y="118" textAnchor="middle" fill="#dbeafe" fontSize="7.8" fontWeight="700">
              MCU / CAN
            </text>
            <text x="255" y="131" textAnchor="middle" fill="#93c5fd" fontSize="6.8" fontFamily="monospace">
              {canInst ? 'CAN-FD 5M' : mcuInst ? 'MCU Ready' : '+ Add MCU'}
            </text>
          </g>

          {/* Node 7: Traction & Payload Load */}
          <g
            className="cursor-pointer"
            onClick={() => focusIfMounted(drvInst, 'tmc2209_stepper_drv')}
          >
            <rect
              x="302"
              y="44"
              width="50"
              height="98"
              rx="6"
              fill="#1e293b"
              stroke="#fb923c"
              strokeWidth="1.3"
            />
            <text x="327" y="66" textAnchor="middle" fill="#ffedd5" fontSize="7.5" fontWeight="700">
              LOADS
            </text>
            <text x="327" y="84" textAnchor="middle" fill="#fdba74" fontSize="7" fontFamily="monospace">
              {audit.steadyLoadW}W
            </text>
            <text x="327" y="98" textAnchor="middle" fill="#fed7aa" fontSize="6.8" fontFamily="monospace">
              {audit.steadyCurrentA}A
            </text>
            <text x="327" y="114" textAnchor="middle" fill="#fcd34d" fontSize="6.8" fontFamily="monospace">
              Pk {audit.peakCurrentA}A
            </text>
            <text x="327" y="130" textAnchor="middle" fill="#cbd5e1" fontSize="6.5" fontFamily="monospace">
              {audit.recommendedAwg}AWG
            </text>
          </g>
        </svg>

        <div className="text-[10px] text-slate-400 flex items-center justify-between">
          <span>Click any schematic block to focus in 3D or mount missing part</span>
          <span className="font-mono text-emerald-300">
            {audit.estRuntimeMin}m est. runtime
          </span>
        </div>
      </div>

      {/* 3. Harness Wire Gauge (AWG), Voltage Drop & Rail Load */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-900">
            Harness AWG &amp; Breaker Calculator
          </span>
          <span className="font-mono tabular-nums text-slate-600">
            Run: {harnessLengthM.toFixed(1)} m
          </span>
        </div>

        <input
          type="range"
          aria-label="Main harness cable run length in meters"
          min={0.4}
          max={4.0}
          step={0.2}
          value={harnessLengthM}
          onChange={(e) => setHarnessLengthM(Number(e.target.value))}
          className="w-full accent-[#174D36] cursor-pointer"
        />

        <div className="grid grid-cols-4 gap-1.5 text-[10px] font-mono tabular-nums">
          <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
            <div className="text-slate-500 font-sans">Wire Size</div>
            <div className="font-bold text-slate-900">{audit.recommendedAwg} AWG</div>
          </div>
          <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
            <div className="text-slate-500 font-sans">Main Fuse</div>
            <div className="font-bold text-amber-700">{audit.recommendedFuseA} A</div>
          </div>
          <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
            <div className="text-slate-500 font-sans">Peak Draw</div>
            <div className="font-bold text-slate-900">{audit.peakCurrentA} A</div>
          </div>
          <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
            <div className="text-slate-500 font-sans">V-Drop</div>
            <div
              className={`font-bold ${
                audit.voltageDropPct > 3 ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {audit.voltageDropPct}%
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          {[
            {
              label: '3.3V Logic Rail',
              used: audit.rail3v3Ma,
              cap: audit.cap3v3Ma,
              unit: 'mA',
            },
            {
              label: '5V Compute / NPU',
              used: audit.rail5vMa,
              cap: audit.cap5vMa,
              unit: 'mA',
            },
            {
              label: '12V Aux Actuators',
              used: audit.rail12vW,
              cap: audit.cap12vW,
              unit: 'W',
            },
            {
              label: `${busVoltage}V Traction Bus`,
              used: audit.tractionW,
              cap: audit.capTractionW,
              unit: 'W',
            },
          ].map((rail) => {
            const pct = Math.min(100, Math.round((rail.used / Math.max(1, rail.cap)) * 100));
            const over = rail.used > rail.cap;
            return (
              <div key={rail.label} className="rounded border border-slate-200 bg-white px-2 py-1">
                <div className="flex justify-between text-slate-600">
                  <span className="truncate">{rail.label}</span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      over ? 'text-rose-600' : 'text-slate-900'
                    }`}
                  >
                    {rail.used}/{rail.cap}
                    {rail.unit}
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full ${
                      over ? 'bg-rose-500' : pct > 80 ? 'bg-amber-500' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Electrical Design Rules & Safety Audit */}
      <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            <span>Electrical Safety &amp; Bus Audit</span>
          </span>
          <span className="font-mono text-[10px] text-slate-600">
            {passCount}/{audit.checks.length} Passed
          </span>
        </div>

        <div className="space-y-1">
          {audit.checks.map((chk) => {
            const fixModuleId: RosModuleId | null =
              chk.status === 'pass'
                ? null
                : chk.id === 'battery'
                ? 'battery_4s_15ah'
                : chk.id === 'estop'
                ? 'estop_contactor_40a'
                : chk.id === 'pdu_reg'
                ? !audit.hasPdu
                  ? 'pdu_fuse_block'
                  : 'dcdc_buck_24_5'
                : chk.id === 'bus_mcu'
                ? !audit.hasHostMcu
                  ? 'stm32h7_rt_mcu'
                  : !audit.hasCanHub
                  ? 'canfd_dist_hub'
                  : null
                : chk.id === 'solar_mppt'
                ? 'mppt_solar_ctrl'
                : null;

            return (
              <div
                key={chk.id}
                className="flex items-start justify-between gap-2 rounded border border-slate-100 bg-slate-50/70 px-2 py-1.5 text-[10.5px]"
              >
                <div className="flex items-start gap-1.5 min-w-0">
                  {chk.status === 'pass' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  ) : chk.status === 'warn' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{chk.label}</div>
                    <div className="text-slate-600 leading-snug">{chk.detail}</div>
                  </div>
                </div>
                {fixModuleId && (
                  <button
                    type="button"
                    onClick={() => onAddModule(fixModuleId, 'base_link')}
                    className="px-2 py-1 rounded bg-[#174D36] hover:bg-[#1f6246] text-white text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    + Fix
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Power & Electrical Components Quick-Mount */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-sky-700" />
            <span>Electrical Hardware &amp; Power Modules</span>
          </span>
          <span className="text-slate-500 font-mono">
            {audit.activeModuleCount} mounted
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1.5 max-h-[190px] overflow-y-auto pr-1">
          {CORE_ELECTRICAL_MODULE_IDS.map((modId) => {
            const spec = ROS_MODULE_CATALOG[modId];
            if (!spec) return null;
            const mounted = mountedById.get(modId) ?? [];
            return (
              <div
                key={modId}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate flex items-center gap-1.5">
                    <span className="truncate">{spec.shortName}</span>
                    {mounted.length > 0 && (
                      <span className="font-mono text-[10px] text-emerald-700 shrink-0">
                        ×{mounted.length}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                    {spec.partNumber} · ${spec.unitPriceUsd} ·{' '}
                    {spec.electronicsMeta
                      ? spec.electronicsMeta.supplyVoltage
                      : spec.batteryWh
                      ? `${spec.batteryWh}Wh`
                      : `${spec.powerDrawW}W`}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {mounted.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onRemoveModule(mounted[mounted.length - 1].instanceId)}
                      title="Remove last instance"
                      className="p-1 rounded border border-slate-200 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddModule(modId, 'base_link')}
                    className="px-2 py-1 rounded bg-[#174D36] hover:bg-[#1f6246] text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Mount</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 6. Bridge Directly to Procurement & Payment */}
      <div className="rounded-xl border border-emerald-900/15 bg-[#F7FAF8] p-3 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-900 flex items-center gap-1.5">
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-700" />
            <span>Electrical Rover Build Quote</span>
          </span>
          <span className="font-mono tabular-nums font-bold text-emerald-900 text-sm">
            ${totalEstimatedUsd.toLocaleString()}
          </span>
        </div>

        <label className="flex items-center justify-between gap-2 text-[11px] text-slate-700 cursor-pointer">
          <span className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={includeHarnessKit}
              onChange={(e) => setIncludeHarnessKit(e.target.checked)}
              className="accent-[#174D36]"
            />
            <span>
              Include crimped {audit.recommendedAwg} AWG + JST-GH harness ({harnessLengthM.toFixed(1)}m)
            </span>
          </span>
          <span className="font-mono tabular-nums text-slate-900 font-medium">
            +${audit.harnessKitEstimateUsd}
          </span>
        </label>

        <button
          type="button"
          onClick={() => onSendBuildToCheckout(includeHarnessKit, harnessLengthM)}
          className="w-full py-2 px-3 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>Send Rover BOM &amp; Harness to Checkout (${totalEstimatedUsd.toLocaleString()})</span>
        </button>
      </div>
    </div>
  );
};
