import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  Crosshair,
  Download,
  Eye,
  Radio,
  ScanLine,
  Target,
  Video,
  VideoOff,
  Zap,
} from 'lucide-react';
import { FleetDigitalTwinSnapshot } from '../game/fleetNetworkSimulator';

type FleetNode = FleetDigitalTwinSnapshot['nodes'][number];

export interface OpticalTargetingStreamPanelProps {
  nodes: FleetNode[];
  selectedBotId: string;
  estopActive: boolean;
  onSelectBot: (deviceId: string) => void;
  onVerifyCalibrationPulse?: (deviceId: string) => void;
}

type StreamMode = 'sim' | 'webrtc';
type WebRtcSourceKind = 'loopback' | 'webcam';

interface SimWeedTarget {
  id: number;
  xNorm: number; // 0.14..0.86 across frame width
  yNorm: number; // -0.15..1.15 scrolling down FOV
  species: string;
  confidence: number;
  radiusPx: number;
  isCrop: boolean;
  cleared: boolean;
  charProgress: number;
  seed: number;
}

interface WebRtcStatsSummary {
  iceState: string;
  bitrateKbps: number;
  fps: number;
  width: number;
  height: number;
  rttMs: number;
  jitterMs: number;
  packetsLost: number;
}

const WEED_SPECIES = [
  'Amaranthus retroflexus',
  'Setaria viridis',
  'Digitaria sanguinalis',
  'Chenopodium album',
  'Conyza canadensis',
];

function createInitialTargets(): SimWeedTarget[] {
  const targets: SimWeedTarget[] = [];
  for (let i = 0; i < 14; i++) {
    const isCrop = i % 3 === 0;
    const lane = isCrop ? (i % 2 === 0 ? 0.24 : 0.76) : 0.34 + ((i * 19) % 34) / 100;
    targets.push({
      id: i + 1,
      xNorm: lane,
      yNorm: (i / 14) * 1.15 - 0.08,
      species: isCrop ? 'Zea / Lactuca Crop' : WEED_SPECIES[i % WEED_SPECIES.length],
      confidence: isCrop ? 0.99 : Number((0.91 + ((i * 7) % 8) / 100).toFixed(2)),
      radiusPx: isCrop ? 26 : 14 + (i % 4) * 3,
      isCrop,
      cleared: false,
      charProgress: 0,
      seed: i * 1.37 + 0.5,
    });
  }
  return targets;
}

export const OpticalTargetingStreamPanel: React.FC<OpticalTargetingStreamPanelProps> = ({
  nodes,
  selectedBotId,
  estopActive,
  onSelectBot,
  onVerifyCalibrationPulse,
}) => {
  const [expanded, setExpanded] = useState<boolean>(true);
  const [streamMode, setStreamMode] = useState<StreamMode>('sim');
  const [webrtcSource, setWebrtcSource] = useState<WebRtcSourceKind>('loopback');
  const [showCvBoxes, setShowCvBoxes] = useState<boolean>(true);
  const [showReticle, setShowReticle] = useState<boolean>(true);
  const [ndviMode, setNdviMode] = useState<boolean>(false);

  const [webrtcStatusNotice, setWebrtcStatusNotice] = useState<string | null>(null);
  const [webrtcConnected, setWebrtcConnected] = useState<boolean>(false);
  const [webrtcStats, setWebrtcStats] = useState<WebRtcStatsSummary>({
    iceState: 'idle',
    bitrateKbps: 0,
    fps: 0,
    width: 640,
    height: 360,
    rttMs: 0,
    jitterMs: 0,
    packetsLost: 0,
  });

  const [lockedTargetInfo, setLockedTargetInfo] = useState<{
    species: string;
    confidence: number;
    dxMm: number;
    dyMm: number;
    panDeg: number;
    tiltDeg: number;
    lastPulseMsAgo: number | null;
  }>({
    species: 'Amaranthus retroflexus',
    confidence: 0.96,
    dxMm: 0.4,
    dyMm: -0.6,
    panDeg: 0.1,
    tiltDeg: -0.2,
    lastPulseMsAgo: null,
  });

  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [snapshotStamp, setSnapshotStamp] = useState<string | null>(null);

  const selectedNode = useMemo<FleetNode | undefined>(
    () => nodes.find((n) => n.device_id === selectedBotId) ?? nodes[0],
    [nodes, selectedBotId]
  );

  // Canvas & WebRTC media refs
  const simCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const webrtcVideoRef = useRef<HTMLVideoElement | null>(null);

  const targetsRef = useRef<SimWeedTarget[]>(createInitialTargets());
  const manualPulseUntilRef = useRef<number>(0);
  const manualAimRef = useRef<{ xNorm: number; yNorm: number } | null>(null);
  const frameCounterRef = useRef<number>(0);
  const scrollOffsetRef = useRef<number>(0);

  // Latest props/toggles inside RAF loop without tearing down canvas/WebRTC
  const liveStateRef = useRef({
    selectedNode,
    estopActive,
    showCvBoxes,
    showReticle,
    ndviMode,
    streamMode,
    webrtcSource,
    expanded,
  });
  liveStateRef.current = {
    selectedNode,
    estopActive,
    showCvBoxes,
    showReticle,
    ndviMode,
    streamMode,
    webrtcSource,
    expanded,
  };

  // WebRTC peer refs
  const pcPairRef = useRef<{
    tx: RTCPeerConnection;
    rx: RTCPeerConnection;
    stream: MediaStream;
    webcamStream?: MediaStream;
  } | null>(null);

  const triggerCalibrationPulse = useCallback(() => {
    if (estopActive || !selectedNode) return;
    manualPulseUntilRef.current = performance.now() + 380;

    // Char the closest active weed to reticle
    const aim = manualAimRef.current ?? { xNorm: 0.5, yNorm: 0.52 };
    let best: SimWeedTarget | null = null;
    let bestDist = Infinity;
    for (const t of targetsRef.current) {
      if (t.isCrop || t.cleared || t.yNorm < 0.08 || t.yNorm > 0.92) continue;
      const d = Math.hypot(t.xNorm - aim.xNorm, t.yNorm - aim.yNorm);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    if (best) {
      best.cleared = true;
      best.charProgress = 1;
    }
    onVerifyCalibrationPulse?.(selectedNode.device_id);
  }, [estopActive, selectedNode, onVerifyCalibrationPulse]);

  const handleViewportClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xNorm = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
    const yNorm = Math.max(0.1, Math.min(0.9, (e.clientY - rect.top) / rect.height));
    manualAimRef.current = { xNorm, yNorm };

    // Lock onto nearest weed if close, and fire verification pulse
    let nearestWeed: SimWeedTarget | null = null;
    let minDist = 0.16;
    for (const t of targetsRef.current) {
      if (t.isCrop || t.cleared) continue;
      const dist = Math.hypot(t.xNorm - xNorm, t.yNorm - yNorm);
      if (dist < minDist) {
        minDist = dist;
        nearestWeed = t;
      }
    }
    if (nearestWeed) {
      manualAimRef.current = { xNorm: nearestWeed.xNorm, yNorm: nearestWeed.yNorm };
      if (!estopActive && selectedNode) {
        nearestWeed.cleared = true;
        nearestWeed.charProgress = 1;
        manualPulseUntilRef.current = performance.now() + 360;
        onVerifyCalibrationPulse?.(selectedNode.device_id);
      }
    }
  };

  // Continuous 30fps Optical Soil/Canopy Render + CV Overlay Loop
  useEffect(() => {
    if (!expanded) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const drawHudOverlays = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      now: number,
      bot: FleetNode | undefined,
      isNdvi: boolean,
      drawBoxes: boolean,
      drawReticle: boolean,
      activePulse: boolean,
      lockedTarget: SimWeedTarget | null
    ) => {
      // Subtle barrel-lens vignette & millimeter edge ticks
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        width * 0.25,
        width * 0.5,
        height * 0.5,
        width * 0.65
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(5,12,9,0.42)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // CV Bounding Boxes
      if (drawBoxes) {
        for (const t of targetsRef.current) {
          if (t.yNorm < 0.04 || t.yNorm > 0.96) continue;
          const cx = t.xNorm * width;
          const cy = t.yNorm * height;
          const boxSize = t.radiusPx * 2.15;
          const bx = cx - boxSize * 0.5;
          const by = cy - boxSize * 0.5;

          if (t.isCrop) {
            ctx.strokeStyle = isNdvi ? 'rgba(56, 189, 248, 0.85)' : 'rgba(16, 185, 129, 0.82)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(bx, by, boxSize, boxSize);
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(6, 78, 59, 0.78)';
            ctx.fillRect(bx, by - 14, 74, 13);
            ctx.fillStyle = '#A7F3D0';
            ctx.font = '600 9px monospace';
            ctx.fillText(`CROP 0.${Math.round(t.confidence * 100)}`, bx + 4, by - 4);
          } else {
            const isLocked = lockedTarget?.id === t.id;
            const color = t.cleared
              ? 'rgba(148, 163, 184, 0.75)'
              : isLocked
              ? '#F59E0B'
              : '#FB7185';
            ctx.strokeStyle = color;
            ctx.lineWidth = isLocked ? 2 : 1.3;
            ctx.strokeRect(bx, by, boxSize, boxSize);

            // Corner ticks
            const tick = 6;
            ctx.beginPath();
            ctx.moveTo(bx, by + tick);
            ctx.lineTo(bx, by);
            ctx.lineTo(bx + tick, by);
            ctx.moveTo(bx + boxSize - tick, by);
            ctx.lineTo(bx + boxSize, by);
            ctx.lineTo(bx + boxSize, by + tick);
            ctx.stroke();

            const shortName = t.species.split(' ')[0].toUpperCase();
            const label = t.cleared
              ? `${shortName} CLEARED`
              : `${shortName} ${t.confidence.toFixed(2)}`;
            ctx.fillStyle = t.cleared ? 'rgba(30, 41, 59, 0.85)' : 'rgba(127, 29, 29, 0.84)';
            ctx.fillRect(bx, Math.max(2, by - 14), Math.max(82, label.length * 5.8 + 8), 13);
            ctx.fillStyle = t.cleared ? '#CBD5E1' : '#FEF3C7';
            ctx.font = '600 9px monospace';
            ctx.fillText(label, bx + 4, Math.max(11, by - 4));
          }
        }
      }

      // Optical Crosshair & Gimbal Laser Targeting Reticle
      const aimX = (lockedTarget ? lockedTarget.xNorm : manualAimRef.current?.xNorm ?? 0.5) * width;
      const aimY = (lockedTarget ? lockedTarget.yNorm : manualAimRef.current?.yNorm ?? 0.52) * height;
      const centerX = width * 0.5;
      const centerY = height * 0.5;

      if (drawReticle) {
        // Fixed optical axis boresight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(centerX - 24, centerY);
        ctx.lineTo(centerX - 8, centerY);
        ctx.moveTo(centerX + 8, centerY);
        ctx.lineTo(centerX + 24, centerY);
        ctx.moveTo(centerX, centerY - 24);
        ctx.lineTo(centerX, centerY - 8);
        ctx.moveTo(centerX, centerY + 8);
        ctx.lineTo(centerX, centerY + 24);
        ctx.stroke();

        // Scale calibration bar (bottom-left: 100 mm)
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(16, height - 18);
        ctx.lineTo(144, height - 18);
        ctx.moveTo(16, height - 23);
        ctx.lineTo(16, height - 13);
        ctx.moveTo(144, height - 23);
        ctx.lineTo(144, height - 13);
        ctx.stroke();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(16, height - 38, 128, 15);
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 9.5px monospace';
        ctx.fillText('100 mm · 0.42 mm/px', 20, height - 27);

        // Gimbal lead line from emitter origin to target
        ctx.strokeStyle = activePulse ? 'rgba(244, 63, 94, 0.9)' : 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = activePulse ? 2.4 : 1.1;
        ctx.setLineDash(activePulse ? [] : [5, 4]);
        ctx.beginPath();
        ctx.moveTo(centerX, height - 8);
        ctx.lineTo(aimX, aimY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Active gimbal lock ring
        ctx.strokeStyle = activePulse ? '#EF4444' : '#FACC15';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(aimX, aimY, activePulse ? 14 : 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(aimX - 24, aimY);
        ctx.lineTo(aimX - 11, aimY);
        ctx.moveTo(aimX + 11, aimY);
        ctx.lineTo(aimX + 24, aimY);
        ctx.moveTo(aimX, aimY - 24);
        ctx.lineTo(aimX, aimY - 11);
        ctx.moveTo(aimX, aimY + 11);
        ctx.lineTo(aimX, aimY + 24);
        ctx.stroke();
      }

      // Tool Discharge Visual (Laser Diode / Flame / Grinder)
      if (activePulse && bot) {
        const tool = bot.tool;
        if (tool === 'laser') {
          const glow = ctx.createRadialGradient(aimX, aimY, 1, aimX, aimY, 26);
          glow.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
          glow.addColorStop(0.28, 'rgba(244, 63, 94, 0.92)');
          glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(aimX, aimY, 26, 0, Math.PI * 2);
          ctx.fill();
        } else if (tool === 'flame') {
          const glow = ctx.createRadialGradient(aimX, aimY, 2, aimX, aimY, 32);
          glow.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
          glow.addColorStop(0.45, 'rgba(249, 115, 22, 0.8)');
          glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(aimX, aimY, 32, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
          ctx.lineWidth = 2.5;
          const spin = (now * 0.025) % (Math.PI * 2);
          ctx.beginPath();
          ctx.arc(aimX, aimY, 17, spin, spin + Math.PI * 1.2);
          ctx.stroke();
        }
      }

      // Top OSD Telemetry Strip inside Frame
      ctx.fillStyle = 'rgba(11, 20, 16, 0.78)';
      ctx.fillRect(10, 10, width - 20, 22);
      ctx.fillStyle = '#D1FAE5';
      ctx.font = '600 10px monospace';
      const unitId = bot?.device_id ?? 'offline';
      const spd = bot ? bot.payload.speed_mps.toFixed(2) : '0.00';
      const toolLabel = bot ? bot.tool.toUpperCase() : 'OPTICAL';
      const osd = `CAM://BELLY-01  UNIT:${unitId}  TOOL:${toolLabel}  SPD:${spd}m/s  ${
        isNdvi ? 'SPEC:NDVI-ExG' : 'SPEC:RGB-60FPS'
      }`;
      ctx.fillText(osd, 18, 24);

      if (bot && !bot.online) {
        ctx.fillStyle = 'rgba(127, 29, 29, 0.85)';
        ctx.fillRect(width - 140, 12, 122, 18);
        ctx.fillStyle = '#FECACA';
        ctx.fillText('LINK DEGRADED', width - 132, 24);
      } else if (liveStateRef.current.estopActive) {
        ctx.fillStyle = 'rgba(185, 28, 28, 0.9)';
        ctx.fillRect(width - 122, 12, 104, 18);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('E-STOP SAFE', width - 112, 24);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.08, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      frameCounterRef.current += 1;

      const {
        selectedNode: bot,
        estopActive: stopped,
        showCvBoxes: drawBoxes,
        showReticle: drawReticle,
        ndviMode: isNdvi,
        streamMode: mode,
        webrtcSource: rtcSrc,
      } = liveStateRef.current;

      const speedMps = stopped || !bot ? 0 : Math.max(0, bot.payload.speed_mps);
      const scrollNormPerSec = speedMps * 0.24;
      scrollOffsetRef.current = (scrollOffsetRef.current + scrollNormPerSec * dt) % 1;

      // Update weed & crop row scroll positions
      let weedIndexCounter = frameCounterRef.current;
      for (const t of targetsRef.current) {
        t.yNorm += scrollNormPerSec * dt;
        if (t.yNorm > 1.12) {
          t.yNorm = -0.12;
          t.cleared = false;
          t.charProgress = 0;
          if (!t.isCrop) {
            weedIndexCounter += 3;
            t.xNorm = 0.33 + ((weedIndexCounter * 17) % 34) / 100;
            t.species = WEED_SPECIES[weedIndexCounter % WEED_SPECIES.length];
            t.confidence = Number((0.89 + ((weedIndexCounter * 11) % 10) / 100).toFixed(2));
          }
        }
        if (t.cleared && t.charProgress < 1) {
          t.charProgress = Math.min(1, t.charProgress + dt * 3);
        }
      }

      // Determine locked target (closest active weed near reticle or manual aim)
      const aim = manualAimRef.current ?? { xNorm: 0.5, yNorm: 0.52 };
      let lockedTarget: SimWeedTarget | null = null;
      let minDist = Infinity;
      for (const t of targetsRef.current) {
        if (t.isCrop || t.cleared || t.yNorm < 0.14 || t.yNorm > 0.86) continue;
        const d = Math.hypot(t.xNorm - aim.xNorm, t.yNorm - aim.yNorm);
        if (d < minDist) {
          minDist = d;
          lockedTarget = t;
        }
      }

      const activePulse =
        !stopped &&
        Boolean(
          (bot?.firing && lockedTarget && minDist < 0.25) || now < manualPulseUntilRef.current
        );

      if (bot?.firing && lockedTarget && Math.abs(lockedTarget.yNorm - 0.5) < 0.08 && !stopped) {
        lockedTarget.cleared = true;
      }

      // Draw ground + plants onto primary simulation canvas
      const simCanvas = simCanvasRef.current;
      if (simCanvas) {
        const ctx = simCanvas.getContext('2d');
        if (ctx) {
          const w = simCanvas.width;
          const h = simCanvas.height;

          // Soil base (RGB loam vs NDVI false-color slate/indigo)
          ctx.fillStyle = isNdvi ? '#161C2E' : '#3C2D22';
          ctx.fillRect(0, 0, w, h);

          // Scrolling soil texture furrows
          const stripH = 24;
          const offsetPx = scrollOffsetRef.current * h;
          for (let y = -stripH; y < h + stripH; y += stripH) {
            const yy = ((y + offsetPx) % (h + stripH)) - stripH;
            ctx.fillStyle = isNdvi ? 'rgba(38, 52, 82, 0.35)' : 'rgba(79, 60, 44, 0.32)';
            ctx.fillRect(0, yy, w, 10);
          }

          // Crop bed ridges left & right
          ctx.fillStyle = isNdvi ? 'rgba(30, 41, 59, 0.7)' : 'rgba(54, 41, 31, 0.78)';
          ctx.fillRect(w * 0.14, 0, w * 0.2, h);
          ctx.fillRect(w * 0.66, 0, w * 0.2, h);

          // Draw plants (crops & weeds)
          for (const t of targetsRef.current) {
            if (t.yNorm < -0.1 || t.yNorm > 1.1) continue;
            const cx = t.xNorm * w;
            const cy = t.yNorm * h;
            const sway = Math.sin(now * 0.002 + t.seed) * 1.4;

            if (t.isCrop) {
              // Multi-leaf crop canopy rosette
              const leafColor = isNdvi ? '#06B6D4' : '#2E7D32';
              const leafHighlight = isNdvi ? '#67E8F9' : '#66BB6A';
              for (let k = 0; k < 5; k++) {
                const ang = (k / 5) * Math.PI * 2 + t.seed * 0.2;
                const lx = cx + Math.cos(ang) * (t.radiusPx * 0.55) + sway;
                const ly = cy + Math.sin(ang) * (t.radiusPx * 0.55);
                ctx.fillStyle = k % 2 === 0 ? leafColor : leafHighlight;
                ctx.beginPath();
                ctx.ellipse(lx, ly, t.radiusPx * 0.48, t.radiusPx * 0.26, ang, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.fillStyle = isNdvi ? '#CFFAFE' : '#A5D6A7';
              ctx.beginPath();
              ctx.arc(cx + sway * 0.5, cy, 4.5, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // Target weed rosette or charred residue
              if (t.cleared) {
                ctx.fillStyle = 'rgba(28, 25, 23, 0.82)';
                ctx.beginPath();
                ctx.arc(cx, cy, t.radiusPx * 0.62, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = 'rgba(234, 88, 12, 0.55)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.arc(cx, cy, t.radiusPx * 0.42, 0, Math.PI * 2);
                ctx.stroke();
              } else {
                const weedBase = isNdvi ? '#EC4899' : '#558B2F';
                const weedTip = isNdvi ? '#FDE047' : '#8BC34A';
                for (let k = 0; k < 4; k++) {
                  const ang = (k / 4) * Math.PI * 2 + t.seed;
                  const lx = cx + Math.cos(ang) * (t.radiusPx * 0.5) + sway;
                  const ly = cy + Math.sin(ang) * (t.radiusPx * 0.5);
                  ctx.fillStyle = k % 2 === 0 ? weedBase : weedTip;
                  ctx.beginPath();
                  ctx.ellipse(
                    lx,
                    ly,
                    t.radiusPx * 0.44,
                    t.radiusPx * 0.2,
                    ang,
                    0,
                    Math.PI * 2
                  );
                  ctx.fill();
                }
                ctx.fillStyle = isNdvi ? '#FEF08A' : '#DCEDC8';
                ctx.beginPath();
                ctx.arc(cx + sway * 0.5, cy, 3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }

          // When in WebRTC loopback mode, keep the base sim canvas clean (HUD goes on overlayCanvas)
          // so the WebRTC video track encodes real agricultural frames while the overlay stays razor sharp.
          if (mode === 'sim') {
            drawHudOverlays(
              ctx,
              w,
              h,
              now,
              bot,
              isNdvi,
              drawBoxes,
              drawReticle,
              activePulse,
              lockedTarget
            );
          }
        }
      }

      // Draw razor-sharp overlay HUD on top of WebRTC <video>
      const ovCanvas = overlayCanvasRef.current;
      if (ovCanvas && mode === 'webrtc') {
        const octx = ovCanvas.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, ovCanvas.width, ovCanvas.height);
          drawHudOverlays(
            octx,
            ovCanvas.width,
            ovCanvas.height,
            now,
            bot,
            isNdvi,
            rtcSrc === 'loopback' ? drawBoxes : false,
            drawReticle,
            activePulse,
            rtcSrc === 'loopback' ? lockedTarget : null
          );
        }
      }

      // Update React HUD metrics at ~6Hz to keep UI snappy without excessive renders
      if (now - lastUiSync > 160) {
        lastUiSync = now;
        const aimNormX = lockedTarget ? lockedTarget.xNorm : 0.5;
        const aimNormY = lockedTarget ? lockedTarget.yNorm : 0.5;
        const dxMm = Number(((aimNormX - 0.5) * 480).toFixed(1));
        const dyMm = Number(((aimNormY - 0.5) * 270).toFixed(1));
        setLockedTargetInfo({
          species: lockedTarget ? lockedTarget.species : 'Scanning Inter-Row Furrow',
          confidence: lockedTarget ? lockedTarget.confidence : 0,
          dxMm,
          dyMm,
          panDeg: Number((dxMm * 0.085).toFixed(1)),
          tiltDeg: Number((dyMm * 0.085).toFixed(1)),
          lastPulseMsAgo: activePulse ? 0 : null,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [expanded]);

  // Manage real WebRTC RTCPeerConnection loopback / webcam stream lifecycle
  useEffect(() => {
    const teardownPeers = () => {
      const existing = pcPairRef.current;
      if (existing) {
        try {
          existing.tx.close();
          existing.rx.close();
        } catch {
          // ignore close errors
        }
        existing.stream.getTracks().forEach((t) => t.stop());
        existing.webcamStream?.getTracks().forEach((t) => t.stop());
        pcPairRef.current = null;
      }
      if (webrtcVideoRef.current) {
        webrtcVideoRef.current.srcObject = null;
      }
      setWebrtcConnected(false);
    };

    if (!expanded || streamMode !== 'webrtc') {
      teardownPeers();
      setWebrtcStats((prev) => ({ ...prev, iceState: 'idle', bitrateKbps: 0, fps: 0 }));
      return;
    }

    let cancelled = false;
    let statsTimer: number | undefined;
    let lastBytes = 0;
    let lastBytesTime = performance.now();

    const startWebRtcSession = async () => {
      setWebrtcStatusNotice(null);

      if (typeof RTCPeerConnection === 'undefined') {
        setWebrtcStatusNotice('WebRTC RTCPeerConnection is unavailable in this browser runtime.');
        return;
      }

      let sourceStream: MediaStream | null = null;
      let webcamStream: MediaStream | undefined;

      if (webrtcSource === 'webcam') {
        try {
          if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            webcamStream = await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: false,
            });
            sourceStream = webcamStream;
          } else {
            throw new Error('MediaDevices API unavailable');
          }
        } catch {
          if (cancelled) return;
          setWebrtcStatusNotice(
            'Hardware camera unavailable or permission denied — streaming calibrated optical WebRTC loopback.'
          );
          setWebrtcSource('loopback');
          return;
        }
      }

      if (!sourceStream) {
        const canvas = simCanvasRef.current as
          | (HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream })
          | null;
        if (!canvas || typeof canvas.captureStream !== 'function') {
          setWebrtcStatusNotice('Canvas MediaStream capture is unsupported in this browser.');
          return;
        }
        sourceStream = canvas.captureStream(30);
      }

      if (cancelled) {
        sourceStream.getTracks().forEach((t) => t.stop());
        return;
      }

      const tx = new RTCPeerConnection();
      const rx = new RTCPeerConnection();
      pcPairRef.current = { tx, rx, stream: sourceStream, webcamStream };

      tx.onicecandidate = (ev) => {
        if (ev.candidate) {
          rx.addIceCandidate(ev.candidate).catch(() => {});
        }
      };
      rx.onicecandidate = (ev) => {
        if (ev.candidate) {
          tx.addIceCandidate(ev.candidate).catch(() => {});
        }
      };

      rx.ontrack = (ev) => {
        if (cancelled) return;
        const [remoteStream] = ev.streams;
        if (webrtcVideoRef.current && remoteStream) {
          webrtcVideoRef.current.srcObject = remoteStream;
          webrtcVideoRef.current.play().catch(() => {});
        }
        setWebrtcConnected(true);
      };

      rx.oniceconnectionstatechange = () => {
        if (cancelled) return;
        const state = rx.iceConnectionState;
        setWebrtcStats((prev) => ({ ...prev, iceState: state }));
        if (state === 'connected' || state === 'completed') {
          setWebrtcConnected(true);
        }
      };

      for (const track of sourceStream.getTracks()) {
        tx.addTrack(track, sourceStream);
      }

      try {
        const offer = await tx.createOffer();
        await tx.setLocalDescription(offer);
        await rx.setRemoteDescription(offer);
        const answer = await rx.createAnswer();
        await rx.setLocalDescription(answer);
        await tx.setRemoteDescription(answer);
      } catch (err) {
        if (!cancelled) {
          setWebrtcStatusNotice(
            `WebRTC negotiation error: ${err instanceof Error ? err.message : 'Handshake failed'}`
          );
        }
        return;
      }

      statsTimer = window.setInterval(async () => {
        if (cancelled) return;
        try {
          const stats = await rx.getStats();
          let bytesReceived = 0;
          let fps = 0;
          let width = 640;
          let height = 360;
          let jitterMs = 0;
          let packetsLost = 0;
          let rttMs = 0;

          stats.forEach((report) => {
            if (report.type === 'inbound-rtp' && report.kind === 'video') {
              bytesReceived = Number(report.bytesReceived ?? 0);
              fps = Math.round(Number(report.framesPerSecond ?? 0));
              width = Number(report.frameWidth ?? width);
              height = Number(report.frameHeight ?? height);
              jitterMs = Number(((report.jitter ?? 0) * 1000).toFixed(1));
              packetsLost = Number(report.packetsLost ?? 0);
            }
            if (report.type === 'candidate-pair' && report.state === 'succeeded') {
              rttMs = Number(((report.currentRoundTripTime ?? 0) * 1000).toFixed(1));
            }
          });

          const now = performance.now();
          const dtSec = Math.max(0.25, (now - lastBytesTime) / 1000);
          const deltaBytes = Math.max(0, bytesReceived - lastBytes);
          const bitrateKbps = Math.round((deltaBytes * 8) / 1000 / dtSec);
          lastBytes = bytesReceived;
          lastBytesTime = now;

          setWebrtcStats({
            iceState: rx.iceConnectionState || 'connected',
            bitrateKbps,
            fps,
            width,
            height,
            rttMs,
            jitterMs,
            packetsLost,
          });
        } catch {
          // ignore stats read error during close
        }
      }, 900);
    };

    startWebRtcSession();

    return () => {
      cancelled = true;
      if (statsTimer !== undefined) {
        window.clearInterval(statsTimer);
      }
      teardownPeers();
    };
  }, [expanded, streamMode, webrtcSource]);

  const handleCaptureSnapshot = () => {
    const composite = document.createElement('canvas');
    composite.width = 640;
    composite.height = 360;
    const ctx = composite.getContext('2d');
    if (!ctx) return;

    if (streamMode === 'webrtc' && webrtcVideoRef.current && webrtcVideoRef.current.readyState >= 2) {
      ctx.drawImage(webrtcVideoRef.current, 0, 0, 640, 360);
      if (overlayCanvasRef.current) {
        ctx.drawImage(overlayCanvasRef.current, 0, 0, 640, 360);
      }
    } else if (simCanvasRef.current) {
      ctx.drawImage(simCanvasRef.current, 0, 0, 640, 360);
    }

    const url = composite.toDataURL('image/png');
    setSnapshotUrl(url);
    setSnapshotStamp(
      `${selectedNode?.device_id ?? 'unit'} · ${new Date().toLocaleTimeString([], {
        hour12: false,
      })}`
    );
  };

  return (
    <div className="border-t border-[#174D36]/12 pt-4 space-y-3">
      {/* Sub-panel Header & Accordion Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Camera className="w-4 h-4 text-[#174D36] shrink-0" />
          <h3 className="text-sm font-semibold text-[#17211D]">
            Optical Weed Targeting &amp; WebRTC Stream Verification
          </h3>
          <span
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold tabular-nums border ${
              streamMode === 'webrtc'
                ? webrtcConnected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-[#FBF9F4] border-[#174D36]/15 text-[#174D36]'
            }`}
          >
            {streamMode === 'webrtc'
              ? webrtcConnected
                ? `WEBRTC · ${webrtcStats.iceState.toUpperCase()}`
                : 'WEBRTC · NEGOTIATING'
              : 'SIMULATED OPTICAL · 30 FPS'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Stream Mode Switcher */}
          <div
            role="group"
            aria-label="Optical stream source mode"
            className="inline-flex items-center rounded-md border border-[#174D36]/15 bg-[#F5F2E8] p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => setStreamMode('sim')}
              className={`px-2.5 py-1 rounded font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                streamMode === 'sim'
                  ? 'bg-[#174D36] text-white'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              <ScanLine className="w-3 h-3" />
              <span>Simulated Optical</span>
            </button>
            <button
              type="button"
              onClick={() => setStreamMode('webrtc')}
              className={`px-2.5 py-1 rounded font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                streamMode === 'webrtc'
                  ? 'bg-[#174D36] text-white'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              <Radio className="w-3 h-3" />
              <span>WebRTC Stream</span>
            </button>
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-md border border-[#174D36]/15 bg-white text-[11px] font-medium text-[#526457] hover:text-[#17211D] flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>{expanded ? 'Hide Feed' : 'Show Feed'}</span>
            <ChevronDown
              data-open={expanded ? 'true' : 'false'}
              className="cc-accordion-chevron w-3.5 h-3.5"
            />
          </button>
        </div>
      </div>

      {/* Collapsible Body */}
      {expanded && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
          {/* Left 8 Cols: Optical Viewport & Controls */}
          <div className="xl:col-span-8 space-y-2.5">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <label htmlFor="optical-unit-select" className="text-[#526457] font-medium">
                  Unit POV:
                </label>
                <select
                  id="optical-unit-select"
                  value={selectedNode?.device_id ?? ''}
                  onChange={(e) => onSelectBot(e.target.value)}
                  className="px-2 py-1 rounded border border-[#174D36]/20 bg-white font-mono text-[11px] font-semibold text-[#17211D] cursor-pointer"
                >
                  {nodes.map((n) => (
                    <option key={n.device_id} value={n.device_id}>
                      {n.device_id} ({n.role} · {n.tool})
                    </option>
                  ))}
                </select>

                {streamMode === 'webrtc' && (
                  <button
                    type="button"
                    onClick={() =>
                      setWebrtcSource((prev) => (prev === 'webcam' ? 'loopback' : 'webcam'))
                    }
                    className={`px-2 py-1 rounded border font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      webrtcSource === 'webcam'
                        ? 'bg-sky-700 border-sky-700 text-white'
                        : 'bg-[#FBF9F4] border-[#174D36]/15 text-[#17211D] hover:bg-[#F3EFE2]'
                    }`}
                    title="Attempt physical USB/webcam input via getUserMedia, or use WebRTC canvas loopback"
                  >
                    {webrtcSource === 'webcam' ? (
                      <>
                        <Video className="w-3 h-3" />
                        <span>Input: Physical Cam</span>
                      </>
                    ) : (
                      <>
                        <VideoOff className="w-3 h-3 text-[#526457]" />
                        <span>Use USB / Webcam</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={showCvBoxes}
                  onClick={() => setShowCvBoxes((v) => !v)}
                  className={`px-2 py-1 rounded border font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    showCvBoxes
                      ? 'bg-[#174D36] border-[#174D36] text-white'
                      : 'bg-[#FBF9F4] border-[#174D36]/15 text-[#526457]'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>CV Boxes</span>
                </button>
                <button
                  type="button"
                  aria-pressed={showReticle}
                  onClick={() => setShowReticle((v) => !v)}
                  className={`px-2 py-1 rounded border font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    showReticle
                      ? 'bg-[#174D36] border-[#174D36] text-white'
                      : 'bg-[#FBF9F4] border-[#174D36]/15 text-[#526457]'
                  }`}
                >
                  <Crosshair className="w-3 h-3" />
                  <span>Reticle</span>
                </button>
                <button
                  type="button"
                  aria-pressed={ndviMode}
                  onClick={() => setNdviMode((v) => !v)}
                  className={`px-2 py-1 rounded border font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    ndviMode
                      ? 'bg-fuchsia-700 border-fuchsia-700 text-white'
                      : 'bg-[#FBF9F4] border-[#174D36]/15 text-[#526457]'
                  }`}
                >
                  <Target className="w-3 h-3" />
                  <span>NDVI ExG</span>
                </button>
                <button
                  type="button"
                  disabled={estopActive}
                  onClick={triggerCalibrationPulse}
                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 disabled:opacity-45 text-white font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Trigger optical calibration fire test on nearest weed in reticle"
                >
                  <Zap className="w-3 h-3" />
                  <span>Calibration Pulse</span>
                </button>
                <button
                  type="button"
                  onClick={handleCaptureSnapshot}
                  className="px-2 py-1 rounded border border-[#174D36]/20 bg-white hover:bg-[#FBF9F4] text-[#17211D] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Capture optical frame with CV reticle overlay"
                >
                  <Camera className="w-3 h-3" />
                  <span>Snapshot</span>
                </button>
              </div>
            </div>

            {webrtcStatusNotice && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
                {webrtcStatusNotice}
              </div>
            )}

            {/* Video / Canvas Feed Frame */}
            <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-[#174D36]/25 bg-[#0B1410]">
              {/* Primary Optical Canvas (visible in 'sim' mode; acts as captureStream source in WebRTC loopback) */}
              <canvas
                ref={simCanvasRef}
                width={640}
                height={360}
                onClick={handleViewportClick}
                className={`w-full h-full object-cover cursor-crosshair ${
                  streamMode === 'webrtc' ? 'opacity-0 pointer-events-none absolute inset-0' : 'block'
                }`}
              />

              {/* WebRTC <video> Element + Overlay Canvas */}
              {streamMode === 'webrtc' && (
                <>
                  <video
                    ref={webrtcVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover block"
                  />
                  <canvas
                    ref={overlayCanvasRef}
                    width={640}
                    height={360}
                    onClick={handleViewportClick}
                    className="absolute inset-0 w-full h-full cursor-crosshair"
                  />
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#526457] tabular-nums">
              <span>
                Click inside frame to snap pan-tilt gimbal lock &amp; fire verification pulse.
              </span>
              <span className="font-mono">
                FOV: 480×270 mm · GSD 0.42 mm/px · Active Tool:{' '}
                <strong className="text-[#17211D] uppercase">{selectedNode?.tool ?? 'laser'}</strong>
              </span>
            </div>
          </div>

          {/* Right 4 Cols: Calibration Readout, WebRTC Stats & Snapshot Preview */}
          <div className="xl:col-span-4 rounded-lg border border-[#174D36]/12 bg-[#FBF9F4] p-3 space-y-3 text-xs">
            <div className="border-b border-[#174D36]/10 pb-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#526457]">
                Optical Lock Telemetry
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#17211D] truncate">
                {lockedTargetInfo.species}
              </div>
              <div className="mt-0.5 text-[11px] text-[#526457] font-mono tabular-nums">
                Conf: {(lockedTargetInfo.confidence * 100).toFixed(0)}% · Unit:{' '}
                {selectedNode?.device_id ?? '—'} ({selectedNode?.payload.state ?? 'IDLE'})
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-[11px]">
              <div className="rounded border border-[#174D36]/10 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-[#526457]">Offset ΔX / ΔY</div>
                <div className="font-semibold text-[#17211D]">
                  {lockedTargetInfo.dxMm >= 0 ? '+' : ''}
                  {lockedTargetInfo.dxMm} / {lockedTargetInfo.dyMm >= 0 ? '+' : ''}
                  {lockedTargetInfo.dyMm} mm
                </div>
              </div>
              <div className="rounded border border-[#174D36]/10 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-[#526457]">Gimbal Pan / Tilt</div>
                <div className="font-semibold text-[#17211D]">
                  {lockedTargetInfo.panDeg}° / {lockedTargetInfo.tiltDeg}°
                </div>
              </div>
              <div className="rounded border border-[#174D36]/10 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-[#526457]">Weeds Cleared</div>
                <div className="font-semibold text-emerald-800">
                  {selectedNode?.weeds_cleared ?? 0} targets
                </div>
              </div>
              <div className="rounded border border-[#174D36]/10 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-[#526457]">Ground Speed</div>
                <div className="font-semibold text-[#17211D]">
                  {(selectedNode?.payload.speed_mps ?? 0).toFixed(2)} m/s
                </div>
              </div>
            </div>

            {/* WebRTC Peer Transport Stats */}
            <div className="border-t border-[#174D36]/10 pt-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold uppercase tracking-wide text-[#526457]">
                  WebRTC Peer Transport
                </span>
                <span className="font-mono text-[10.5px] font-semibold text-[#174D36]">
                  {streamMode === 'webrtc'
                    ? webrtcSource === 'webcam'
                      ? 'USB/CAM TRACK'
                      : 'LOOPBACK PEER'
                    : 'STANDBY'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono tabular-nums text-[11px] text-[#17211D]">
                <span className="text-[#526457]">ICE State</span>
                <span className="text-right font-semibold uppercase">
                  {streamMode === 'webrtc' ? webrtcStats.iceState : 'disabled'}
                </span>
                <span className="text-[#526457]">Decoded Rate</span>
                <span className="text-right font-semibold">
                  {streamMode === 'webrtc'
                    ? `${webrtcStats.fps} fps · ${webrtcStats.bitrateKbps} kbps`
                    : '30 fps · local'}
                </span>
                <span className="text-[#526457]">Resolution</span>
                <span className="text-right">
                  {webrtcStats.width}×{webrtcStats.height}
                </span>
                <span className="text-[#526457]">RTT / Jitter</span>
                <span className="text-right">
                  {webrtcStats.rttMs} ms / {webrtcStats.jitterMs} ms
                </span>
              </div>
            </div>

            {/* Captured Verification Snapshot */}
            {snapshotUrl && (
              <div className="border-t border-[#174D36]/10 pt-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#17211D]">Captured Frame</span>
                  <a
                    href={snapshotUrl}
                    download={`optical-verify-${selectedNode?.device_id ?? 'rover'}.png`}
                    className="inline-flex items-center gap-1 text-[#174D36] hover:underline font-medium"
                  >
                    <Download className="w-3 h-3" />
                    <span>Save PNG</span>
                  </a>
                </div>
                <img
                  src={snapshotUrl}
                  alt="Captured optical targeting verification frame"
                  className="w-full rounded border border-[#174D36]/20"
                />
                {snapshotStamp && (
                  <div className="text-[10px] font-mono text-[#526457] tabular-nums">
                    {snapshotStamp}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
