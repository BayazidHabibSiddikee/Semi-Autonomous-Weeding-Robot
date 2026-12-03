import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { Clock, ShieldAlert, Zap, Compass } from 'lucide-react';

interface Props {
  elapsedSec: number;
  totalEstimatedSec: number;
  weatherEfficiencyPct: number;
  obstacleReroutes: number;
  activeRobotsCount: number;
  coveragePct: number;
}

export const D3MissionCompletionETAChart: React.FC<Props> = ({
  elapsedSec,
  totalEstimatedSec,
  weatherEfficiencyPct,
  obstacleReroutes,
  activeRobotsCount,
  coveragePct,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Dynamically compute adjusted ETA based on weather speed penalty and obstacle reroutes
  const weatherPenaltyFactor = Math.max(0.6, weatherEfficiencyPct / 100);
  const obstacleDelaySec = obstacleReroutes * 4.5;
  const rawRemainingSec = Math.max(
    10,
    (totalEstimatedSec * Math.max(0.05, 1 - coveragePct / 100)) / weatherPenaltyFactor + obstacleDelaySec
  );
  const adjustedTotalEtaSec = elapsedSec + rawRemainingSec;
  const remainingEtaSec = Math.round(rawRemainingSec);

  useEffect(() => {
    if (!svgRef.current) return;

    const width = containerRef.current ? containerRef.current.clientWidth : 720;
    const height = 140;
    const margin = { top: 16, right: 24, bottom: 24, left: 24 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const g = svg
      .attr('width', width)
      .attr('height', height)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const maxTime = Math.max(120, adjustedTotalEtaSec);
    const xScale = d3.scaleLinear().domain([0, maxTime]).range([0, innerW]);

    // Background progress track
    g.append('rect')
      .attr('x', 0)
      .attr('y', 40)
      .attr('width', innerW)
      .attr('height', 18)
      .attr('rx', 9)
      .attr('fill', '#F5F2E8');

    // Elapsed progress bar
    const elapsedWidth = Math.min(innerW, xScale(elapsedSec));
    g.append('rect')
      .attr('x', 0)
      .attr('y', 40)
      .attr('width', elapsedWidth)
      .attr('height', 18)
      .attr('rx', 9)
      .attr('fill', '#174D36');

    // Predicted ETA marker line
    const etaX = Math.min(innerW, xScale(adjustedTotalEtaSec));
    g.append('line')
      .attr('x1', etaX)
      .attr('y1', 30)
      .attr('x2', etaX)
      .attr('y2', 68)
      .attr('stroke', '#d97706')
      .attr('stroke-width', 2.5)
      .attr('stroke-dasharray', '3,3');

    // Axis ticks for time milestones
    const axis = d3.axisBottom(xScale)
      .ticks(6)
      .tickFormat((d) => `${Math.round(Number(d))}s`);

    g.append('g')
      .attr('transform', `translate(0, 72)`)
      .call(axis)
      .call((selection) => {
        selection.select('.domain').attr('stroke', 'rgba(23,77,54,0.15)');
        selection.selectAll('.tick line').attr('stroke', 'rgba(23,77,54,0.15)');
        selection.selectAll('.tick text').attr('fill', '#526457').attr('font-size', '10px').attr('font-family', 'monospace');
      });

  }, [elapsedSec, adjustedTotalEtaSec]);

  const formatMinSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  };

  return (
    <section
      aria-label="Predicted Time to Completion (ETA) Chart"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#174D36]" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Predicted Time to Completion (ETA) · Weather &amp; Obstacle Aware
            </h2>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            Active Fleet: {activeRobotsCount} robots · Weather efficiency {weatherEfficiencyPct}% · {obstacleReroutes} A* reroutes
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 font-mono text-xs">
          <div className="bg-[#F5F2E8] px-3 py-1 rounded-md border border-[#174D36]/15 text-[#17211D]">
            Remaining ETA: <span className="font-semibold text-emerald-700">{formatMinSec(remainingEtaSec)}</span>
          </div>
        </div>
      </div>

      <div ref={containerRef} className="w-full rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-3 relative">
        <svg ref={svgRef} className="w-full overflow-visible" />
        
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 pt-1 border-t border-[#174D36]/10 mt-1">
          <span>Elapsed Time: {formatMinSec(elapsedSec)}</span>
          <span>Coverage: {coveragePct.toFixed(1)}%</span>
          <span className="text-amber-700">Projected Total: {formatMinSec(Math.round(adjustedTotalEtaSec))}</span>
        </div>
      </div>
    </section>
  );
};
