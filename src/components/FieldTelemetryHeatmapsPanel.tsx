import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Download, Layers, Navigation, TrendingDown } from 'lucide-react';
import {
  FieldHeatmapCellDatum,
  buildFleetTelemetryCsv,
  computeFieldTelemetryHeatmaps,
  triggerCsvDownload,
} from '../game/fieldTelemetryAnalytics';
import { FleetDigitalTwinSnapshot } from '../game/fleetNetworkSimulator';

interface Props {
  snapshot: FleetDigitalTwinSnapshot;
  onExportTelemetry?: (rowCount: number, filename: string) => void;
}

const HEATMAP_W = 360;
const HEATMAP_H = 248;
const CURVE_W = 380;
const CURVE_H = 156;
const VECTOR_W = 360;
const VECTOR_H = 248;

export const FieldTelemetryHeatmapsPanel: React.FC<Props> = ({
  snapshot,
  onExportTelemetry,
}) => {
  const analytics = useMemo(() => computeFieldTelemetryHeatmaps(snapshot), [snapshot]);
  const [selectedFieldId, setSelectedFieldId] = useState<string>('north');
  const [hoveredBotId, setHoveredBotId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const slipSvgRef = useRef<SVGSVGElement | null>(null);
  const battHeatmapSvgRef = useRef<SVGSVGElement | null>(null);
  const dischargeCurveSvgRef = useRef<SVGSVGElement | null>(null);
  const vectorSvgRef = useRef<SVGSVGElement | null>(null);

  const activeField: FieldHeatmapCellDatum =
    analytics.fields.find((f) => f.fieldId === selectedFieldId) ?? analytics.fields[0];
  const inspectedVector =
    (hoveredBotId
      ? analytics.botVectors.find((v) => v.deviceId === hoveredBotId)
      : undefined) ??
    analytics.botVectors.find((v) => v.deviceId === activeField?.primaryBotId) ??
    analytics.botVectors[0];

  const handleDownloadCsv = () => {
    const { csvText, rowCount, filename } = buildFleetTelemetryCsv(snapshot, analytics);
    triggerCsvDownload(csvText, filename);
    setExportNotice(
      `Exported ${rowCount} telemetry rows across ${analytics.summary.totalActiveFields} fields (${filename}).`
    );
    onExportTelemetry?.(rowCount, filename);
    window.setTimeout(() => {
      setExportNotice((cur) => (cur?.includes(filename) ? null : cur));
    }, 4500);
  };

  // 1. D3 Tractor Slip Rate Heatmap across all 16 active farm fields
  useEffect(() => {
    const svgEl = slipSvgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const margin = { top: 8, right: 8, bottom: 32, left: 8 };
    const cols = 4;
    const rows = 4;
    const innerW = HEATMAP_W - margin.left - margin.right;
    const innerH = HEATMAP_H - margin.top - margin.bottom;
    const cellW = innerW / cols;
    const cellH = innerH / rows;

    const colorScale = d3.scaleSequential(d3.interpolateYlOrRd).domain([0, 28]);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const cells = g
      .selectAll<SVGGElement, FieldHeatmapCellDatum>('g.slip-cell')
      .data(analytics.fields, (d) => d.fieldId)
      .join('g')
      .attr('class', 'slip-cell')
      .attr('transform', (d) => `translate(${d.gridCol * cellW},${d.gridRow * cellH})`)
      .style('cursor', 'pointer')
      .on('mouseenter', (_ev, d) => setSelectedFieldId(d.fieldId))
      .on('click', (_ev, d) => setSelectedFieldId(d.fieldId));

    cells
      .append('rect')
      .attr('x', 1)
      .attr('y', 1)
      .attr('width', Math.max(8, cellW - 2))
      .attr('height', Math.max(8, cellH - 2))
      .attr('rx', 3)
      .attr('fill', (d) => colorScale(Math.min(28, d.slipRatePct)))
      .attr('stroke', (d) => (d.fieldId === selectedFieldId ? '#0f172a' : '#ffffff'))
      .attr('stroke-width', (d) => (d.fieldId === selectedFieldId ? 2 : 1));

    cells
      .append('text')
      .attr('x', 6)
      .attr('y', 14)
      .attr('font-size', '9px')
      .attr('font-weight', '700')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', (d) => (d.slipRatePct >= 15 ? '#ffffff' : '#1e293b'))
      .text((d) => d.shortLabel);

    cells
      .append('text')
      .attr('x', cellW / 2)
      .attr('y', cellH / 2 + 5)
      .attr('text-anchor', 'middle')
      .attr('font-size', '12px')
      .attr('font-weight', '700')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', (d) => (d.slipRatePct >= 15 ? '#ffffff' : '#0f172a'))
      .text((d) => `${d.slipRatePct.toFixed(1)}%`);

    cells
      .append('text')
      .attr('x', cellW - 6)
      .attr('y', cellH - 6)
      .attr('text-anchor', 'end')
      .attr('font-size', '8px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', (d) => (d.slipRatePct >= 15 ? 'rgba(255,255,255,0.9)' : '#475569'))
      .text((d) => `${Math.round(d.soilTractionPct)}% grip`);

    // Discrete ramp legend bar (0% .. 14% .. 28%+)
    const legendG = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${HEATMAP_H - 22})`);
    const steps = [0, 4, 8, 12, 16, 20, 24, 28];
    const stepW = innerW / steps.length;
    legendG
      .selectAll('rect')
      .data(steps)
      .join('rect')
      .attr('x', (_d, i) => i * stepW)
      .attr('y', 0)
      .attr('width', stepW - 1)
      .attr('height', 7)
      .attr('fill', (d) => colorScale(d));
    legendG
      .append('text')
      .attr('x', 0)
      .attr('y', 18)
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', '#475569')
      .text('0% Low Slip');
    legendG
      .append('text')
      .attr('x', innerW / 2)
      .attr('y', 18)
      .attr('text-anchor', 'middle')
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', '#475569')
      .text('14% Mod');
    legendG
      .append('text')
      .attr('x', innerW)
      .attr('y', 18)
      .attr('text-anchor', 'end')
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', '#475569')
      .text('28%+ High Slip');
  }, [analytics.fields, selectedFieldId]);

  // 2a. D3 Field Battery Discharge Rate Heatmap (all 16 active farm fields)
  useEffect(() => {
    const svgEl = battHeatmapSvgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const margin = { top: 8, right: 8, bottom: 32, left: 8 };
    const cols = 4;
    const rows = 4;
    const innerW = HEATMAP_W - margin.left - margin.right;
    const innerH = HEATMAP_H - margin.top - margin.bottom;
    const cellW = innerW / cols;
    const cellH = innerH / rows;

    const colorScale = d3.scaleSequential(d3.interpolateViridis).domain([14, 2]);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const cells = g
      .selectAll<SVGGElement, FieldHeatmapCellDatum>('g.batt-cell')
      .data(analytics.fields, (d) => d.fieldId)
      .join('g')
      .attr('class', 'batt-cell')
      .attr('transform', (d) => `translate(${d.gridCol * cellW},${d.gridRow * cellH})`)
      .style('cursor', 'pointer')
      .on('mouseenter', (_ev, d) => setSelectedFieldId(d.fieldId))
      .on('click', (_ev, d) => setSelectedFieldId(d.fieldId));

    cells
      .append('rect')
      .attr('x', 1)
      .attr('y', 1)
      .attr('width', Math.max(8, cellW - 2))
      .attr('height', Math.max(8, cellH - 2))
      .attr('rx', 3)
      .attr('fill', (d) => colorScale(Math.min(14, Math.max(2, d.dischargeRatePctHr))))
      .attr('stroke', (d) => (d.fieldId === selectedFieldId ? '#0f172a' : '#ffffff'))
      .attr('stroke-width', (d) => (d.fieldId === selectedFieldId ? 2 : 1));

    cells
      .append('text')
      .attr('x', 6)
      .attr('y', 14)
      .attr('font-size', '9px')
      .attr('font-weight', '700')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', (d) => (d.dischargeRatePctHr >= 7.5 ? '#ffffff' : '#0f172a'))
      .text((d) => d.shortLabel);

    cells
      .append('text')
      .attr('x', cellW / 2)
      .attr('y', cellH / 2 + 5)
      .attr('text-anchor', 'middle')
      .attr('font-size', '11.5px')
      .attr('font-weight', '700')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', (d) => (d.dischargeRatePctHr >= 7.5 ? '#ffffff' : '#0f172a'))
      .text((d) => `${d.dischargeRatePctHr.toFixed(1)}%/h`);

    cells
      .append('text')
      .attr('x', cellW - 6)
      .attr('y', cellH - 6)
      .attr('text-anchor', 'end')
      .attr('font-size', '8px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', (d) => (d.dischargeRatePctHr >= 7.5 ? 'rgba(255,255,255,0.9)' : '#1e293b'))
      .text((d) => `${Math.round(d.batterySocPct)}% SoC`);

    const legendG = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${HEATMAP_H - 22})`);
    const steps = [2, 4, 6, 8, 10, 12, 14];
    const stepW = innerW / steps.length;
    legendG
      .selectAll('rect')
      .data(steps)
      .join('rect')
      .attr('x', (_d, i) => i * stepW)
      .attr('y', 0)
      .attr('width', stepW - 1)
      .attr('height', 7)
      .attr('fill', (d) => colorScale(d));
    legendG
      .append('text')
      .attr('x', 0)
      .attr('y', 18)
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', '#475569')
      .text('2%/h Eco');
    legendG
      .append('text')
      .attr('x', innerW / 2)
      .attr('y', 18)
      .attr('text-anchor', 'middle')
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', '#475569')
      .text('8%/h Active');
    legendG
      .append('text')
      .attr('x', innerW)
      .attr('y', 18)
      .attr('text-anchor', 'end')
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', '#475569')
      .text('14%+/h Heavy');
  }, [analytics.fields, selectedFieldId]);

  // 2b. D3 Live Battery Discharge & Drain Rate Curve
  useEffect(() => {
    const svgEl = dischargeCurveSvgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const data = analytics.dischargeCurve;
    const margin = { top: 14, right: 38, bottom: 26, left: 36 };
    const w = CURVE_W - margin.left - margin.right;
    const h = CURVE_H - margin.top - margin.bottom;

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3
      .scaleLinear()
      .domain([0, Math.max(1, data.length - 1)])
      .range([0, w]);
    const ySoc = d3.scaleLinear().domain([0, 100]).range([h, 0]);
    const maxRate = Math.max(16, d3.max(data, (d) => d.dischargeRatePctHr) ?? 16);
    const yRate = d3.scaleLinear().domain([0, maxRate]).range([h, 0]);

    // Grid lines
    g.append('g')
      .selectAll('line')
      .data([25, 50, 75, 100])
      .join('line')
      .attr('x1', 0)
      .attr('x2', w)
      .attr('y1', (d) => ySoc(d))
      .attr('y2', (d) => ySoc(d))
      .attr('stroke', '#e2e8f0')
      .attr('stroke-dasharray', '2 3');

    const avgSocLine = d3
      .line<(typeof data)[number]>()
      .x((_d, i) => x(i))
      .y((d) => ySoc(d.avgBatteryPct));
    const minSocLine = d3
      .line<(typeof data)[number]>()
      .x((_d, i) => x(i))
      .y((d) => ySoc(d.minBatteryPct));
    const rateLine = d3
      .line<(typeof data)[number]>()
      .x((_d, i) => x(i))
      .y((d) => yRate(d.dischargeRatePctHr));

    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#174D36')
      .attr('stroke-width', 2)
      .attr('d', avgSocLine);

    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#0284c7')
      .attr('stroke-width', 1.6)
      .attr('stroke-dasharray', '4 3')
      .attr('d', minSocLine);

    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#d97706')
      .attr('stroke-width', 1.6)
      .attr('d', rateLine);

    // Axes
    const yAxisLeft = d3.axisLeft(ySoc).ticks(4).tickFormat((d) => `${d}%`);
    g.append('g')
      .call(yAxisLeft)
      .selectAll('text')
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace');

    const yAxisRight = d3.axisRight(yRate).ticks(4).tickFormat((d) => `${d}/h`);
    g.append('g')
      .attr('transform', `translate(${w},0)`)
      .call(yAxisRight)
      .selectAll('text')
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', '#b45309');

    const xTickIndices =
      data.length <= 4
        ? data.map((_, i) => i)
        : [0, Math.floor((data.length - 1) / 2), data.length - 1];
    const xAxis = d3
      .axisBottom(x)
      .tickValues(xTickIndices)
      .tickFormat((idx) => data[Number(idx)]?.timeLabel ?? '');
    g.append('g')
      .attr('transform', `translate(0,${h})`)
      .call(xAxis)
      .selectAll('text')
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace');
  }, [analytics.dischargeCurve]);

  // 3. D3 Kinematic Error Vector Spatial Heatmap across all active farm fields
  useEffect(() => {
    const svgEl = vectorSvgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const defs = svg.append('defs');
    const markerDefs: Array<{ id: string; color: string }> = [
      { id: 'err-arrow-ok', color: '#059669' },
      { id: 'err-arrow-warn', color: '#d97706' },
      { id: 'err-arrow-high', color: '#e11d48' },
    ];
    for (const m of markerDefs) {
      defs
        .append('marker')
        .attr('id', m.id)
        .attr('viewBox', '0 0 10 10')
        .attr('refX', 7)
        .attr('refY', 5)
        .attr('markerWidth', 5.5)
        .attr('markerHeight', 5.5)
        .attr('orient', 'auto-start-reverse')
        .append('path')
        .attr('d', 'M 0 1 L 10 5 L 0 9 z')
        .attr('fill', m.color);
    }

    const margin = { top: 10, right: 10, bottom: 26, left: 10 };
    const innerW = VECTOR_W - margin.left - margin.right;
    const innerH = VECTOR_H - margin.top - margin.bottom;

    const xScale = d3.scaleLinear().domain([-32, 32]).range([0, innerW]);
    const yScale = d3.scaleLinear().domain([-27, 27]).range([0, innerH]);
    const errColor = d3.scaleSequential(d3.interpolateBlues).domain([0, 32]);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Draw all 16 active farm fields shaded by field kinematic tracking error
    const fieldGroups = g
      .selectAll<SVGGElement, FieldHeatmapCellDatum>('g.vec-field')
      .data(analytics.fields, (d) => d.fieldId)
      .join('g')
      .attr('class', 'vec-field')
      .style('cursor', 'pointer')
      .on('mouseenter', (_ev, d) => setSelectedFieldId(d.fieldId))
      .on('click', (_ev, d) => setSelectedFieldId(d.fieldId));

    fieldGroups
      .append('rect')
      .attr('x', (d) => xScale(d.centerX - 4.4))
      .attr('y', (d) => yScale(d.centerZ - 3.2))
      .attr('width', Math.max(16, xScale(4.4) - xScale(-4.4)))
      .attr('height', Math.max(14, yScale(3.2) - yScale(-3.2)))
      .attr('rx', 2.5)
      .attr('fill', (d) => errColor(Math.min(32, d.kinematicErrorCm)))
      .attr('fill-opacity', 0.38)
      .attr('stroke', (d) => (d.fieldId === selectedFieldId ? '#0f172a' : '#64748b'))
      .attr('stroke-width', (d) => (d.fieldId === selectedFieldId ? 1.8 : 0.8));

    fieldGroups
      .append('text')
      .attr('x', (d) => xScale(d.centerX))
      .attr('y', (d) => yScale(d.centerZ) + 3)
      .attr('text-anchor', 'middle')
      .attr('font-size', '7.5px')
      .attr('font-weight', '600')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', '#1e293b')
      .text((d) => `${d.shortLabel} ${d.kinematicErrorCm}cm`);

    // Draw directional kinematic error vectors for every active robot unit
    const vecScalePx = 1.15;
    const vecGroups = g
      .selectAll<SVGGElement, (typeof analytics.botVectors)[number]>('g.kin-vec')
      .data(analytics.botVectors, (d) => d.deviceId)
      .join('g')
      .attr('class', 'kin-vec')
      .style('cursor', 'pointer')
      .on('mouseenter', (_ev, d) => {
        setHoveredBotId(d.deviceId);
        setSelectedFieldId(d.fieldId);
      })
      .on('mouseleave', () => setHoveredBotId(null));

    vecGroups
      .append('circle')
      .attr('cx', (d) => xScale(d.xM))
      .attr('cy', (d) => yScale(d.zM))
      .attr('r', (d) => (hoveredBotId === d.deviceId ? 4.2 : 2.8))
      .attr('fill', (d) =>
        d.errorMagCm >= 20 ? '#e11d48' : d.errorMagCm >= 10 ? '#d97706' : '#059669'
      );

    vecGroups
      .append('line')
      .attr('x1', (d) => xScale(d.xM))
      .attr('y1', (d) => yScale(d.zM))
      .attr('x2', (d) => xScale(d.xM) + Math.max(-28, Math.min(28, d.dxCm * vecScalePx)))
      .attr('y2', (d) => yScale(d.zM) + Math.max(-28, Math.min(28, d.dzCm * vecScalePx)))
      .attr('stroke', (d) =>
        d.errorMagCm >= 20 ? '#e11d48' : d.errorMagCm >= 10 ? '#d97706' : '#059669'
      )
      .attr('stroke-width', (d) => (hoveredBotId === d.deviceId ? 2.4 : 1.6))
      .attr('marker-end', (d) =>
        d.errorMagCm >= 20
          ? 'url(#err-arrow-high)'
          : d.errorMagCm >= 10
          ? 'url(#err-arrow-warn)'
          : 'url(#err-arrow-ok)'
      );

    // Legend row at bottom
    const leg = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${VECTOR_H - 10})`);
    leg
      .append('text')
      .attr('x', 0)
      .attr('y', 0)
      .attr('font-size', '8.5px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('fill', '#475569')
      .text('Vectors: <10cm Nominal (Green) · 10–20cm Drift (Amber) · >20cm High Error (Red)');
  }, [analytics.botVectors, analytics.fields, hoveredBotId, selectedFieldId]);

  return (
    <section
      aria-label="Field Telemetry Heatmaps and CSV Export"
      className="bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-4"
    >
      {/* Header & CSV Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Active Farm Fields Telemetry Heatmaps &amp; CSV Export
            </h2>
          </div>
          <p className="text-xs text-[#526457] font-mono tabular-nums mt-0.5">
            {analytics.summary.totalActiveFields} active crop fields · Avg slip {analytics.summary.avgSlipPct}% (peak {analytics.summary.maxSlipPct}%) · Avg drain {analytics.summary.avgDischargePctHr}%/h · Mean kinematic error {analytics.summary.avgKinematicErrorCm} cm
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="px-3.5 py-2 rounded-md bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Telemetry CSV</span>
        </button>
      </div>

      {exportNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-mono text-emerald-900">
          {exportNotice}
        </div>
      )}

      {/* 3 Live D3 Visualization Panels */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* 1. D3 Tractor Slip Rate Heatmap */}
        <div className="border border-slate-200 rounded-lg p-3 space-y-2 bg-[#FAFBF9]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900">
              1. Tractor Slip Rate Heatmap (16 Fields)
            </span>
            <span className="font-mono text-[11px] text-amber-800">
              Peak {analytics.summary.maxSlipPct}%
            </span>
          </div>
          <div className="w-full overflow-hidden">
            <svg
              ref={slipSvgRef}
              viewBox={`0 0 ${HEATMAP_W} ${HEATMAP_H}`}
              className="w-full h-auto block select-none"
            />
          </div>
        </div>

        {/* 2. D3 Battery Discharge Heatmap & Curve */}
        <div className="border border-slate-200 rounded-lg p-3 space-y-2 bg-[#FAFBF9]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 flex items-center gap-1.5">
              <TrendingDown className="w-3.5 h-3.5 text-amber-700" />
              <span>2. Battery Discharge Heatmap (%/hr)</span>
            </span>
            <span className="font-mono text-[11px] text-slate-600">
              Fleet {analytics.summary.avgBatteryPct}% SoC
            </span>
          </div>
          <div className="w-full overflow-hidden">
            <svg
              ref={battHeatmapSvgRef}
              viewBox={`0 0 ${HEATMAP_W} ${HEATMAP_H}`}
              className="w-full h-auto block select-none"
            />
          </div>
        </div>

        {/* 3. D3 Kinematic Error Vectors Spatial Map */}
        <div className="border border-slate-200 rounded-lg p-3 space-y-2 bg-[#FAFBF9]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-sky-700" />
              <span>3. Kinematic Error Vectors (dx, dz)</span>
            </span>
            <span className="font-mono text-[11px] text-slate-600">
              Max {analytics.summary.maxKinematicErrorCm} cm
            </span>
          </div>
          <div className="w-full overflow-hidden">
            <svg
              ref={vectorSvgRef}
              viewBox={`0 0 ${VECTOR_W} ${VECTOR_H}`}
              className="w-full h-auto block select-none"
            />
          </div>
        </div>
      </div>

      {/* Bottom Row: D3 Live Discharge Curve + Interactive Selected Field Telemetry Readout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 border border-slate-200 rounded-lg p-3 bg-white space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900">
              Live Fleet Battery Discharge Curve (SoC % vs %/hr)
            </span>
            <span className="font-mono text-[10.5px] text-slate-500">
              Solid: Avg SoC · Dashed: Min Unit · Amber: %/hr
            </span>
          </div>
          <svg
            ref={dischargeCurveSvgRef}
            viewBox={`0 0 ${CURVE_W} ${CURVE_H}`}
            className="w-full h-auto block select-none"
          />
        </div>

        <div className="lg:col-span-7 border border-slate-200 rounded-lg p-3 bg-white flex flex-col justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div>
              <span className="font-semibold text-slate-900">{activeField?.label}</span>
              <span className="mx-1.5 text-slate-400">·</span>
              <span className="capitalize text-slate-600">{activeField?.crop}</span>
              <span className="mx-1.5 text-slate-400">·</span>
              <span className="font-mono text-slate-600">
                Unit {inspectedVector?.deviceId ?? activeField?.primaryBotId}
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              Hover or click any field cell or error arrow to inspect
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
            <div className="border border-slate-200 rounded px-2.5 py-2 bg-slate-50">
              <div className="text-[10px] font-sans text-slate-500">Tractor Slip / Grip</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {activeField?.slipRatePct}% slip
              </div>
              <div className="text-[10px] text-slate-500">
                {activeField?.soilTractionPct}% traction
              </div>
            </div>
            <div className="border border-slate-200 rounded px-2.5 py-2 bg-slate-50">
              <div className="text-[10px] font-sans text-slate-500">Battery Drain Rate</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {activeField?.dischargeRatePctHr}% / hr
              </div>
              <div className="text-[10px] text-slate-500">
                {activeField?.batterySocPct}% SoC · {activeField?.powerDrawW}W
              </div>
            </div>
            <div className="border border-slate-200 rounded px-2.5 py-2 bg-slate-50">
              <div className="text-[10px] font-sans text-slate-500">Kinematic Residual</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {inspectedVector?.errorMagCm ?? activeField?.kinematicErrorCm} cm
              </div>
              <div className="text-[10px] text-slate-500">
                Δx {inspectedVector?.dxCm ?? activeField?.errorDxCm} · Δz{' '}
                {inspectedVector?.dzCm ?? activeField?.errorDzCm} cm
              </div>
            </div>
            <div className="border border-slate-200 rounded px-2.5 py-2 bg-slate-50">
              <div className="text-[10px] font-sans text-slate-500">Heading Error</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {inspectedVector?.headingErrorDeg ?? activeField?.headingErrorDeg}°
              </div>
              <div className="text-[10px] text-slate-500">
                Pose ({inspectedVector?.xM ?? activeField?.centerX}m,{' '}
                {inspectedVector?.zM ?? activeField?.centerZ}m)
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
