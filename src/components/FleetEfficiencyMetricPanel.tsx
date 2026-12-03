import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { Gauge, RotateCcw, X } from 'lucide-react';
import {
  BotEnergyEfficiencyRecord,
  FleetEfficiencyMetricSnapshot,
} from '../game/fleetNetworkSimulator';

interface FleetEfficiencyMetricPanelProps {
  telemetry: FleetEfficiencyMetricSnapshot;
  onResetBaseline: () => void;
  onHide: () => void;
}

const CHART_W = 680;
const CHART_H = 152;
const MARGIN = { top: 18, right: 16, bottom: 26, left: 42 };
const INNER_W = CHART_W - MARGIN.left - MARGIN.right;
const INNER_H = CHART_H - MARGIN.top - MARGIN.bottom;

export const FleetEfficiencyMetricPanel = ({
  telemetry,
  onResetBaseline,
  onHide,
}: FleetEfficiencyMetricPanelProps) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const bots = telemetry.per_bot.slice(0, 20);
    if (bots.length === 0) return;

    const g = svg
      .append('g')
      .attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);

    const xScale = d3
      .scaleBand<string>()
      .domain(bots.map((b: BotEnergyEfficiencyRecord) => b.device_id))
      .range([0, INNER_W])
      .padding(0.24);

    const maxRatio = Math.max(
      2,
      d3.max(bots, (b: BotEnergyEfficiencyRecord) => b.efficiency_m2_per_wh) ?? 10
    );
    const yScale = d3
      .scaleLinear()
      .domain([0, maxRatio * 1.18])
      .nice()
      .range([INNER_H, 0]);

    // Horizontal grid lines
    const yTicks = yScale.ticks(4);
    g.selectAll<SVGLineElement, number>('line.eff-grid')
      .data(yTicks)
      .join('line')
      .attr('class', 'eff-grid')
      .attr('x1', 0)
      .attr('x2', INNER_W)
      .attr('y1', (d: number) => yScale(d))
      .attr('y2', (d: number) => yScale(d))
      .attr('stroke', '#E2ECE6')
      .attr('stroke-width', 0.8);

    // Bars colored by coverage-to-energy ratio relative to fleet average
    const meanRatio = telemetry.coverage_energy_ratio;
    g.selectAll<SVGRectElement, BotEnergyEfficiencyRecord>('rect.eff-bar')
      .data(bots)
      .join('rect')
      .attr('class', 'eff-bar')
      .attr('x', (d: BotEnergyEfficiencyRecord) => xScale(d.device_id) ?? 0)
      .attr('y', (d: BotEnergyEfficiencyRecord) => yScale(d.efficiency_m2_per_wh))
      .attr('width', xScale.bandwidth())
      .attr('height', (d: BotEnergyEfficiencyRecord) =>
        Math.max(1.5, INNER_H - yScale(d.efficiency_m2_per_wh))
      )
      .attr('rx', 2.5)
      .attr('fill', (d: BotEnergyEfficiencyRecord) =>
        d.efficiency_m2_per_wh >= meanRatio * 0.96
          ? '#059669'
          : d.efficiency_m2_per_wh >= meanRatio * 0.72
          ? '#D97706'
          : '#DC2626'
      )
      .attr('fill-opacity', 0.86);

    // Energy Wh dot overlay on each bar to inspect expenditure vs coverage side by side
    const maxWh = Math.max(
      0.5,
      d3.max(bots, (b: BotEnergyEfficiencyRecord) => b.energy_wh) ?? 5
    );
    const yWhScale = d3
      .scaleLinear()
      .domain([0, maxWh * 1.18])
      .range([INNER_H, 0]);

    const energyLine = d3
      .line<BotEnergyEfficiencyRecord>()
      .x((d: BotEnergyEfficiencyRecord) => (xScale(d.device_id) ?? 0) + xScale.bandwidth() * 0.5)
      .y((d: BotEnergyEfficiencyRecord) => yWhScale(d.energy_wh));

    g.append('path')
      .datum(bots)
      .attr('fill', 'none')
      .attr('stroke', '#0284C7')
      .attr('stroke-width', 1.45)
      .attr('stroke-opacity', 0.85)
      .attr('d', energyLine);

    g.selectAll<SVGCircleElement, BotEnergyEfficiencyRecord>('circle.eff-wh-dot')
      .data(bots)
      .join('circle')
      .attr('class', 'eff-wh-dot')
      .attr(
        'cx',
        (d: BotEnergyEfficiencyRecord) => (xScale(d.device_id) ?? 0) + xScale.bandwidth() * 0.5
      )
      .attr('cy', (d: BotEnergyEfficiencyRecord) => yWhScale(d.energy_wh))
      .attr('r', 2.6)
      .attr('fill', '#FFFFFF')
      .attr('stroke', '#0284C7')
      .attr('stroke-width', 1.4);

    // Mean fleet coverage/energy reference line
    const meanY = yScale(meanRatio);
    if (meanY >= 0 && meanY <= INNER_H) {
      g.append('line')
        .attr('x1', 0)
        .attr('x2', INNER_W)
        .attr('y1', meanY)
        .attr('y2', meanY)
        .attr('stroke', '#065F46')
        .attr('stroke-width', 1.1)
        .attr('stroke-dasharray', '4,3');

      g.append('text')
        .attr('x', INNER_W - 2)
        .attr('y', Math.max(10, meanY - 4))
        .attr('text-anchor', 'end')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '9px')
        .attr('font-weight', '600')
        .attr('fill', '#065F46')
        .text(`Fleet Avg ${meanRatio.toFixed(2)} m²/Wh`);
    }

    // Axes
    const xAxis = d3
      .axisBottom(xScale)
      .tickSize(3)
      .tickFormat((id: string) => id.replace('rover-', 'R'));
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(4)
      .tickSize(3)
      .tickFormat((d: d3.NumberValue) => `${Number(d).toFixed(0)}`);

    const xAxisG = g
      .append('g')
      .attr('transform', `translate(0,${INNER_H})`)
      .call(xAxis);
    const yAxisG = g.append('g').call(yAxis);

    [xAxisG, yAxisG].forEach((ax) => {
      ax.selectAll('path, line').attr('stroke', '#CBD5E1');
      ax.selectAll('text')
        .attr('fill', '#64748B')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '9.5px');
    });
  }, [telemetry]);

  const ratioTone =
    telemetry.coverage_energy_ratio >= 8
      ? 'text-emerald-700'
      : telemetry.coverage_energy_ratio >= 4.5
      ? 'text-amber-700'
      : 'text-rose-700';

  return (
    <section
      aria-label="Fleet Coverage vs Energy Efficiency Metric"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#174D36]/12 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              Fleet Coverage-to-Energy Efficiency Metric
            </h3>
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
            <span>Path coverage yield vs cumulative battery energy expenditure</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700">
              {telemetry.active_weeding_bots} weeding robots ({telemetry.coordination_mode.replace('_', ' ')})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onResetBaseline}
            className="px-2.5 py-1 text-xs font-medium rounded border border-[#174D36]/15 bg-[#F7F8F2] hover:border-emerald-400 text-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Baseline</span>
          </button>
          <button
            type="button"
            onClick={onHide}
            title="Hide Efficiency Metric panel"
            className="p-1.5 rounded border border-[#174D36]/15 bg-[#F7F8F2] hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Primary KPI Comparison Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div>
          <div className="text-[11px] text-slate-500">Coverage / Energy Ratio</div>
          <div className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${ratioTone}`}>
            {telemetry.coverage_energy_ratio.toFixed(2)}
            <span className="text-xs font-normal text-slate-500 ml-1">m²/Wh</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            {telemetry.distance_per_wh_m.toFixed(2)} m path / Wh
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Swept Coverage Area</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {telemetry.covered_area_m2.toFixed(0)}
            <span className="text-xs font-normal text-slate-500 ml-1">m²</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-emerald-700 mt-0.5">
            {telemetry.covered_area_pct.toFixed(1)}% estate · {telemetry.total_path_distance_m.toFixed(0)} m path
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Energy Expenditure</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-sky-800 mt-0.5">
            {telemetry.total_energy_wh.toFixed(2)}
            <span className="text-xs font-normal text-slate-500 ml-1">Wh</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            {telemetry.fleet_power_w.toFixed(0)} W live fleet draw
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Energy Cost per 100 m²</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {telemetry.wh_per_100m2.toFixed(1)}
            <span className="text-xs font-normal text-slate-500 ml-1">Wh</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            {telemetry.coverage_pct_per_kwh.toFixed(0)}% swept / kWh
          </div>
        </div>
      </div>

      {/* D3 Per-Robot Coverage-vs-Energy Efficiency Chart */}
      <div className="pt-2 border-t border-[#174D36]/12">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 mb-2">
          <span className="font-medium text-slate-700">
            Per-Robot Coverage Yield (m²/Wh Bars) vs Energy Used (Blue Wh Curve)
          </span>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
              Optimal Yield
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 inline-block" />
              Moderate
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 border-t-2 border-sky-600 inline-block" />
              Energy (Wh)
            </span>
          </div>
        </div>

        <div className="rounded-md border border-[#174D36]/12 bg-[#FAFDFB] overflow-hidden">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            className="w-full h-auto block"
            role="img"
            aria-label="D3 chart comparing robot fleet path coverage ratio against energy expenditure"
          />
        </div>
      </div>
    </section>
  );
};
