import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Target, RefreshCw } from 'lucide-react';

export interface MissionSuccessTimeSeriesPoint {
  timeSec: number;
  timeLabel: string;
  identifiedPct: number;
  eradicatedPct: number;
  identifiedCount: number;
  eradicatedCount: number;
  totalWeeds: number;
}

interface Props {
  data: MissionSuccessTimeSeriesPoint[];
  scenarioTitle?: string;
  elapsedSec: number;
  onReset?: () => void;
}

export const D3MissionSuccessRateChart: React.FC<Props> = ({
  data,
  scenarioTitle = 'Current Field Scenario',
  elapsedSec,
  onReset,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverPoint, setHoverPoint] = useState<MissionSuccessTimeSeriesPoint | null>(null);

  useEffect(() => {
    if (!svgRef.current || data.length === 0) return;

    const width = containerRef.current ? containerRef.current.clientWidth : 720;
    const height = 240;
    const margin = { top: 20, right: 24, bottom: 32, left: 48 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const g = svg
      .attr('width', width)
      .attr('height', height)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // X scale (time in seconds)
    const maxTime = Math.max(30, d3.max(data, (d) => d.timeSec) ?? 60);
    const xScale = d3.scaleLinear().domain([0, maxTime]).range([0, innerW]);

    // Y scale (percentage 0 to 100%)
    const yScale = d3.scaleLinear().domain([0, 100]).range([innerH, 0]);

    // Grid lines
    g.append('g')
      .attr('class', 'grid-x')
      .attr('transform', `translate(0,${innerH})`)
      .call(
        d3.axisBottom(xScale)
          .ticks(6)
          .tickSize(-innerH)
          .tickFormat((d) => `${d}s`)
      )
      .call((selection) => {
        selection.select('.domain').remove();
        selection.selectAll('.tick line').attr('stroke', 'rgba(23,77,54,0.1)').attr('stroke-dasharray', '3,3');
        selection.selectAll('.tick text').attr('fill', '#526457').attr('font-size', '11px').attr('font-family', 'monospace');
      });

    g.append('g')
      .attr('class', 'grid-y')
      .call(
        d3.axisLeft(yScale)
          .ticks(5)
          .tickSize(-innerW)
          .tickFormat((d) => `${d}%`)
      )
      .call((selection) => {
        selection.select('.domain').remove();
        selection.selectAll('.tick line').attr('stroke', 'rgba(23,77,54,0.1)').attr('stroke-dasharray', '3,3');
        selection.selectAll('.tick text').attr('fill', '#526457').attr('font-size', '11px').attr('font-family', 'monospace');
      });

    // Line generators
    const identifiedLine = d3.line<MissionSuccessTimeSeriesPoint>()
      .x((d) => xScale(d.timeSec))
      .y((d) => yScale(d.identifiedPct))
      .curve(d3.curveMonotoneX);

    const eradicatedLine = d3.line<MissionSuccessTimeSeriesPoint>()
      .x((d) => xScale(d.timeSec))
      .y((d) => yScale(d.eradicatedPct))
      .curve(d3.curveMonotoneX);

    // Area generator for eradicated vs identified
    const areaGen = d3.area<MissionSuccessTimeSeriesPoint>()
      .x((d) => xScale(d.timeSec))
      .y0((d) => yScale(d.eradicatedPct))
      .y1((d) => yScale(d.identifiedPct))
      .curve(d3.curveMonotoneX);

    // Render area between identified and eradicated
    g.append('path')
      .datum(data)
      .attr('fill', '#174D36')
      .attr('fill-opacity', 0.08)
      .attr('d', areaGen);

    // Render Identified line
    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#0284c7')
      .attr('stroke-width', 2.2)
      .attr('stroke-dasharray', '4,2')
      .attr('d', identifiedLine);

    // Render Eradicated line
    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#174D36')
      .attr('stroke-width', 2.8)
      .attr('d', eradicatedLine);

    // Interactive hover dots & overlay
    const bisect = d3.bisector((d: MissionSuccessTimeSeriesPoint) => d.timeSec).left;

    const focusCircleEradicated = g.append('circle').attr('r', 4.5).attr('fill', '#174D36').attr('stroke', '#FFFFFF').attr('stroke-width', 1.5).style('opacity', 0);
    const focusCircleIdentified = g.append('circle').attr('r', 4.5).attr('fill', '#0284c7').attr('stroke', '#FFFFFF').attr('stroke-width', 1.5).style('opacity', 0);

    const overlay = g.append('rect')
      .attr('width', innerW)
      .attr('height', innerH)
      .attr('fill', 'none')
      .attr('pointer-events', 'all');

    overlay
      .on('mousemove', function (event) {
        const [mx] = d3.pointer(event);
        const xVal = xScale.invert(mx);
        const idx = bisect(data, xVal, 1);
        const d0 = data[idx - 1];
        const d1 = data[idx];
        if (!d0) return;
        const pt = d1 && xVal - d0.timeSec > d1.timeSec - xVal ? d1 : d0;
        setHoverPoint(pt);

        focusCircleEradicated
          .attr('cx', xScale(pt.timeSec))
          .attr('cy', yScale(pt.eradicatedPct))
          .style('opacity', 1);

        focusCircleIdentified
          .attr('cx', xScale(pt.timeSec))
          .attr('cy', yScale(pt.identifiedPct))
          .style('opacity', 1);
      })
      .on('mouseleave', () => {
        setHoverPoint(null);
        focusCircleEradicated.style('opacity', 0);
        focusCircleIdentified.style('opacity', 0);
      });

  }, [data]);

  const latest = data[data.length - 1] ?? {
    timeSec: 0,
    timeLabel: '0s',
    identifiedPct: 0,
    eradicatedPct: 0,
    identifiedCount: 0,
    eradicatedCount: 0,
    totalWeeds: 40,
  };

  const activeDisplay = hoverPoint ?? latest;

  return (
    <section
      aria-label="Mission Success Rate Chart - Identified vs Eradicated Weeds"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#174D36]" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Mission Success Rate: Identified vs. Eradicated Weeds
            </h2>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            {scenarioTitle} · Duration: {Math.floor(elapsedSec / 60)}m {elapsedSec % 60}s · Total Weeds: {latest.totalWeeds}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 text-[#0284c7]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0284c7] inline-block" />
              Identified ({activeDisplay.identifiedPct}%)
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#174D36]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#174D36] inline-block" />
              Eradicated ({activeDisplay.eradicatedPct}%)
            </span>
          </div>

          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="px-2 py-1 rounded text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] border border-[#174D36]/15 text-[#17211D] flex items-center gap-1 cursor-pointer"
              title="Reset mission success tracking timeline"
            >
              <RefreshCw className="w-3 h-3 text-[#174D36]" />
              <span>Reset Timeline</span>
            </button>
          )}
        </div>
      </div>

      {/* D3 SVG Chart Container */}
      <div ref={containerRef} className="w-full rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-2 relative">
        <svg ref={svgRef} className="w-full overflow-visible" />
        
        {/* Floating live stats badge */}
        <div className="absolute top-3 right-4 rounded-md border border-[#174D36]/15 bg-white/90 backdrop-blur px-2.5 py-1.5 text-[11px] font-mono shadow-sm space-y-0.5">
          <div className="flex items-center justify-between gap-3 text-[#17211D]">
            <span className="text-slate-500">Time:</span>
            <span className="font-semibold">{activeDisplay.timeLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-3 text-[#0284c7]">
            <span>Identified:</span>
            <span className="font-semibold">{activeDisplay.identifiedCount} ({activeDisplay.identifiedPct}%)</span>
          </div>
          <div className="flex items-center justify-between gap-3 text-[#174D36]">
            <span>Eradicated:</span>
            <span className="font-semibold">{activeDisplay.eradicatedCount} ({activeDisplay.eradicatedPct}%)</span>
          </div>
        </div>
      </div>
    </section>
  );
};
