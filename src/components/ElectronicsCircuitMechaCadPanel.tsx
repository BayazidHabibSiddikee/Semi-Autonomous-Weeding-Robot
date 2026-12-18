import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircuitBoard,
  Download,
  FileCheck2,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import {
  CircuitSchematicConfig,
  CircuitWireConnection,
  MECHACAD_INTEGRATION_STATUS_NOTE,
  buildMechaCadExportBundle,
  computeDesignRevisionHash,
  parseAndValidateMechaCadReport,
} from '../game/mechacadIntegration';
import { SNAP_GRID_PART_CATALOG, solveSnapGridEngineering } from '../game/snapGridBuilderEngine';
import { careerEconomyStore } from '../services/careerEconomyService';

interface Props {
  onLogEvent?: (msg: string) => void;
}

export const ElectronicsCircuitMechaCadPanel: React.FC<Props> = ({ onLogEvent }) => {
  const [snap, setSnap] = useState(() => careerEconomyStore.getSnapshot());
  useEffect(() => careerEconomyStore.subscribe(() => setSnap(careerEconomyStore.getSnapshot())), []);

  const activeDesign = snap.activeDesign;
  const [circuit, setCircuit] = useState<CircuitSchematicConfig>(() => activeDesign.circuit);
  const [newWire, setNewWire] = useState<Omit<CircuitWireConnection, 'id'>>({
    fromModule: 'MCU_Core',
    fromPin: 'GPIO_OUT',
    toModule: 'Sensor_Bus',
    toPin: 'VIN',
    railType: '5V_LOGIC',
  });
  const [reportPasteText, setReportPasteText] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    setCircuit(activeDesign.circuit);
  }, [activeDesign.designId, activeDesign.circuit]);

  const physics = useMemo(() => solveSnapGridEngineering(activeDesign.blocks), [activeDesign.blocks]);

  const liveRevisionSha256 = useMemo(
    () => computeDesignRevisionHash(activeDesign.blocks, circuit, activeDesign.graph),
    [activeDesign.blocks, activeDesign.graph, circuit]
  );

  const isExactRevisionVerified =
    activeDesign.mechacadStatus === 'verified_matching_revision' &&
    activeDesign.mechacadReport?.revisionSha256 === liveRevisionSha256 &&
    Boolean(activeDesign.mechacadReport.drcPassed && activeDesign.mechacadReport.ercPassed);

  const mountedModules = useMemo(
    () =>
      Array.from(
        new Set(
          activeDesign.blocks.map((b) => SNAP_GRID_PART_CATALOG[b.partId]?.shortName ?? b.partId)
        )
      ),
    [activeDesign.blocks]
  );

  const busCurrentAmps = Number((physics.continuousPowerDrawW / circuit.busVoltage).toFixed(2));
  const recommendedAwg = busCurrentAmps > 12 ? '12 AWG' : busCurrentAmps > 5 ? '16 AWG' : '20 AWG';

  const commitCircuit = (next: CircuitSchematicConfig) => {
    setCircuit(next);
    careerEconomyStore.saveBotDesign({
      ...activeDesign,
      circuit: next,
    });
  };

  const handleAddWire = () => {
    if (!newWire.fromModule.trim() || !newWire.toModule.trim()) return;
    const wire: CircuitWireConnection = {
      id: `cw_${Date.now().toString(36).slice(-5)}`,
      ...newWire,
    };
    commitCircuit({
      ...circuit,
      wires: [...circuit.wires, wire],
    });
    setStatusNotice({ kind: 'ok', text: `Added ${wire.railType} net ${wire.fromModule} → ${wire.toModule}. Revision hash updated.` });
  };

  const handleRemoveWire = (wireId: string) => {
    commitCircuit({
      ...circuit,
      wires: circuit.wires.filter((w) => w.id !== wireId),
    });
  };

  const handleExportMechaCadBundle = () => {
    const bundle = buildMechaCadExportBundle(
      activeDesign.designId,
      activeDesign.name,
      activeDesign.blocks,
      circuit,
      activeDesign.graph
    );
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDesign.designId}-${bundle.revisionSha256}.mechacad.json`;
    a.click();
    URL.revokeObjectURL(url);
    onLogEvent?.(
      `[MechaCAD] Exported revision-locked manifest ${bundle.revisionSha256} for external MechaCAD DRC/ERC verification.`
    );
    setStatusNotice({
      kind: 'ok',
      text: `Downloaded manifest for revision ${bundle.revisionSha256}. Open in MechaCAD and import its signed verification report.`,
    });
  };

  const handleImportReport = (rawJson: string) => {
    const res = parseAndValidateMechaCadReport(rawJson, liveRevisionSha256);
    if (res.status === 'verified_matching_revision' && res.report) {
      careerEconomyStore.saveBotDesign({
        ...activeDesign,
        circuit,
        mechacadReport: res.report,
        mechacadStatus: 'verified_matching_revision',
      });
      setStatusNotice({
        kind: 'ok',
        text: `Authentic MechaCAD report verified for exact revision ${liveRevisionSha256} (${res.report.verifierTool}).`,
      });
      onLogEvent?.(
        `[MechaCAD] Verified revision ${liveRevisionSha256} via ${res.report.verifierTool}.`
      );
      setReportPasteText('');
    } else {
      setStatusNotice({
        kind: 'err',
        text: res.error ?? 'MechaCAD verification rejected.',
      });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleImportReport(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="bg-white border border-[#174D36]/15 rounded-xl overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-[#174D36]/10 bg-[#F8FAF8] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
            <CircuitBoard className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Electronics, PCB Bus &amp; MechaCAD Verification Boundary
            </h3>
            <p className="text-[11px] text-slate-600 font-mono tabular-nums">
              Active Revision: {liveRevisionSha256} · {busCurrentAmps}A @ {circuit.busVoltage}V DC ·{' '}
              {recommendedAwg} harness
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportMechaCadBundle}
          className="px-3 py-1.5 rounded-md bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export MechaCAD Manifest (.json)</span>
        </button>
      </div>

      {statusNotice && (
        <div
          className={`px-4 py-2 text-xs font-medium border-b ${
            statusNotice.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {statusNotice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
        {/* Left: Circuit Schematic & PCB Layer Settings */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <label className="rounded-lg border border-slate-200 p-2.5 bg-slate-50 space-y-1">
              <span className="text-[11px] text-slate-600 font-medium">Primary Power Rail</span>
              <select
                value={circuit.busVoltage}
                onChange={(e) =>
                  commitCircuit({
                    ...circuit,
                    busVoltage: Number(e.target.value) as 12 | 24 | 48,
                  })
                }
                className="w-full bg-white border border-slate-200 rounded px-2 py-1 font-mono font-semibold"
              >
                <option value={12}>12V DC Bus</option>
                <option value={24}>24V DC Bus</option>
                <option value={48}>48V Industrial</option>
              </select>
            </label>

            <label className="rounded-lg border border-slate-200 p-2.5 bg-slate-50 space-y-1">
              <span className="text-[11px] text-slate-600 font-medium">PCB Stackup</span>
              <select
                value={circuit.pcbLayerCount}
                onChange={(e) =>
                  commitCircuit({
                    ...circuit,
                    pcbLayerCount: Number(e.target.value) as 2 | 4,
                  })
                }
                className="w-full bg-white border border-slate-200 rounded px-2 py-1 font-mono font-semibold"
              >
                <option value={2}>2-Layer FR4</option>
                <option value={4}>4-Layer Impedance</option>
              </select>
            </label>

            <label className="rounded-lg border border-slate-200 p-2.5 bg-slate-50 space-y-1">
              <span className="text-[11px] text-slate-600 font-medium">Copper Pour</span>
              <select
                value={circuit.copperWeightOz}
                onChange={(e) =>
                  commitCircuit({
                    ...circuit,
                    copperWeightOz: Number(e.target.value) as 1 | 2,
                  })
                }
                className="w-full bg-white border border-slate-200 rounded px-2 py-1 font-mono font-semibold"
              >
                <option value={1}>1 oz Copper</option>
                <option value={2}>2 oz Heavy Power</option>
              </select>
            </label>
          </div>

          {/* Mounted Physical Hardware Summary */}
          <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
            <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-600" />
              <span>Detected Mechanical &amp; Electrical Modules ({mountedModules.length})</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {mountedModules.map((mod) => (
                <span
                  key={mod}
                  className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-800"
                >
                  {mod}
                </span>
              ))}
            </div>
          </div>

          {/* Netlist Wire Connections */}
          <div className="rounded-lg border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-800">
              <span>Control &amp; Power Netlist ({circuit.wires.length} traces)</span>
              <span className="font-mono text-[11px] text-slate-500">
                Est Load: {physics.continuousPowerDrawW}W ({busCurrentAmps}A)
              </span>
            </div>
            <div className="divide-y divide-slate-100 max-h-[220px] overflow-y-auto">
              {circuit.wires.map((w) => (
                <div
                  key={w.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="font-mono text-[11px] text-slate-800 truncate">
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold mr-2">
                      {w.railType}
                    </span>
                    {w.fromModule}.{w.fromPin} → {w.toModule}.{w.toPin}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveWire(w.id)}
                    aria-label="Remove trace"
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Add New Wire Trace */}
            <div className="p-2.5 bg-slate-50 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-6 gap-1.5 text-xs">
              <input
                type="text"
                placeholder="From module"
                value={newWire.fromModule}
                onChange={(e) => setNewWire((w) => ({ ...w, fromModule: e.target.value }))}
                className="px-2 py-1 rounded border border-slate-200 bg-white font-mono text-[11px]"
              />
              <input
                type="text"
                placeholder="From pin"
                value={newWire.fromPin}
                onChange={(e) => setNewWire((w) => ({ ...w, fromPin: e.target.value }))}
                className="px-2 py-1 rounded border border-slate-200 bg-white font-mono text-[11px]"
              />
              <input
                type="text"
                placeholder="To module"
                value={newWire.toModule}
                onChange={(e) => setNewWire((w) => ({ ...w, toModule: e.target.value }))}
                className="px-2 py-1 rounded border border-slate-200 bg-white font-mono text-[11px]"
              />
              <input
                type="text"
                placeholder="To pin"
                value={newWire.toPin}
                onChange={(e) => setNewWire((w) => ({ ...w, toPin: e.target.value }))}
                className="px-2 py-1 rounded border border-slate-200 bg-white font-mono text-[11px]"
              />
              <select
                value={newWire.railType}
                onChange={(e) =>
                  setNewWire((w) => ({
                    ...w,
                    railType: e.target.value as CircuitWireConnection['railType'],
                  }))
                }
                className="px-1.5 py-1 rounded border border-slate-200 bg-white font-mono text-[11px]"
              >
                <option value="24V_PWR">24V_PWR</option>
                <option value="5V_LOGIC">5V_LOGIC</option>
                <option value="3V3_IO">3V3_IO</option>
                <option value="CAN_FD">CAN_FD</option>
                <option value="I2C">I2C</option>
                <option value="PWM">PWM</option>
              </select>
              <button
                type="button"
                onClick={handleAddWire}
                className="px-2.5 py-1 rounded bg-[#174D36] hover:bg-[#1f6246] text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Wire</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Authentic MechaCAD Boundary */}
        <div className="lg:col-span-5 space-y-3">
          <div
            className={`rounded-xl border p-4 space-y-2.5 ${
              isExactRevisionVerified
                ? 'border-emerald-300 bg-emerald-50/70'
                : 'border-amber-300 bg-amber-50/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                {isExactRevisionVerified ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-700" />
                )}
                <span>
                  {isExactRevisionVerified
                    ? 'MechaCAD Verified (Exact Revision)'
                    : 'Unverified — External MechaCAD Required'}
                </span>
              </span>
              <span className="font-mono text-[10px] text-slate-600">{liveRevisionSha256}</span>
            </div>

            <p className="text-[11px] text-slate-700 leading-relaxed">
              {MECHACAD_INTEGRATION_STATUS_NOTE}
            </p>

            {isExactRevisionVerified && activeDesign.mechacadReport && (
              <div className="rounded-lg bg-white border border-emerald-200 p-2.5 text-[11px] font-mono text-emerald-950 space-y-1">
                <div>Verifier: {activeDesign.mechacadReport.verifierTool}</div>
                <div>
                  DRC: {activeDesign.mechacadReport.drcPassed ? 'PASS' : 'FAIL'} · ERC:{' '}
                  {activeDesign.mechacadReport.ercPassed ? 'PASS' : 'FAIL'} · Clearance:{' '}
                  {activeDesign.mechacadReport.clearanceMm}mm
                </div>
                {activeDesign.mechacadReport.notes && (
                  <div className="text-slate-600">{activeDesign.mechacadReport.notes}</div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 text-xs">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-sky-700" />
              <span>Import Authentic MechaCAD Report (mechacad.verification.v1)</span>
            </div>
            <p className="text-[11px] text-slate-600">
              AgriFarma never generates fake verification passes. Upload or paste the JSON report produced by MechaCAD matching revision <code className="font-mono">{liveRevisionSha256}</code>.
            </p>

            <label className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-medium text-slate-700">
              <Upload className="w-3.5 h-3.5 text-sky-700" />
              <span>Upload MechaCAD Report (.json)</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <textarea
              rows={4}
              value={reportPasteText}
              onChange={(e) => setReportPasteText(e.target.value)}
              placeholder='Paste mechacad.verification.v1 JSON report here…'
              className="w-full p-2 rounded-lg border border-slate-200 font-mono text-[11px] text-slate-800"
            />

            <button
              type="button"
              disabled={!reportPasteText.trim()}
              onClick={() => handleImportReport(reportPasteText)}
              className="w-full py-2 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
            >
              Validate &amp; Bind Verification Report
            </button>

            <div className="text-[10px] text-slate-500 flex items-start gap-1.5 pt-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Modifying any mechanical block, circuit net, or Robot Studio node changes the revision hash and immediately clears old verification status.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
