import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Activity, RadioTower, RotateCcw, Signal, WifiOff } from 'lucide-react';
import type { FleetSnapshot } from './FleetNetworkPanel';

interface Props {
  snapshot: FleetSnapshot;
  compact?: boolean;
}

type LayoutMode = 'spatial' | 'force';

interface D3NodeDatum {
  id: string;
  label: string;
  isGateway: boolean;
  isSupervisory: boolean;
  online: boolean;
  linkMode: 'direct' | 'mesh' | 'offline';
  nextHop: string | null;
  hopCount: number;
  rssi?: number;
  snr?: number;
  batteryPct?: number;
  sequence: number;
  x: number;
  y: number;
  fx?: number | null;
  fy?: number | null;
}

interface D3LinkDatum {
  id: string;
  sourceId: string;
  targetId: string;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  online: boolean;
  linkMode: 'direct' | 'mesh' | 'offline';
  rssi?: number;
  snr?: number;
  color: string;
  width: number;
}

const SVG_W = 400;
const SVG_H = 276;
const PAD = 28;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getSignalQuality(
  rssi: number | undefined,
  snr: number | undefined,
  online: boolean
): { label: string; color: string; barPct: number } {
  if (!online) {
    return { label: 'OFFLINE', color: '#f87171', barPct: 0 };
  }
  const r = typeof rssi === 'number' ? rssi : -70;
  const s = typeof snr === 'number' ? snr : 10;
  const barPct = clamp(Math.round(((r + 115) / 65) * 100), 10, 100);
  if (r >= -75 && s >= 8) {
    return { label: 'STRONG', color: '#34d399', barPct };
  }
  if (r >= -92 && s >= 3) {
    return { label: 'DEGRADED', color: '#fbbf24', barPct };
  }
  return { label: 'MARGINAL', color: '#fb923c', barPct };
}

export const D3FleetTopologyGraph: React.FC<Props> = ({ snapshot, compact = false }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const forcePosRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('spatial');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const gwFailed = Boolean(snapshot.gateway_failed);
  const rangeM = snapshot.radio?.range_m ?? 1200;

  // D3 linear scales mapping field coordinates (0..240 cm, 0..160 cm) into the SVG canvas
  const { xScale, yScale, rssiWidthScale } = useMemo(() => {
    return {
      xScale: d3.scaleLinear().domain([0, 240]).range([PAD, SVG_W - PAD]).clamp(true),
      yScale: d3.scaleLinear().domain([0, 160]).range([PAD, SVG_H - PAD]).clamp(true),
      rssiWidthScale: d3.scaleLinear().domain([-110, -50]).range([1.2, 3.4]).clamp(true),
    };
  }, []);

  // Build D3 node & link datasets from current snapshot
  const { nodes, links, selectedNode } = useMemo(() => {
    const gwX = SVG_W / 2;
    const gwY = SVG_H / 2;

    const gatewayNode: D3NodeDatum = {
      id: 'GW-PI',
      label: gwFailed ? 'DOWN' : 'PI-GW',
      isGateway: true,
      isSupervisory: false,
      online: !gwFailed,
      linkMode: 'direct',
      nextHop: null,
      hopCount: 0,
      sequence: 0,
      x: gwX,
      y: gwY,
      fx: gwX,
      fy: gwY,
    };

    const robotNodes: D3NodeDatum[] = snapshot.nodes.map((node, idx) => {
      const pose = node.payload.pose_measured as Record<string, unknown> | undefined;
      const rssi = typeof node.payload.rssi_dbm === 'number' ? node.payload.rssi_dbm : undefined;
      const snr = typeof node.payload.snr_db === 'number' ? node.payload.snr_db : undefined;
      const batteryPct =
        typeof node.payload.battery_pct === 'number' ? node.payload.battery_pct : undefined;

      let nx = gwX + Math.cos((idx / Math.max(1, snapshot.nodes.length)) * Math.PI * 2) * 102;
      let ny = gwY + Math.sin((idx / Math.max(1, snapshot.nodes.length)) * Math.PI * 2) * 78;

      if (layoutMode === 'spatial' && pose && typeof pose.x_cm === 'number' && typeof pose.y_cm === 'number') {
        nx = xScale(pose.x_cm);
        ny = yScale(pose.y_cm);
      } else if (layoutMode === 'force') {
        // Signal-strength radial distance around central gateway via D3 force positions
        const existing = forcePosRef.current.get(node.device_id);
        if (existing) {
          nx = existing.x;
          ny = existing.y;
        } else {
          const distNorm = node.online && typeof rssi === 'number' ? clamp((-rssi - 45) / 65, 0.25, 1) : 1.05;
          const angle = (idx / Math.max(1, snapshot.nodes.length)) * Math.PI * 2;
          nx = gwX + Math.cos(angle) * (46 + distNorm * 88);
          ny = gwY + Math.sin(angle) * (36 + distNorm * 66);
        }
      }

      return {
        id: node.device_id,
        label: node.device_id.replace('rover-', 'R'),
        isGateway: false,
        isSupervisory: Boolean(node.is_supervisory),
        online: node.online,
        linkMode: node.link_mode ?? (node.online ? 'direct' : 'offline'),
        nextHop: node.next_hop ?? null,
        hopCount: node.hop_count ?? (node.online ? 1 : 0),
        rssi,
        snr,
        batteryPct,
        sequence: node.sequence,
        x: nx,
        y: ny,
      };
    });

    if (layoutMode === 'force') {
      // Run a deterministic synchronous D3 force simulation anchored on the central gateway
      const simNodes: D3NodeDatum[] = [gatewayNode, ...robotNodes];
      const simLinks = robotNodes.map((r) => {
        const targetId =
          r.linkMode === 'mesh' && r.nextHop && robotNodes.some((n) => n.id === r.nextHop)
            ? r.nextHop
            : 'GW-PI';
        const atten = typeof r.rssi === 'number' ? clamp((-r.rssi - 48) / 60, 0.2, 1.1) : 1.15;
        return {
          source: r.id,
          target: targetId,
          distance: r.online ? 44 + atten * 78 : 124,
        };
      });

      const simulation = d3
        .forceSimulation<D3NodeDatum>(simNodes)
        .force(
          'link',
          d3
            .forceLink<D3NodeDatum, { source: string; target: string; distance: number }>(simLinks)
            .id((d) => d.id)
            .distance((l) => l.distance)
            .strength(0.75)
        )
        .force('charge', d3.forceManyBody<D3NodeDatum>().strength(-95))
        .force('collide', d3.forceCollide<D3NodeDatum>(22))
        .stop();

      for (let i = 0; i < 45; i++) simulation.tick();

      robotNodes.forEach((n) => {
        n.x = clamp(n.x, PAD, SVG_W - PAD);
        n.y = clamp(n.y, PAD, SVG_H - PAD);
        forcePosRef.current.set(n.id, { x: n.x, y: n.y });
      });
    }

    const nodeById = new Map<string, D3NodeDatum>();
    nodeById.set(gatewayNode.id, gatewayNode);
    robotNodes.forEach((n) => nodeById.set(n.id, n));

    const linkData: D3LinkDatum[] = robotNodes.map((n) => {
      const isMesh = n.linkMode === 'mesh' && n.nextHop && nodeById.has(n.nextHop);
      const target = isMesh ? nodeById.get(n.nextHop!)! : gatewayNode;
      const quality = getSignalQuality(n.rssi, n.snr, n.online);
      const color = !n.online ? '#f87171' : isMesh ? '#22d3ee' : quality.color;
      const width = n.online && typeof n.rssi === 'number' ? rssiWidthScale(n.rssi) : 1.1;

      return {
        id: `${n.id}->${target.id}`,
        sourceId: n.id,
        targetId: target.id,
        sourceX: n.x,
        sourceY: n.y,
        targetX: target.x,
        targetY: target.y,
        online: n.online,
        linkMode: n.linkMode,
        rssi: n.rssi,
        snr: n.snr,
        color,
        width,
      };
    });

    const selected = selectedId ? nodeById.get(selectedId) ?? null : null;
    return { nodes: [gatewayNode, ...robotNodes], links: linkData, selectedNode: selected };
  }, [snapshot, layoutMode, gwFailed, xScale, yScale, rssiWidthScale, selectedId]);

  // Initialize SVG layers & D3 zoom behavior once
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const defs = svg.append('defs');
    const pattern = defs
      .append('pattern')
      .attr('id', 'd3-topo-grid')
      .attr('width', 36)
      .attr('height', 24)
      .attr('patternUnits', 'userSpaceOnUse');
    pattern
      .append('path')
      .attr('d', 'M 36 0 L 0 0 0 24')
      .attr('fill', 'none')
      .attr('stroke', 'rgba(255,255,255,0.055)')
      .attr('stroke-width', 0.75);

    svg.append('rect').attr('width', SVG_W).attr('height', SVG_H).attr('fill', 'url(#d3-topo-grid)');

    const viewport = svg.append('g').attr('class', 'd3-viewport');
    viewport.append('g').attr('class', 'd3-coverage-layer');
    viewport.append('g').attr('class', 'd3-links-layer');
    viewport.append('g').attr('class', 'd3-link-labels-layer');
    viewport.append('g').attr('class', 'd3-nodes-layer');

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.7, 3.2])
      .on('zoom', (event) => {
        viewport.attr('transform', event.transform.toString());
      });

    svg.call(zoom);
    zoomRef.current = zoom;
  }, []);

  // Bind and smoothly transition D3 nodes, links, coverage ring, and RSSI/SNR labels
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    const viewport = svg.select<SVGGElement>('g.d3-viewport');
    if (viewport.empty()) return;

    const gwX = SVG_W / 2;
    const gwY = SVG_H / 2;
    const coverageRx = clamp((rangeM / 2000) * (SVG_W / 2 - 8), 26, SVG_W / 2 - 6);
    const coverageRy = clamp((rangeM / 2000) * (SVG_H / 2 - 8), 22, SVG_H / 2 - 6);

    // 1. Coverage Boundary Ring
    const coverageLayer = viewport.select<SVGGElement>('g.d3-coverage-layer');
    coverageLayer
      .selectAll<SVGEllipseElement, number>('ellipse.gw-range')
      .data([rangeM])
      .join('ellipse')
      .attr('class', 'gw-range')
      .attr('cx', gwX)
      .attr('cy', gwY)
      .attr('rx', coverageRx)
      .attr('ry', coverageRy)
      .attr('fill', gwFailed ? 'rgba(239,68,68,0.05)' : 'rgba(52,211,153,0.05)')
      .attr('stroke', gwFailed ? 'rgba(248,113,113,0.48)' : 'rgba(52,211,153,0.38)')
      .attr('stroke-width', 1.25)
      .attr('stroke-dasharray', '4 4');

    // 2. Signal Strength Lines connecting robots to gateway (or mesh relay)
    const linksLayer = viewport.select<SVGGElement>('g.d3-links-layer');
    linksLayer
      .selectAll<SVGLineElement, D3LinkDatum>('line.topo-link')
      .data<D3LinkDatum>(links, (d) => d.id)
      .join(
        (enter) =>
          enter
            .append('line')
            .attr('class', 'topo-link')
            .attr('x1', (d) => d.targetX)
            .attr('y1', (d) => d.targetY)
            .attr('x2', (d) => d.sourceX)
            .attr('y2', (d) => d.sourceY),
        (update) => update,
        (exit) => exit.remove()
      )
      .attr('stroke', (d) => d.color)
      .attr('stroke-width', (d) => (selectedId === d.sourceId ? d.width + 1.2 : d.width))
      .attr('stroke-opacity', (d) => (d.online ? 0.85 : 0.3))
      .attr('stroke-dasharray', (d) =>
        !d.online ? '3 4' : d.linkMode === 'direct' && (d.rssi ?? -70) < -75 ? '5 3' : null
      )
      .transition()
      .duration(180)
      .ease(d3.easeLinear)
      .attr('x1', (d) => d.targetX)
      .attr('y1', (d) => d.targetY)
      .attr('x2', (d) => d.sourceX)
      .attr('y2', (d) => d.sourceY);

    // 3. Real-Time RSSI / SNR Badges at Link Midpoints
    const linkLabelsLayer = viewport.select<SVGGElement>('g.d3-link-labels-layer');
    const activeLinks = links.filter((l) => l.online && typeof l.rssi === 'number');
    const labelSel = linkLabelsLayer
      .selectAll<SVGGElement, D3LinkDatum>('g.link-badge')
      .data<D3LinkDatum>(activeLinks, (d) => d.id)
      .join(
        (enter) => {
          const g = enter.append('g').attr('class', 'link-badge').style('pointer-events', 'none');
          g.append('rect')
            .attr('x', -24)
            .attr('y', -7.5)
            .attr('width', 48)
            .attr('height', 15)
            .attr('rx', 3)
            .attr('fill', 'rgba(9,17,14,0.9)');
          g.append('text')
            .attr('x', 0)
            .attr('y', 2.8)
            .attr('text-anchor', 'middle')
            .attr('font-size', '7px')
            .attr('font-family', 'monospace')
            .attr('font-weight', '600');
          return g;
        },
        (update) => update,
        (exit) => exit.remove()
      );

    labelSel
      .transition()
      .duration(180)
      .ease(d3.easeLinear)
      .attr('transform', (d) => `translate(${(d.sourceX + d.targetX) / 2}, ${(d.sourceY + d.targetY) / 2})`);

    labelSel.select('rect').attr('stroke', (d) => d.color).attr('stroke-width', 0.8).attr('stroke-opacity', 0.65);
    labelSel
      .select('text')
      .attr('fill', (d) => d.color)
      .text((d) => `${d.rssi}dBm`);

    // 4. Gateway Anchor & 12 Robot Nodes
    const nodesLayer = viewport.select<SVGGElement>('g.d3-nodes-layer');
    const nodeSel = nodesLayer
      .selectAll<SVGGElement, D3NodeDatum>('g.topo-node')
      .data<D3NodeDatum>(nodes, (d) => d.id)
      .join(
        (enter) => {
          const g = enter
            .append('g')
            .attr('class', 'topo-node')
            .style('cursor', (d) => (d.isGateway ? 'default' : 'pointer'))
            .attr('transform', (d) => `translate(${d.x}, ${d.y})`)
            .on('click', (_event, d) => {
              if (!d.isGateway) {
                setSelectedId((prev) => (prev === d.id ? null : d.id));
              }
            });

          g.append('circle').attr('class', 'selection-ring').attr('fill', 'none').attr('stroke-dasharray', '2 2');
          g.append('circle').attr('class', 'node-core');
          g.append('text')
            .attr('class', 'node-title')
            .attr('text-anchor', 'middle')
            .attr('y', 2.8)
            .attr('fill', '#ffffff')
            .attr('font-family', 'monospace')
            .attr('font-weight', '700');
          g.append('text')
            .attr('class', 'node-sub')
            .attr('text-anchor', 'middle')
            .attr('font-family', 'monospace');
          return g;
        },
        (update) => update,
        (exit) => exit.remove()
      );

    nodeSel
      .transition()
      .duration(180)
      .ease(d3.easeLinear)
      .attr('transform', (d) => `translate(${d.x}, ${d.y})`);

    nodeSel
      .select<SVGCircleElement>('circle.selection-ring')
      .attr('r', (d) => (d.isGateway ? 17 : 14.5))
      .attr('stroke', '#ffffff')
      .attr('stroke-width', (d) => (selectedId === d.id ? 1.4 : 0));

    nodeSel
      .select<SVGCircleElement>('circle.node-core')
      .attr('r', (d) => (d.isGateway ? 13.5 : 10.5))
      .attr('fill', (d) => {
        if (d.isGateway) return d.online ? '#064e3b' : '#450a0a';
        if (!d.online) return '#450a0a';
        if (d.isSupervisory) return '#78350f';
        if (d.linkMode === 'mesh') return '#083344';
        return '#064e3b';
      })
      .attr('stroke', (d) => {
        if (d.isGateway) return d.online ? '#34d399' : '#f87171';
        if (!d.online) return '#f87171';
        if (d.isSupervisory) return '#fbbf24';
        if (d.linkMode === 'mesh') return '#22d3ee';
        return getSignalQuality(d.rssi, d.snr, d.online).color;
      })
      .attr('stroke-width', (d) => (d.isGateway ? 2.2 : 1.8));

    nodeSel
      .select<SVGTextElement>('text.node-title')
      .attr('font-size', (d) => (d.isGateway ? '7.8px' : '7.4px'))
      .text((d) => (d.isGateway ? 'GW' : d.label));

    nodeSel
      .select<SVGTextElement>('text.node-sub')
      .attr('y', (d) => (d.isGateway ? 22 : 18.5))
      .attr('font-size', '6.8px')
      .attr('fill', (d) => {
        if (d.isGateway) return d.online ? '#6ee7b7' : '#fca5a5';
        return d.online ? '#cbd5e1' : '#fca5a5';
      })
      .text((d) => {
        if (d.isGateway) return d.online ? 'PI-GW' : 'DOWN';
        if (!d.online) return 'OFF';
        return typeof d.snr === 'number' ? `SNR ${d.snr}dB` : 'OK';
      });
  }, [nodes, links, rangeM, gwFailed, selectedId]);

  const handleResetZoom = () => {
    const svgEl = svgRef.current;
    if (!svgEl || !zoomRef.current) return;
    d3.select(svgEl).transition().duration(250).call(zoomRef.current.transform, d3.zoomIdentity);
  };

  const selectedQuality = selectedNode
    ? getSignalQuality(selectedNode.rssi, selectedNode.snr, selectedNode.online)
    : null;

  return (
    <div className="space-y-2.5">
      <div className="rounded-lg border border-white/10 bg-black/35 p-2">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5 px-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
            <RadioTower className="h-3.5 w-3.5 text-emerald-300" />
            <span>D3 Network Topology</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="flex items-center rounded bg-white/10 p-0.5 text-[9px]">
              <button
                type="button"
                onClick={() => setLayoutMode('spatial')}
                className={`rounded px-1.5 py-0.5 font-semibold cursor-pointer ${
                  layoutMode === 'spatial' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Field XY
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('force')}
                className={`rounded px-1.5 py-0.5 font-semibold cursor-pointer ${
                  layoutMode === 'force' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                D3 Force
              </button>
            </div>
            <button
              type="button"
              onClick={handleResetZoom}
              title="Reset D3 zoom/pan"
              aria-label="Reset D3 zoom"
              className="rounded bg-white/10 p-1 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* D3 SVG Canvas */}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-auto rounded-md bg-[#09110e] border border-white/10 cursor-grab active:cursor-grabbing"
          role="img"
          aria-label="D3 network topology showing 12 robots connected to the central gateway with real-time RSSI and SNR signal lines"
        />

        {/* Legend */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[9px] text-slate-300">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" /> Strong Direct
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-400" /> Degraded
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-cyan-400" /> Mesh Hop
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-rose-400" /> Offline
          </span>
        </div>
      </div>

      {/* Selected Robot Link Inspector */}
      {selectedNode && !selectedNode.isGateway && selectedQuality && (
        <div className="rounded-lg border border-emerald-400/30 bg-emerald-950/30 p-2.5 text-[10px] space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">
              {selectedNode.id} {selectedNode.isSupervisory ? '· Supervisory' : ''}
            </span>
            <span className="font-mono font-semibold" style={{ color: selectedQuality.color }}>
              {selectedNode.online ? selectedQuality.label : 'OFFLINE'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-slate-300 font-mono tabular-nums">
            <span>RSSI: {selectedNode.rssi !== undefined ? `${selectedNode.rssi} dBm` : '—'}</span>
            <span>SNR: {selectedNode.snr !== undefined ? `${selectedNode.snr} dB` : '—'}</span>
            <span>
              Route:{' '}
              {selectedNode.linkMode === 'mesh'
                ? `Via ${selectedNode.nextHop}`
                : selectedNode.online
                ? 'Direct GW'
                : 'None'}
            </span>
          </div>
        </div>
      )}

      {/* Per-Robot RSSI / SNR Link Matrix */}
      {!compact && (
        <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2 space-y-1">
          <div className="flex items-center justify-between px-1 pb-1 border-b border-white/10 text-[9.5px] font-semibold text-slate-300">
            <span className="flex items-center gap-1">
              <Signal className="h-3 w-3 text-emerald-300" /> Link Matrix (12 Robots ↔ GW)
            </span>
            <span>RSSI · SNR · Status</span>
          </div>
          <div className="divide-y divide-white/5 max-h-48 overflow-y-auto">
            {snapshot.nodes.map((node) => {
              const rssi = typeof node.payload.rssi_dbm === 'number' ? node.payload.rssi_dbm : undefined;
              const snr = typeof node.payload.snr_db === 'number' ? node.payload.snr_db : undefined;
              const quality = getSignalQuality(rssi, snr, node.online);
              const isMesh = node.link_mode === 'mesh';
              return (
                <button
                  key={node.device_id}
                  type="button"
                  onClick={() =>
                    setSelectedId((prev) => (prev === node.device_id ? null : node.device_id))
                  }
                  className={`w-full flex items-center justify-between gap-2 px-1.5 py-1.5 text-left text-[10px] hover:bg-white/5 transition-colors cursor-pointer ${
                    selectedId === node.device_id ? 'bg-white/10 rounded' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {node.online ? (
                      <Activity
                        className="h-3 w-3 shrink-0"
                        style={{ color: isMesh ? '#22d3ee' : quality.color }}
                      />
                    ) : (
                      <WifiOff className="h-3 w-3 shrink-0 text-rose-400" />
                    )}
                    <span className="font-mono font-semibold text-white truncate">
                      {node.device_id}
                    </span>
                    <span
                      className={`rounded px-1 py-0.2 text-[8.5px] font-semibold ${
                        !node.online
                          ? 'bg-rose-500/15 text-rose-300'
                          : isMesh
                          ? 'bg-cyan-500/15 text-cyan-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {!node.online
                        ? 'OFFLINE'
                        : isMesh
                        ? `MESH→${node.next_hop?.replace('rover-', 'R')}`
                        : 'DIRECT'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                    <div className="w-12 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${quality.barPct}%`,
                          backgroundColor: isMesh && node.online ? '#22d3ee' : quality.color,
                        }}
                      />
                    </div>
                    <span className="text-[9.5px] text-slate-200 w-14 text-right">
                      {node.online && rssi !== undefined ? `${rssi}dBm` : '—'}
                    </span>
                    <span className="text-[9.5px] text-cyan-300 w-10 text-right">
                      {node.online && snr !== undefined ? `${snr}dB` : '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
