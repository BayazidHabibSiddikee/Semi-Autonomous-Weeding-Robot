import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ElectronicsRoleGroup,
  PlacedRobotModule,
  ROS_MODULE_CATALOG,
  ROS_MODULE_LIST,
  RosModuleId,
  RosModuleSpec,
} from '../game/rosPhysicsEngine';

interface Props {
  rosModules: PlacedRobotModule[];
  onAddModule: (moduleId: RosModuleId, parentLink?: string) => void;
  onRemoveModule: (instanceId: string) => void;
  onFocusModule: (instanceId: string) => void;
  onApplyElectronicsKit: (kitId: string, moduleIds: RosModuleId[]) => void;
  fullStudio?: boolean;
}

const ELECTRONICS_KITS: Array<{
  id: string;
  name: string;
  summary: string;
  moduleIds: RosModuleId[];
}> = [
  {
    id: 'ai_vision_stack',
    name: 'AI Vision + Safety Stack',
    summary: 'Hailo-8 26T NPU · STM32H7 · BNO085 · BQ25792 PMIC · INA226',
    moduleIds: [
      'jetson_orin_stack',
      'hailo8_npu_hat',
      'stm32h7_rt_mcu',
      'bno085_imu_ic',
      'bq25792_bms_pmic',
      'ina226_power_mon',
    ],
  },
  {
    id: 'lora_scout_stack',
    name: 'LoRa Mesh Field Stack',
    summary: 'ESP32-S3 · SX1262 915MHz · BNO085 IMU · INA226 · BQ25792',
    moduleIds: [
      'esp32_s3_mcu',
      'sx1262_lora_rf',
      'bno085_imu_ic',
      'ina226_power_mon',
      'bq25792_bms_pmic',
    ],
  },
  {
    id: 'gantry_laser_stack',
    name: 'Gantry & Laser Driver Stack',
    summary: 'STM32H7 · TMC2209 · PCA9685 16ch PWM · RP2040 PIO · INA226',
    moduleIds: [
      'stm32h7_rt_mcu',
      'tmc2209_stepper_drv',
      'pca9685_pwm_mux',
      'rp2040_pio_io',
      'ina226_power_mon',
      'bq25792_bms_pmic',
    ],
  },
];

const ROLE_GROUPS: Array<'All' | ElectronicsRoleGroup> = [
  'All',
  'MCU & AI Compute',
  'Motor & PWM ICs',
  'Power & BMS ICs',
  'Sensor & RF ICs',
];

export const RoverElectronicsBenchPanel: React.FC<Props> = ({
  rosModules,
  onAddModule,
  onRemoveModule,
  onFocusModule,
  onApplyElectronicsKit,
  fullStudio = false,
}) => {
  const icCatalog = useMemo(
    () => ROS_MODULE_LIST.filter((m) => m.category === 'Electronics & ICs' && m.electronicsMeta),
    []
  );

  const [roleFilter, setRoleFilter] = useState<'All' | ElectronicsRoleGroup>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedIcId, setInspectedIcId] = useState<RosModuleId>('stm32h7_rt_mcu');
  const [dutyCyclePct, setDutyCyclePct] = useState(65);
  const [busClockKhz, setBusClockKhz] = useState<100 | 400 | 1000>(400);
  const [ambientTempC, setAmbientTempC] = useState(32);

  const mountedByModuleId = useMemo(() => {
    const map = new Map<RosModuleId, PlacedRobotModule[]>();
    for (const m of rosModules) {
      if (!m.enabled) continue;
      const arr = map.get(m.moduleId) ?? [];
      arr.push(m);
      map.set(m.moduleId, arr);
    }
    return map;
  }, [rosModules]);

  const mountedElectronics = useMemo(
    () =>
      rosModules.filter(
        (m) =>
          m.enabled &&
          (ROS_MODULE_CATALOG[m.moduleId]?.category === 'Electronics & ICs' ||
            ROS_MODULE_CATALOG[m.moduleId]?.category === 'Power & Compute')
      ),
    [rosModules]
  );

  const filteredIcs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return icCatalog.filter((spec) => {
      if (roleFilter !== 'All' && spec.electronicsMeta?.group !== roleFilter) return false;
      if (!q) return true;
      return (
        spec.name.toLowerCase().includes(q) ||
        spec.shortName.toLowerCase().includes(q) ||
        spec.partNumber.toLowerCase().includes(q) ||
        spec.electronicsMeta?.chipPart.toLowerCase().includes(q) ||
        spec.electronicsMeta?.busProtocols.some((b) => b.toLowerCase().includes(q))
      );
    });
  }, [icCatalog, roleFilter, searchQuery]);

  // Real-time Power Rail & Bus Topology Diagnostics
  const diagnostics = useMemo(() => {
    const enabled = rosModules.filter((m) => m.enabled);
    const hasPmic = enabled.some(
      (m) => m.moduleId === 'bq25792_bms_pmic' || m.moduleId === 'dcdc_buck_24_5'
    );
    const hasPdu = enabled.some((m) => m.moduleId === 'pdu_fuse_block');
    const hasHeavyBatt = enabled.some((m) => m.moduleId === 'battery_4s_15ah');
    const hasSolar = enabled.some(
      (m) => m.moduleId === 'solar_canopy_24w' || m.moduleId === 'mppt_solar_ctrl'
    );
    const hasMcuOrCompute = enabled.some((m) => {
      const id = m.moduleId;
      return (
        id === 'jetson_orin_stack' ||
        id === 'stm32h7_rt_mcu' ||
        id === 'esp32_s3_mcu' ||
        id === 'rp2040_pio_io'
      );
    });

    let rail3v3Ma = 80;
    let rail5vMa = 120;
    let railHighW = 0;

    const i2cAddresses = new Map<string, string[]>();
    const busCounts: Record<string, number> = {
      'CAN-FD': 0,
      I2C: 0,
      SPI: 0,
      UART: 0,
      PWM: 0,
    };

    for (const m of enabled) {
      const spec = ROS_MODULE_CATALOG[m.moduleId];
      if (!spec) continue;

      if (spec.electronicsMeta) {
        const meta = spec.electronicsMeta;
        if (meta.supplyVoltage === '3.3V') rail3v3Ma += meta.railDrawMa;
        else if (meta.supplyVoltage === '5V') rail5vMa += meta.railDrawMa;
        else railHighW += Math.max(0, spec.powerDrawW);

        for (const b of meta.busProtocols) {
          if (b in busCounts) busCounts[b] += 1;
        }
        if (meta.i2cAddress) {
          const prev = i2cAddresses.get(meta.i2cAddress) ?? [];
          prev.push(spec.shortName);
          i2cAddresses.set(meta.i2cAddress, prev);
        }
      } else if (spec.category === 'Perception') {
        rail5vMa += Math.round((spec.powerDrawW / 5) * 1000);
        busCounts.SPI += 1;
      } else if (spec.category === 'Drivetrain' || spec.category === 'Actuators & Payload') {
        railHighW += Math.max(0, spec.powerDrawW);
        busCounts.PWM += 1;
      } else if (spec.id === 'jetson_orin_stack') {
        rail5vMa += 2400;
        busCounts['CAN-FD'] += 1;
        busCounts.I2C += 1;
      }
    }

    const cap3v3Ma = hasPmic ? 3600 : 1200;
    const cap5vMa = hasPmic ? 7500 : 2800;
    const capHighW = hasPdu ? 480 : hasHeavyBatt ? 180 : 95;

    const i2cCollisions = Array.from(i2cAddresses.entries())
      .filter(([, names]) => names.length > 1)
      .map(([addr, names]) => `${addr} (${names.join(' + ')})`);

    const warnings: string[] = [];
    if (!hasMcuOrCompute) {
      warnings.push('No host MCU or Jetson compute board mounted to drive telemetry buses.');
    }
    if (rail3v3Ma > cap3v3Ma) {
      warnings.push('3.3V logic rail overloaded — mount TI BQ25792 PMIC to expand capacity.');
    }
    if (rail5vMa > cap5vMa) {
      warnings.push('5V compute/servo rail near brownout — add BQ25792 5.5A buck stage.');
    }
    if (railHighW > capHighW) {
      warnings.push('24V actuator load exceeds standard pack burst — upgrade to 15Ah 4S battery.');
    }
    if (i2cCollisions.length > 0) {
      warnings.push(`Duplicate I2C address detected: ${i2cCollisions.join(', ')}.`);
    }

    return {
      rail3v3Ma,
      cap3v3Ma,
      rail5vMa,
      cap5vMa,
      railHighW: Math.round(railHighW),
      capHighW,
      hasPmic,
      hasSolar,
      busCounts,
      i2cAddresses: Array.from(i2cAddresses.entries()),
      warnings,
    };
  }, [rosModules]);

  const inspectedSpec: RosModuleSpec =
    ROS_MODULE_CATALOG[inspectedIcId] ?? icCatalog[0];
  const inspectedMeta = inspectedSpec.electronicsMeta!;
  const inspectedMountedCount = mountedByModuleId.get(inspectedSpec.id)?.length ?? 0;

  // Live Bench Probe Thermal & Signal Integrity Calculation
  const probeMetrics = useMemo(() => {
    const loadRatio = dutyCyclePct / 100;
    const activePowerW = inspectedSpec.powerDrawW * (0.32 + loadRatio * 0.85);
    const freqFactor = busClockKhz === 1000 ? 1.16 : busClockKhz === 400 ? 1.05 : 1.0;
    const junctionTempC = Math.round(
      ambientTempC + activePowerW * inspectedMeta.thermalResistanceCPerW * freqFactor
    );
    const thermalMarginC = inspectedMeta.maxJunctionC - junctionTempC;
    const railNomV =
      inspectedMeta.supplyVoltage === '3.3V'
        ? 3.3
        : inspectedMeta.supplyVoltage === '5V'
        ? 5.0
        : inspectedMeta.supplyVoltage === '24V'
        ? 24.0
        : 12.0;
    const busResistanceOhm = diagnostics.hasPmic ? 0.045 : 0.11;
    const peakMa = Math.round(inspectedMeta.railDrawMa * (0.35 + loadRatio * 0.85));
    const droopMv = Math.round(peakMa * busResistanceOhm);
    const measuredRailV = Number((railNomV - droopMv / 1000).toFixed(2));
    const slewRisk =
      busClockKhz === 1000 && !inspectedMeta.busProtocols.includes('SPI') && !inspectedMeta.busProtocols.includes('CAN-FD');

    return {
      activePowerW: Number(activePowerW.toFixed(2)),
      junctionTempC,
      thermalMarginC,
      peakMa,
      droopMv,
      measuredRailV,
      slewRisk,
      overTemp: thermalMarginC < 12,
    };
  }, [ambientTempC, busClockKhz, diagnostics.hasPmic, dutyCyclePct, inspectedMeta, inspectedSpec.powerDrawW]);

  // Oscilloscope SVG waveform path for selected IC
  const scopePath = useMemo(() => {
    const cycles = 4;
    const width = 260;
    const highY = 10;
    const lowY = 40;
    const duty = Math.max(0.08, Math.min(0.92, dutyCyclePct / 100));
    const stepW = width / cycles;
    let d = `M 0 ${lowY}`;
    for (let i = 0; i < cycles; i++) {
      const x0 = i * stepW;
      const xRise = x0 + 4;
      const xHighEnd = x0 + stepW * duty;
      const xFall = Math.min(x0 + stepW - 2, xHighEnd + 4);
      const droopShift = Math.min(4, probeMetrics.droopMv / 28);
      d += ` L ${xRise.toFixed(1)} ${highY + droopShift} L ${xHighEnd.toFixed(1)} ${highY + droopShift} L ${xFall.toFixed(1)} ${lowY} L ${(x0 + stepW).toFixed(1)} ${lowY}`;
    }
    return d;
  }, [dutyCyclePct, probeMetrics.droopMv]);

  return (
    <div
      className={
        fullStudio
          ? 'p-4 space-y-3.5 flex-1 min-h-0 overflow-y-auto'
          : 'p-4 space-y-3.5 max-h-[545px] overflow-y-auto'
      }
    >
      {/* One-Click Curated Rover Electronics Stack Kits */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-emerald-700" />
            <span>Electronics Stack Presets</span>
          </h4>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {mountedElectronics.length} boards mounted
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          {ELECTRONICS_KITS.map((kit) => (
            <button
              key={kit.id}
              type="button"
              onClick={() => onApplyElectronicsKit(kit.id, kit.moduleIds)}
              className="p-2 rounded-lg border border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/40 bg-white text-left cursor-pointer transition-colors"
            >
              <div className="text-[11px] font-semibold text-slate-900 truncate">{kit.name}</div>
              <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-2 leading-snug">
                {kit.summary}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Live Power Rail & Bus Topology Diagnostic Matrix */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-600" />
            <span>Power Rails &amp; Bus Topology</span>
          </span>
          <span
            className={`font-medium flex items-center gap-1 ${
              diagnostics.warnings.length === 0 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {diagnostics.warnings.length === 0 ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Nominal</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{diagnostics.warnings.length} Advisory</span>
              </>
            )}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-[10px]">
          {[
            {
              label: '3.3V Logic',
              used: diagnostics.rail3v3Ma,
              cap: diagnostics.cap3v3Ma,
              unit: 'mA',
            },
            {
              label: '5V Compute',
              used: diagnostics.rail5vMa,
              cap: diagnostics.cap5vMa,
              unit: 'mA',
            },
            {
              label: '24V Drive',
              used: diagnostics.railHighW,
              cap: diagnostics.capHighW,
              unit: 'W',
            },
          ].map((rail) => {
            const pct = Math.min(100, Math.round((rail.used / Math.max(1, rail.cap)) * 100));
            const over = rail.used > rail.cap;
            return (
              <div key={rail.label} className="rounded border border-slate-200 bg-white px-2 py-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>{rail.label}</span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      over ? 'text-rose-600' : 'text-slate-900'
                    }`}
                  >
                    {rail.used}/{rail.cap}
                    {rail.unit}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      over ? 'bg-rose-500' : pct > 80 ? 'bg-amber-500' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] font-mono tabular-nums text-slate-600 pt-0.5">
          <span>
            CAN-FD: {diagnostics.busCounts['CAN-FD']} · SPI: {diagnostics.busCounts.SPI} · I2C:{' '}
            {diagnostics.busCounts.I2C} · PWM: {diagnostics.busCounts.PWM}
          </span>
          {diagnostics.i2cAddresses.length > 0 && (
            <span className="truncate text-slate-500">
              I2C Map: {diagnostics.i2cAddresses.map(([addr]) => addr).join(', ')}
            </span>
          )}
        </div>

        {diagnostics.warnings.length > 0 && (
          <div className="text-[10.5px] text-amber-900 bg-amber-50 border border-amber-200 rounded px-2 py-1.5 space-y-0.5">
            {diagnostics.warnings.map((w, idx) => (
              <div key={idx}>{w}</div>
            ))}
          </div>
        )}
      </div>

      {/* Rover IC & Electronics Library */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search rover ICs and electronics"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search STM32, ESP32, Hailo-8, CAN, I2C..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {ROLE_GROUPS.map((grp) => (
            <button
              key={grp}
              type="button"
              onClick={() => setRoleFilter(grp)}
              className={`px-2 py-1 text-[10px] font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                roleFilter === grp
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {grp}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-1.5 max-h-[195px] overflow-y-auto pr-1">
          {filteredIcs.map((spec) => {
            const meta = spec.electronicsMeta!;
            const mountedList = mountedByModuleId.get(spec.id) ?? [];
            const isMounted = mountedList.length > 0;
            const isInspected = inspectedSpec.id === spec.id;

            return (
              <div
                key={spec.id}
                onClick={() => setInspectedIcId(spec.id)}
                className={`p-2 rounded-lg border cursor-pointer transition-colors ${
                  isInspected
                    ? 'border-sky-600 bg-sky-50/45'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate flex items-center gap-1.5">
                      <span className="truncate">{spec.name}</span>
                      {isMounted && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      )}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5 truncate">
                      {meta.chipPart} · {meta.packageType} · {meta.supplyVoltage} · {meta.clockLabel}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                      Bus: {meta.busProtocols.join(' / ')}
                      {meta.i2cAddress ? ` · Addr ${meta.i2cAddress}` : ''} · {spec.powerDrawW}W
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isMounted && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectedIcId(spec.id);
                            onFocusModule(mountedList[0].instanceId);
                          }}
                          className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-medium text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Focus 3D ({mountedList.length})
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveModule(mountedList[mountedList.length - 1].instanceId);
                          }}
                          title="Remove last mounted instance"
                          className="p-1 rounded border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectedIcId(spec.id);
                        onAddModule(spec.id, 'base_link');
                      }}
                      className="px-2 py-1 rounded bg-[#174D36] hover:bg-[#1f6246] text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Mount</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive IC Pinout & Live Signal Bench Probe */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span>IC Pinout &amp; Signal Bench Probe: {inspectedSpec.shortName}</span>
            </div>
            <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
              {inspectedMeta.chipPart} · {inspectedMeta.packageType} ·{' '}
              {inspectedMountedCount > 0 ? `${inspectedMountedCount} Mounted on Rover` : 'Bench Preview'}
            </div>
          </div>
          <span
            className={`text-[10.5px] font-semibold whitespace-nowrap ${
              probeMetrics.overTemp || probeMetrics.slewRisk ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {probeMetrics.overTemp
              ? 'Thermal Throttling'
              : probeMetrics.slewRisk
              ? '1 MHz I2C Slew Warning'
              : 'Signal Timing Valid'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          {/* Custom SVG IC Package Pinout */}
          <div className="sm:col-span-6 rounded-md border border-slate-200 bg-slate-50 p-2">
            <svg
              viewBox="0 0 240 132"
              className="w-full h-auto block"
              role="img"
              aria-label={`${inspectedSpec.shortName} IC pinout diagram`}
            >
              {/* PCB Traces & IC Package */}
              <rect x="68" y="12" width="104" height="108" rx="6" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
              <circle cx="80" cy="24" r="3" fill="#38bdf8" />
              <text
                x="120"
                y="62"
                textAnchor="middle"
                fill="#e2e8f0"
                fontSize="9"
                fontFamily="ui-monospace, monospace"
                fontWeight="700"
              >
                {inspectedSpec.shortName}
              </text>
              <text
                x="120"
                y="75"
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="7"
                fontFamily="ui-monospace, monospace"
              >
                {inspectedMeta.packageType}
              </text>

              {inspectedMeta.pinBanks
                .find((b) => b.side === 'L')
                ?.pins.slice(0, 6)
                .map((pin, idx) => {
                  const y = 24 + idx * 17;
                  return (
                    <g key={`L-${pin}`}>
                      <rect x="58" y={y - 3} width="10" height="6" rx="1" fill="#eab308" />
                      <text
                        x="54"
                        y={y + 2.5}
                        textAnchor="end"
                        fill="#334155"
                        fontSize="7.2"
                        fontFamily="ui-monospace, monospace"
                      >
                        {pin}
                      </text>
                    </g>
                  );
                })}

              {inspectedMeta.pinBanks
                .find((b) => b.side === 'R')
                ?.pins.slice(0, 6)
                .map((pin, idx) => {
                  const y = 24 + idx * 17;
                  return (
                    <g key={`R-${pin}`}>
                      <rect x="172" y={y - 3} width="10" height="6" rx="1" fill="#eab308" />
                      <text
                        x="186"
                        y={y + 2.5}
                        textAnchor="start"
                        fill="#334155"
                        fontSize="7.2"
                        fontFamily="ui-monospace, monospace"
                      >
                        {pin}
                      </text>
                    </g>
                  );
                })}
            </svg>
          </div>

          {/* Live Oscilloscope Trace & Bench Telemetry */}
          <div className="sm:col-span-6 space-y-2">
            <div className="rounded-md border border-slate-200 bg-[#0b131c] p-2">
              <div className="flex items-center justify-between text-[9.5px] font-mono tabular-nums text-slate-300 mb-1">
                <span>CH1: {inspectedMeta.busProtocols[0]} / PWM</span>
                <span className="text-cyan-300">
                  {busClockKhz} kHz · {dutyCyclePct}% Duty
                </span>
              </div>
              <svg viewBox="0 0 260 48" className="w-full h-11 block">
                <line x1="0" y1="24" x2="260" y2="24" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
                <path d={scopePath} fill="none" stroke="#22d3ee" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums">
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1">
                <div className="text-slate-500">Rail V</div>
                <div className="font-semibold text-slate-900">
                  {probeMetrics.measuredRailV}V
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1">
                <div className="text-slate-500">Load</div>
                <div className="font-semibold text-slate-900">{probeMetrics.peakMa}mA</div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1">
                <div className="text-slate-500">Die Tj</div>
                <div
                  className={`font-semibold ${
                    probeMetrics.overTemp ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {probeMetrics.junctionTempC}°C
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bench Signal Probe Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-[10.5px]">
          <label className="block">
            <div className="flex justify-between text-slate-600 mb-0.5">
              <span>Load / PWM Duty</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {dutyCyclePct}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={dutyCyclePct}
              onChange={(e) => setDutyCyclePct(Number(e.target.value))}
              className="w-full accent-sky-600 cursor-pointer"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-slate-600 mb-0.5">
              <span>Ambient Temp</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {ambientTempC}°C
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={60}
              step={1}
              value={ambientTempC}
              onChange={(e) => setAmbientTempC(Number(e.target.value))}
              className="w-full accent-amber-600 cursor-pointer"
            />
          </label>

          <div className="block">
            <div className="text-slate-600 mb-1">Bus Clock</div>
            <div className="grid grid-cols-3 gap-1">
              {([100, 400, 1000] as const).map((khz) => (
                <button
                  key={khz}
                  type="button"
                  onClick={() => setBusClockKhz(khz)}
                  className={`py-1 rounded border text-[10px] font-mono tabular-nums cursor-pointer ${
                    busClockKhz === khz
                      ? 'border-sky-600 bg-sky-50 text-sky-900 font-semibold'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {khz === 1000 ? '1M' : `${khz}k`}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
