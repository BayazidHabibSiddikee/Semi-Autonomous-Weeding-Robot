import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Eye,
  EyeOff,
  ShieldAlert,
  Video,
  VideoOff,
  Zap,
} from 'lucide-react';
import { FleetDigitalTwinSnapshot } from '../game/fleetNetworkSimulator';
import { soundEngine } from '../game/soundEngine';
import { CropFieldId } from '../game/types';
import { ESTATE_FIELDS } from '../game/worldLayout';

interface FpvLaserCameraWidgetProps {
  snapshot: FleetDigitalTwinSnapshot;
  selectedBotId: string;
  onSelectBot: (deviceId: string) => void;
  estopActive: boolean;
  onLogEvent?: (msg: string) => void;
}

type FpvCameraAngle = 'forward_pathway' | 'aperture_nadir';

interface SimWeedTarget {
  id: number;
  laneX: number; // -0.34 .. +0.34 normalized furrow offset
  zDepth: number; // 0 (camera edge) .. 1 (far horizon)
  radiusPx: number;
  stemEnergyJ: number;
  confidencePct: number;
  seed: number;
}

interface CropPalette {
  leafDark: string;
  leafMid: string;
  leafLight: string;
  accentColor?: string;
  tallStalks?: boolean;
  label: string;
}

const CROP_PALETTES: Record<CropFieldId, CropPalette> = {
  tomato: {
    leafDark: '#166534',
    leafMid: '#22c55e',
    leafLight: '#4ade80',
    accentColor: '#ef4444',
    label: 'Tomato',
  },
  chili: {
    leafDark: '#14532d',
    leafMid: '#16a34a',
    leafLight: '#86efac',
    accentColor: '#dc2626',
    label: 'Chili Pepper',
  },
  eggplant: {
    leafDark: '#1b4332',
    leafMid: '#2d6a4f',
    leafLight: '#52b788',
    accentColor: '#7e22ce',
    label: 'Eggplant',
  },
  cabbage: {
    leafDark: '#0f766e',
    leafMid: '#34d399',
    leafLight: '#a7f3d0',
    label: 'Cabbage',
  },
  strawberry: {
    leafDark: '#166534',
    leafMid: '#22c55e',
    leafLight: '#86efac',
    accentColor: '#f43f5e',
    label: 'Strawberry',
  },
  corn: {
    leafDark: '#365314',
    leafMid: '#65a30d',
    leafLight: '#bef264',
    accentColor: '#facc15',
    tallStalks: true,
    label: 'Sweet Corn',
  },
  lettuce: {
    leafDark: '#15803d',
    leafMid: '#4ade80',
    leafLight: '#bbf7d0',
    label: 'Crisp Lettuce',
  },
  flower: {
    leafDark: '#14532d',
    leafMid: '#22c55e',
    leafLight: '#86efac',
    accentColor: '#f59e0b',
    label: 'Marigold',
  },
};

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function getFieldCropMeta(fieldId: string): { crop: CropFieldId; sectorLabel: string } {
  const found = ESTATE_FIELDS.find((f) => f.id === fieldId);
  if (found) {
    return { crop: found.defaultCrop, sectorLabel: found.label };
  }
  return { crop: 'tomato', sectorLabel: 'Control Hub Courtyard' };
}

export const FpvLaserCameraWidget: React.FC<FpvLaserCameraWidgetProps> = ({
  snapshot,
  selectedBotId,
  onSelectBot,
  estopActive,
  onLogEvent,
}) => {
  const [streamEnabled, setStreamEnabled] = useState(true);
  const [cameraAngle, setCameraAngle] = useState<FpvCameraAngle>('forward_pathway');
  const [showPathwayOverlay, setShowPathwayOverlay] = useState(true);
  const [testPulseUntilMs, setTestPulseUntilMs] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef(snapshot);
  const estopRef = useRef(estopActive);
  const angleRef = useRef(cameraAngle);
  const overlayRef = useRef(showPathwayOverlay);
  const testPulseUntilRef = useRef(testPulseUntilMs);
  const selectedBotIdRef = useRef(selectedBotId);

  snapshotRef.current = snapshot;
  estopRef.current = estopActive;
  angleRef.current = cameraAngle;
  overlayRef.current = showPathwayOverlay;
  testPulseUntilRef.current = testPulseUntilMs;
  selectedBotIdRef.current = selectedBotId;

  // Prefer weeding rovers first so operators can quickly cycle laser weeders
  const sortedUnits = useMemo(() => {
    return [...snapshot.nodes].sort((a, b) => {
      const aWeeder = a.role === 'weeding' ? 0 : 1;
      const bWeeder = b.role === 'weeding' ? 0 : 1;
      if (aWeeder !== bWeeder) return aWeeder - bWeeder;
      return a.device_id.localeCompare(b.device_id);
    });
  }, [snapshot.nodes]);

  const activeBot = useMemo(() => {
    return (
      snapshot.nodes.find((n) => n.device_id === selectedBotId) ??
      snapshot.nodes.find((n) => n.role === 'weeding') ??
      snapshot.nodes[0]
    );
  }, [snapshot.nodes, selectedBotId]);

  const fieldMeta = useMemo(
    () => getFieldCropMeta(activeBot?.field_id ?? 'north'),
    [activeBot?.field_id]
  );

  const testPulseActive = testPulseUntilMs > Date.now();

  useEffect(() => {
    if (!testPulseActive) return;
    const delay = Math.max(50, testPulseUntilMs - Date.now() + 20);
    const id = window.setTimeout(() => {
      setTestPulseUntilMs(0);
    }, delay);
    return () => window.clearTimeout(id);
  }, [testPulseActive, testPulseUntilMs]);

  // Real-time ~30fps simulated RGB FPV + laser pathway canvas renderer
  useEffect(() => {
    if (!streamEnabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastDrawMs = 0;
    let travelPhase = 0;
    let lastTickMs = performance.now();

    const drawFrame = (nowMs: number) => {
      rafId = window.requestAnimationFrame(drawFrame);
      if (nowMs - lastDrawMs < 32) return; // Cap at ~30 FPS for crisp simulated RGB stream
      const dt = Math.min(0.1, (nowMs - lastTickMs) / 1000);
      lastTickMs = nowMs;
      lastDrawMs = nowMs;

      const curSnap = snapshotRef.current;
      const curEstop = estopRef.current;
      const curAngle = angleRef.current;
      const curOverlay = overlayRef.current;
      const curBot =
        curSnap.nodes.find((n) => n.device_id === selectedBotIdRef.current) ??
        curSnap.nodes.find((n) => n.role === 'weeding') ??
        curSnap.nodes[0];

      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      if (!curBot) return;

      const isOnline = curBot.online;
      const isCharging = curBot.payload.state === 'CHARGING';
      const isMoving =
        isOnline && !curEstop && !isCharging && curBot.payload.state !== 'HOLD' && curBot.payload.speed_mps > 0.04;
      const speedMps = isMoving ? curBot.payload.speed_mps : 0;
      travelPhase += speedMps * dt * 0.58;

      const { crop } = getFieldCropMeta(curBot.field_id);
      const palette = CROP_PALETTES[crop];
      const weather = curSnap.weather;
      const rainPct = weather.enabled ? weather.rainIntensityPct : 0;
      const windFactor = weather.enabled ? weather.windSpeedKmh / 35 : 0.15;

      // Subtle rover chassis pitch/roll micro-vibration when moving over field loam
      const chassisJitterX = isMoving ? Math.sin(nowMs * 0.017) * 1.4 : 0;
      const chassisJitterY = isMoving ? Math.cos(nowMs * 0.023) * 1.1 : 0;

      ctx.save();
      ctx.translate(chassisJitterX, chassisJitterY);

      const horizonY = curAngle === 'forward_pathway' ? H * 0.22 : 0;

      // 1. Sky / Field Horizon Strip (only visible in Forward Pathway perspective)
      if (curAngle === 'forward_pathway') {
        const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
        if (rainPct > 35) {
          skyGrad.addColorStop(0, '#475569');
          skyGrad.addColorStop(1, '#94a3b8');
        } else {
          skyGrad.addColorStop(0, '#60a5fa');
          skyGrad.addColorStop(1, '#bae6fd');
        }
        ctx.fillStyle = skyGrad;
        ctx.fillRect(-4, -4, W + 8, horizonY + 6);

        // Distant treeline & estate boundary berm
        ctx.fillStyle = rainPct > 35 ? '#1e3a2f' : '#1b4332';
        ctx.fillRect(-4, horizonY - 12, W + 8, 14);
        for (let tx = 0; tx <= W; tx += 22) {
          const treeH = 10 + pseudoRand(tx * 0.37) * 14;
          ctx.beginPath();
          ctx.arc(tx, horizonY - 8, treeH * 0.55, 0, Math.PI * 2);
          ctx.fillStyle = rainPct > 35 ? '#264638' : '#245940';
          ctx.fill();
        }
      }

      // 2. Ground Plane (Alluvial Soil Furrow or Charging Bay Concrete Apron)
      const groundGrad = ctx.createLinearGradient(0, horizonY, 0, H);
      if (isCharging) {
        groundGrad.addColorStop(0, '#475569');
        groundGrad.addColorStop(1, '#334155');
      } else if (rainPct > 30) {
        groundGrad.addColorStop(0, '#362719');
        groundGrad.addColorStop(1, '#261a10');
      } else {
        groundGrad.addColorStop(0, '#5a422c');
        groundGrad.addColorStop(1, '#3d2b1c');
      }
      ctx.fillStyle = groundGrad;
      ctx.fillRect(-4, horizonY, W + 8, H - horizonY + 8);

      // Perspective helper: maps depth t in [0..1] (0=horizon/top, 1=bottom foreground) and lateral offset u in [-1..1]
      const projectGround = (t: number, u: number) => {
        const clampedT = Math.max(0.01, Math.min(1.05, t));
        const persp = curAngle === 'forward_pathway' ? Math.pow(clampedT, 1.48) : 0.28 + clampedT * 0.72;
        const y = horizonY + clampedT * (H - horizonY);
        const halfSpread = W * (curAngle === 'forward_pathway' ? 0.08 + persp * 0.49 : 0.3 + clampedT * 0.25);
        const x = W * 0.5 + u * halfSpread;
        return { x, y, scale: 0.22 + persp * 1.05 };
      };

      if (isCharging) {
        // Draw inductive pad safety lines inside bay
        const p1 = projectGround(0.25, -0.45);
        const p2 = projectGround(0.25, 0.45);
        const p3 = projectGround(0.85, 0.45);
        const p4 = projectGround(0.85, -0.45);

        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.stroke();

        // Inductive coil plate in center
        const cTop = projectGround(0.45, 0);
        const cBot = projectGround(0.7, 0);
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cTop.x - 54, cTop.y, 108, cBot.y - cTop.y, 8);
        ctx.fill();
        ctx.stroke();
      } else {
        // 3. Scrolling Soil Clods & Rover Tire Rut Tracks
        const stripeCount = 14;
        for (let i = 0; i < stripeCount; i++) {
          const rawT = ((i / stripeCount) + (travelPhase % 1)) % 1;
          const nextT = Math.min(1, rawT + 0.045);

          // Left & right wheel rut shading
          for (const side of [-0.42, 0.42]) {
            const a = projectGround(rawT, side);
            const b = projectGround(nextT, side);
            ctx.strokeStyle = 'rgba(20, 14, 9, 0.42)';
            ctx.lineWidth = Math.max(2, 12 * a.scale);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }

          // Soil furrow speckles
          for (let s = 0; s < 3; s++) {
            const seed = Math.floor((i + s * 17) * 31);
            const u = (pseudoRand(seed) - 0.5) * 0.7;
            const pt = projectGround(rawT, u);
            ctx.fillStyle = s % 2 === 0 ? 'rgba(130, 97, 68, 0.35)' : 'rgba(28, 19, 12, 0.35)';
            ctx.beginPath();
            ctx.ellipse(pt.x, pt.y, 4 * pt.scale, 1.8 * pt.scale, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Raised crop ridge berms (left and right flanking edges)
        const ridgeAlpha = rainPct > 30 ? 'rgba(42, 29, 18, 0.72)' : 'rgba(72, 52, 33, 0.7)';
        ctx.fillStyle = ridgeAlpha;
        for (const sideSign of [-1, 1]) {
          const topOuter = projectGround(0.02, sideSign * 1.05);
          const topInner = projectGround(0.02, sideSign * 0.52);
          const botInner = projectGround(1.02, sideSign * 0.52);
          const botOuter = projectGround(1.02, sideSign * 1.05);
          ctx.beginPath();
          ctx.moveTo(topOuter.x, topOuter.y);
          ctx.lineTo(topInner.x, topInner.y);
          ctx.lineTo(botInner.x, botInner.y);
          ctx.lineTo(botOuter.x, botOuter.y);
          ctx.closePath();
          ctx.fill();
        }

        // 4. Invasive Weed Targets Scrolling in Inter-Row Corridor (computed before laser & crop overlap)
        const weedTargets: SimWeedTarget[] = [];
        const weedSlots = 7;
        for (let w = 0; w < weedSlots; w++) {
          const slotPhase = travelPhase + w * (1 / weedSlots);
          const cycleIndex = Math.floor(slotPhase);
          const zDepth = slotPhase - cycleIndex; // 0 (far) -> 1 (near camera bottom)
          const seed = cycleIndex * 97 + w * 19 + curBot.device_id.charCodeAt(curBot.device_id.length - 1);
          const laneX = (pseudoRand(seed) - 0.5) * 0.56; // stays inside inter-row corridor
          const pt = projectGround(zDepth, laneX);
          const sway = Math.sin(nowMs * 0.004 + seed) * windFactor * 2.5 * pt.scale;
          const leafR = (7 + pseudoRand(seed + 5) * 6) * pt.scale;

          // Draw invasive broadleaf weed cluster in RGB space
          ctx.save();
          ctx.translate(pt.x + sway, pt.y);
          for (let lobe = 0; lobe < 5; lobe++) {
            const ang = (lobe / 5) * Math.PI * 2 + (seed % 3);
            const lx = Math.cos(ang) * leafR * 0.52;
            const ly = Math.sin(ang) * leafR * 0.36;
            ctx.beginPath();
            ctx.ellipse(lx, ly, leafR * 0.52, leafR * 0.3, ang, 0, Math.PI * 2);
            ctx.fillStyle = lobe % 2 === 0 ? '#65a30d' : '#84cc16';
            ctx.fill();
            ctx.strokeStyle = '#365314';
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
          // Meristem crown center
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1.5, leafR * 0.18), 0, Math.PI * 2);
          ctx.fillStyle = '#bef264';
          ctx.fill();
          ctx.restore();

          // Targets inside the active optical laser engagement window (zDepth 0.28..0.88)
          if (zDepth >= 0.28 && zDepth <= 0.88) {
            weedTargets.push({
              id: w + 1,
              laneX,
              zDepth,
              radiusPx: Math.max(12, leafR * 1.45),
              stemEnergyJ: Number((9.6 + pseudoRand(seed + 11) * 4.2).toFixed(1)),
              confidencePct: Math.round(92 + pseudoRand(seed + 19) * 7),
              seed,
            });
          }
        }

        // Order targets nearest-to-aperture first (largest zDepth first) for sequential galvo path
        weedTargets.sort((a, b) => b.zDepth - a.zDepth);

        // 5. Flanking Crop Canopy Rows (left & right protected zones)
        const cropCount = 11;
        for (let c = 0; c < cropCount; c++) {
          const rawT = ((c / cropCount) + (travelPhase % 1)) % 1;
          const sway = Math.sin(nowMs * 0.003 + c * 1.3) * windFactor * 3.5;

          for (const side of [-0.74, 0.74]) {
            const pt = projectGround(rawT, side);
            const bushR = (palette.tallStalks ? 20 : 18) * pt.scale;
            ctx.save();
            ctx.translate(pt.x + sway * pt.scale, pt.y);

            // Soft ground shadow
            ctx.beginPath();
            ctx.ellipse(0, bushR * 0.28, bushR * 0.95, bushR * 0.42, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.fill();

            // Multi-layer crop canopy
            ctx.beginPath();
            ctx.ellipse(0, 0, bushR, bushR * 0.72, 0, 0, Math.PI * 2);
            ctx.fillStyle = palette.leafDark;
            ctx.fill();

            ctx.beginPath();
            ctx.ellipse(-bushR * 0.16, -bushR * 0.15, bushR * 0.72, bushR * 0.54, 0, 0, Math.PI * 2);
            ctx.fillStyle = palette.leafMid;
            ctx.fill();

            ctx.beginPath();
            ctx.ellipse(bushR * 0.18, -bushR * 0.22, bushR * 0.42, bushR * 0.34, 0, 0, Math.PI * 2);
            ctx.fillStyle = palette.leafLight;
            ctx.fill();

            if (palette.accentColor) {
              ctx.beginPath();
              ctx.arc(-bushR * 0.22, -bushR * 0.05, Math.max(2, bushR * 0.14), 0, Math.PI * 2);
              ctx.arc(bushR * 0.24, bushR * 0.08, Math.max(2, bushR * 0.13), 0, Math.PI * 2);
              ctx.fillStyle = palette.accentColor;
              ctx.fill();
            }
            ctx.restore();
          }
        }

        // 6. Crop Safe Corridor Guides & Weeding Laser Pathway Overlay
        if (curOverlay) {
          // Crop Exclusion Boundaries (left and right green safety rails)
          ctx.save();
          ctx.setLineDash([7, 5]);
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
          ctx.lineWidth = 1.4;
          for (const sideSign of [-1, 1]) {
            const pStart = projectGround(0.1, sideSign * 0.5);
            const pEnd = projectGround(0.98, sideSign * 0.5);
            ctx.beginPath();
            ctx.moveTo(pStart.x, pStart.y);
            ctx.lineTo(pEnd.x, pEnd.y);
            ctx.stroke();
          }
          ctx.restore();

          // Turret optical aperture origin (bottom-center gantry lens)
          const turretX = W * 0.5;
          const turretY = H - 14;

          // Laser Aperture Housing indicator
          ctx.save();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(turretX, turretY, 12, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(turretX, turretY - 3, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (weedTargets.length > 0 && curBot.role === 'weeding') {
            const mappedPts = weedTargets.map((wt) => {
              const p = projectGround(wt.zDepth, wt.laneX);
              const sway = Math.sin(nowMs * 0.004 + wt.seed) * windFactor * 2.5 * p.scale;
              return { ...wt, px: p.x + sway, py: p.y };
            });

            // Planned Galvo Laser Trajectory Spline (Turret -> T1 -> T2 -> T3...)
            ctx.save();
            ctx.setLineDash([6, 4]);
            ctx.lineDashOffset = -(nowMs * 0.03);
            ctx.strokeStyle = curEstop
              ? 'rgba(244, 63, 94, 0.65)'
              : 'rgba(251, 191, 36, 0.88)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(turretX, turretY - 4);
            mappedPts.forEach((pt) => {
              ctx.lineTo(pt.px, pt.py);
            });
            ctx.stroke();
            ctx.restore();

            // Draw bounding boxes & energy labels for each locked weed target
            mappedPts.forEach((pt, idx) => {
              const isPrimary = idx === 0;
              const boxHalf = pt.radiusPx;
              ctx.save();
              ctx.strokeStyle = isPrimary ? '#fb7185' : '#fbbf24';
              ctx.lineWidth = isPrimary ? 2 : 1.3;
              ctx.strokeRect(pt.px - boxHalf, pt.py - boxHalf, boxHalf * 2, boxHalf * 2);

              // Target crosshair inside box
              ctx.beginPath();
              ctx.moveTo(pt.px - 6, pt.py);
              ctx.lineTo(pt.px + 6, pt.py);
              ctx.moveTo(pt.px, pt.py - 6);
              ctx.lineTo(pt.px, pt.py + 6);
              ctx.stroke();

              // Compact dark tag above box
              const tagText = `T${idx + 1} · ${pt.stemEnergyJ}J · ${pt.confidencePct}%`;
              ctx.font = '600 10px "IBM Plex Mono", monospace';
              const tagW = ctx.measureText(tagText).width + 8;
              ctx.fillStyle = 'rgba(11, 20, 16, 0.82)';
              ctx.fillRect(pt.px - boxHalf, pt.py - boxHalf - 16, tagW, 14);
              ctx.fillStyle = isPrimary ? '#fda4af' : '#fde68a';
              ctx.fillText(tagText, pt.px - boxHalf + 4, pt.py - boxHalf - 5);
              ctx.restore();
            });

            // Live Coherent Laser Beam Strike on Primary Target [T1]
            const primary = mappedPts[0];
            const testFiring = testPulseUntilRef.current > Date.now();
            const isLaserBeamActive =
              isOnline &&
              !curEstop &&
              curBot.tool === 'laser' &&
              (curBot.firing || testFiring);

            if (isLaserBeamActive && primary) {
              const pulseFlicker = 0.82 + Math.sin(nowMs * 0.08) * 0.18;
              ctx.save();

              // Outer laser glow beam
              ctx.strokeStyle = `rgba(244, 63, 94, ${0.42 * pulseFlicker})`;
              ctx.lineWidth = 8;
              ctx.beginPath();
              ctx.moveTo(turretX, turretY - 4);
              ctx.lineTo(primary.px, primary.py);
              ctx.stroke();

              // Inner coherent high-energy core
              ctx.strokeStyle = `rgba(255, 228, 230, ${0.96 * pulseFlicker})`;
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.moveTo(turretX, turretY - 4);
              ctx.lineTo(primary.px, primary.py);
              ctx.stroke();

              // Thermal meristem vaporization bloom
              const impactGrad = ctx.createRadialGradient(
                primary.px,
                primary.py,
                1,
                primary.px,
                primary.py,
                22
              );
              impactGrad.addColorStop(0, '#ffffff');
              impactGrad.addColorStop(0.28, 'rgba(251, 113, 133, 0.95)');
              impactGrad.addColorStop(0.65, 'rgba(249, 115, 22, 0.45)');
              impactGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
              ctx.fillStyle = impactGrad;
              ctx.beginPath();
              ctx.arc(primary.px, primary.py, 22, 0, Math.PI * 2);
              ctx.fill();

              // Ablation sparks
              for (let sp = 0; sp < 6; sp++) {
                const ang = nowMs * 0.015 + sp * 1.05;
                const dist = 7 + ((nowMs * 0.06 + sp * 5) % 14);
                ctx.fillStyle = '#fde047';
                ctx.fillRect(
                  primary.px + Math.cos(ang) * dist,
                  primary.py + Math.sin(ang) * dist,
                  2.2,
                  2.2
                );
              }

              ctx.restore();
            } else if (isOnline && !curEstop && curBot.firing && curBot.tool !== 'laser' && primary) {
              // Alternate mechanical/thermal tool indicator when rover is using flame or grinder
              ctx.save();
              ctx.fillStyle =
                curBot.tool === 'flame' ? 'rgba(249, 115, 22, 0.32)' : 'rgba(148, 163, 184, 0.35)';
              ctx.beginPath();
              ctx.arc(primary.px, primary.py, 18, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
        }
      }

      // 7. Rain & Environmental Optics Overlay
      if (rainPct > 15) {
        ctx.save();
        ctx.strokeStyle = `rgba(186, 230, 253, ${Math.min(0.45, rainPct / 180)})`;
        ctx.lineWidth = 1.1;
        const dropCount = Math.round((rainPct / 100) * 42);
        for (let d = 0; d < dropCount; d++) {
          const rx = ((d * 73 + nowMs * 0.14) % (W + 40)) - 20;
          const ry = (d * 47 + nowMs * 0.48) % H;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 5, ry + 14);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();

      // 8. Camera Optical Vignette & Clean RGB Reticle Frame
      const vigGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.25, W * 0.5, H * 0.5, W * 0.65);
      vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
      vigGrad.addColorStop(1, 'rgba(5, 11, 8, 0.38)');
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, W, H);

      // Corner optical viewfinder brackets
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = 1.5;
      const br = 14;
      const m = 12;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(m, m + br);
      ctx.lineTo(m, m);
      ctx.lineTo(m + br, m);
      // Top-right
      ctx.moveTo(W - m - br, m);
      ctx.lineTo(W - m, m);
      ctx.lineTo(W - m, m + br);
      // Bottom-left
      ctx.moveTo(m, H - m - br);
      ctx.lineTo(m, H - m);
      ctx.lineTo(m + br, H - m);
      // Bottom-right
      ctx.moveTo(W - m - br, H - m);
      ctx.lineTo(W - m, H - m);
      ctx.lineTo(W - m, H - m - br);
      ctx.stroke();

      // On-canvas crisp HUD banner
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      ctx.fillStyle = 'rgba(11, 20, 16, 0.72)';
      ctx.fillRect(18, 16, 290, 22);
      ctx.fillStyle = '#e2e8f0';
      const angleTag = curAngle === 'forward_pathway' ? 'FWD-32°' : 'NADIR-78°';
      ctx.fillText(
        `FPV-RGB · ${curBot.device_id.toUpperCase()} · ${angleTag} · ${curBot.payload.speed_mps.toFixed(2)} m/s`,
        24,
        31
      );

      // E-stop or Offline state mask
      if (!isOnline) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
        ctx.fillRect(0, 0, W, H);
        ctx.font = '700 14px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#fda4af';
        ctx.textAlign = 'center';
        ctx.fillText('RF VIDEO LINK LOST — UNIT OFFLINE', W * 0.5, H * 0.48);
        ctx.font = '500 11px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('Restore gateway or mesh hop link to resume live RGB feed', W * 0.5, H * 0.56);
        ctx.textAlign = 'left';
      } else if (curEstop) {
        ctx.fillStyle = 'rgba(136, 19, 55, 0.85)';
        ctx.fillRect(W * 0.5 - 155, 16, 310, 24);
        ctx.font = '700 11px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#ffe4e6';
        ctx.textAlign = 'center';
        ctx.fillText('LASER SHUTTER LOCKED · HARDWARE E-STOP', W * 0.5, 32);
        ctx.textAlign = 'left';
      } else if (isCharging) {
        ctx.fillStyle = 'rgba(6, 78, 59, 0.86)';
        ctx.fillRect(W * 0.5 - 140, 16, 280, 24);
        ctx.font = '700 11px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#a7f3d0';
        ctx.textAlign = 'center';
        ctx.fillText('DOCKED AT INDUCTIVE BAY · OPTICS IDLE', W * 0.5, 32);
        ctx.textAlign = 'left';
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [streamEnabled]);

  const handleToggleStream = () => {
    const next = !streamEnabled;
    setStreamEnabled(next);
    onLogEvent?.(
      next
        ? `FPV RGB camera feed enabled on ${activeBot?.device_id ?? 'rover-01'}.`
        : `FPV RGB camera feed switched to standby.`
    );
  };

  const handleTriggerTestPulse = () => {
    if (!streamEnabled || estopActive || !activeBot?.online) return;
    soundEngine.unlock();
    soundEngine.playLaserActivation(1.05, 180);
    setTestPulseUntilMs(Date.now() + 900);
    onLogEvent?.(
      `Manual FPV optical laser pathway pulse check fired on ${activeBot.device_id} (62 W / 180 ms).`
    );
  };

  const pathwayStateLabel = !streamEnabled
    ? 'Standby (Feed Muted)'
    : !activeBot?.online
    ? 'Signal Lost'
    : estopActive
    ? 'Shutter Locked (E-Stop)'
    : activeBot.payload.state === 'CHARGING'
    ? 'Optics Idle (Docked)'
    : activeBot.role !== 'weeding'
    ? 'Observation Only'
    : activeBot.tool !== 'laser'
    ? `Mechanical Mode (${activeBot.tool})`
    : activeBot.firing || testPulseActive
    ? 'Beam Firing · 62 W'
    : 'Pathway Armed · Tracking';

  return (
    <section
      aria-label="Simulated Live FPV RGB Camera Stream"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4"
    >
      {/* Header Row with Prominent FPV Stream Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/12 pb-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-base font-semibold text-[#17211D]">
              FPV RGB Optical Feed &amp; Weeding Laser Pathway
            </h3>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            <span>Unit: {activeBot?.device_id ?? 'rover-01'}</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>{fieldMeta.sectorLabel}</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>{streamEnabled ? 'RGB 640×320 · 30 FPS Simulated Feed' : 'Camera Stream Standby'}</span>
          </p>
        </div>

        {/* Interactive Stream Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="flex items-center gap-1.5 text-xs text-[#526457]">
            <span className="font-medium">Camera Unit</span>
            <select
              value={activeBot?.device_id ?? selectedBotId}
              onChange={(e) => onSelectBot(e.target.value)}
              className="rounded-md border border-[#174D36]/15 bg-[#FAFDFB] px-2 py-1.5 text-xs font-mono text-[#17211D] cursor-pointer"
            >
              {sortedUnits.map((n) => (
                <option key={n.device_id} value={n.device_id}>
                  {n.device_id} ({n.role === 'weeding' ? `${n.tool}` : n.role.replace('_', ' ')})
                </option>
              ))}
            </select>
          </label>

          {/* Primary Simulated Live FPV RGB Camera Stream Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={streamEnabled}
            onClick={handleToggleStream}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors border ${
              streamEnabled
                ? 'bg-[#174D36] border-[#174D36] text-white hover:bg-[#1f6246]'
                : 'bg-[#F5F2E8] border-[#174D36]/20 text-[#17211D] hover:bg-[#EAE5D5]'
            }`}
          >
            {streamEnabled ? (
              <Video className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            ) : (
              <VideoOff className="w-3.5 h-3.5 text-[#526457] shrink-0" />
            )}
            <span>{streamEnabled ? 'FPV RGB Stream: ON' : 'FPV RGB Stream: OFF'}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Live RGB Viewport (Left) + Optical Pathway Controls & Telemetry (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: RGB Camera Viewport */}
        <div className="lg:col-span-8 rounded-lg bg-[#0B1410] border border-[#174D36]/25 overflow-hidden flex flex-col justify-between">
          {streamEnabled ? (
            <div className="relative w-full aspect-[2/1] bg-[#0B1410]">
              <canvas
                ref={canvasRef}
                width={640}
                height={320}
                aria-label={`Simulated live FPV RGB camera stream for ${activeBot?.device_id ?? 'rover'}`}
                className="w-full h-full block object-cover"
              />
            </div>
          ) : (
            <div className="w-full aspect-[2/1] flex flex-col items-center justify-center gap-3 px-6 text-center bg-[#0B1410]">
              <VideoOff className="w-8 h-8 text-[#64748B]" />
              <div className="space-y-1 max-w-md">
                <div className="text-sm font-semibold text-[#E2E8F0]">
                  Simulated FPV RGB Camera Stream Paused
                </div>
                <p className="text-xs text-[#94A3B8]">
                  Toggle the live RGB stream on to inspect the inter-row weed detection envelope, crop canopy guard rails, and galvo laser excision pathway for {activeBot?.device_id ?? 'the selected unit'}.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleStream}
                className="px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Enable FPV RGB Stream</span>
              </button>
            </div>
          )}

          {/* Crisp Dark Viewport Footer Telemetry Strip */}
          <div className="px-3.5 py-2 border-t border-white/10 bg-[#08100C] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#94A3B8]">
            <span>
              Lens: {cameraAngle === 'forward_pathway' ? 'Forward 32° Furrow' : 'Nadir 78° Aperture'}
            </span>
            <span>Pathway: {pathwayStateLabel}</span>
            <span>
              Link: {activeBot?.online ? `${activeBot.payload.rssi_dbm} dBm` : 'Offline'} ·{' '}
              {activeBot?.payload.speed_mps.toFixed(2) ?? '0.00'} m/s
            </span>
          </div>
        </div>

        {/* Right: Optical Angle, Pathway Overlay & Laser Telemetry Panel */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            {/* Perspective Angle Selector */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#526457]">Camera Mounting Angle</div>
              <div
                role="group"
                aria-label="FPV camera mounting angle"
                className="grid grid-cols-2 gap-1 rounded-md bg-[#F5F2E8] p-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setCameraAngle('forward_pathway')}
                  className={`px-2.5 py-1.5 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    cameraAngle === 'forward_pathway'
                      ? 'bg-white text-[#17211D] shadow-xs'
                      : 'text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  Forward Furrow
                </button>
                <button
                  type="button"
                  onClick={() => setCameraAngle('aperture_nadir')}
                  className={`px-2.5 py-1.5 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    cameraAngle === 'aperture_nadir'
                      ? 'bg-white text-[#17211D] shadow-xs'
                      : 'text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  Aperture Close-Up
                </button>
              </div>
            </div>

            {/* Laser Pathway Overlay & Safe Test Pulse Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPathwayOverlay((v) => !v)}
                className={`flex-1 px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap border ${
                  showPathwayOverlay
                    ? 'bg-[#174D36]/8 border-[#174D36]/30 text-[#174D36]'
                    : 'bg-[#F5F2E8] border-transparent text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {showPathwayOverlay ? (
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{showPathwayOverlay ? 'Laser Pathway Overlay: ON' : 'Overlay: OFF'}</span>
              </button>

              <button
                type="button"
                onClick={handleTriggerTestPulse}
                disabled={
                  !streamEnabled ||
                  estopActive ||
                  !activeBot?.online ||
                  activeBot?.role !== 'weeding' ||
                  activeBot?.tool !== 'laser' ||
                  activeBot?.payload.state === 'CHARGING'
                }
                title={
                  activeBot?.tool !== 'laser'
                    ? 'Switch selected unit tool to Laser to test optical pulse'
                    : 'Trigger 900ms optical laser pathway lock check'
                }
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>Test Pulse</span>
              </button>
            </div>

            {/* Structured Telemetry Readout Table (Hairline Dividers, Tabular Mono) */}
            <div className="border-t border-[#174D36]/12 divide-y divide-[#174D36]/10 text-xs">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#526457]">Pathway Status</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    estopActive || !activeBot?.online
                      ? 'text-rose-700'
                      : activeBot?.firing || testPulseActive
                      ? 'text-rose-600'
                      : 'text-[#174D36]'
                  }`}
                >
                  {pathwayStateLabel}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#526457]">Diode Output &amp; Pulse</span>
                <span className="font-mono font-semibold tabular-nums text-[#17211D]">
                  {activeBot?.tool === 'laser' ? '62 W · 180 ms (11.2 J)' : `Active Tool: ${activeBot?.tool ?? 'n/a'}`}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#526457]">Crop Bed Protection</span>
                <span className="font-mono font-semibold tabular-nums text-[#17211D]">
                  {CROP_PALETTES[fieldMeta.crop].label} · ±14 cm margin
                </span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#526457]">ExG Weeds Cleared</span>
                <span className="font-mono font-semibold tabular-nums text-[#17211D]">
                  {activeBot?.weeds_cleared ?? 0} stems
                </span>
              </div>
            </div>
          </div>

          {/* Contextual Operator Notice */}
          {estopActive ? (
            <div className="rounded-md border border-rose-300 bg-rose-50/80 px-3 py-2 flex items-center gap-2 text-xs text-rose-900">
              <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
              <span>Hardware E-Stop active: optical shutter mechanically interlocked.</span>
            </div>
          ) : activeBot?.role === 'weeding' && activeBot.tool !== 'laser' ? (
            <div className="rounded-md border border-amber-300 bg-amber-50/80 px-3 py-2 flex items-center gap-2 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Selected unit is running {activeBot.tool}. Switch tool to Laser in Selected Unit Inspector to fire optical pulses.
              </span>
            </div>
          ) : (
            <div className="rounded-md border border-[#174D36]/15 bg-[#F7FAF8] px-3 py-2 flex items-center gap-2 text-xs text-[#174D36]">
              <Crosshair className="w-4 h-4 shrink-0" />
              <span>
                Galvo scan trajectory tracks nearest-stem targets inside crop-safe furrow rails.
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
