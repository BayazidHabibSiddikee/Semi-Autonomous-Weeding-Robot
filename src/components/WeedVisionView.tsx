import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Upload,
  RefreshCw,
  Activity,
  Crosshair,
  SlidersHorizontal,
  CornerDownRight,
  CornerDownLeft,
  Route,
  Save,
  Trash2,
  RotateCcw,
  CheckCircle2,
  FolderOpen,
  Zap,
  ShieldAlert,
  Play,
  Square,
  Image as ImageIcon,
  Contrast,
  AlertTriangle,
  Cpu,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  CameraOverlayMode,
  FoliageBlob,
  detectCropRowFromFrame,
  detectFoliageBlobsFromFrame,
  renderSampleWeedFieldDataUrl,
} from '../vision/cropRowVision';
import {
  ProjectedTurnDirection,
  drawTurnTrajectoryOverlay,
} from '../vision/turnTrajectoryOverlay';
import {
  DEFAULT_LASER_CONFIG,
  LaserTargetingFrameSummary,
  LaserWeedingConfig,
  WeedSpeciesProfile,
  analyzeInvasiveWeedClusters,
  drawLaserTargetingOverlay,
  getSpeciesProfileLabel,
} from '../vision/laserWeedingTargeting';
import {
  BlobNdviAssessment,
  NdviColormapMode,
  NdviCursorProbe,
  NdviFrameAnalysis,
  analyzeNdviStressFrame,
  classifyNdviStressLabel,
  drawNdviSpectralScaleHud,
  renderNdviSpectralBase,
} from '../vision/ndviSpectralAnalyzer';
import {
  DEFAULT_WEED_THRESHOLDS,
  ThresholdPreset,
  WeedThresholdConfig,
  deleteThresholdPreset,
  loadActiveThresholds,
  loadThresholdPresets,
  saveActiveThresholds,
  upsertThresholdPreset,
} from '../services/thresholdPresetStorage';
import {
  CropContextId,
  classifyFrameSpecies,
} from '../vision/speciesClassifier';
import { HuggingFaceVisionBenchmarkPanel } from './HuggingFaceVisionBenchmarkPanel';
import { SpeciesClassifierBreakdownPanel } from './SpeciesClassifierBreakdownPanel';

interface Props {
  mode: 'vision' | 'calibration';
  estopActive: boolean;
  onLogEvent: (msg: string) => void;
}

const PROC_W = 480;
const PROC_H = 270;

export const WeedVisionView: React.FC<Props> = ({ mode, estopActive, onLogEvent }) => {
  const [visionSubTab, setVisionSubTab] = useState<'vision' | 'hf-benchmark'>('vision');
  const [sourceState, setSourceState] = useState<'idle' | 'requesting' | 'webcam' | 'media' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [overlayMode, setOverlayMode] = useState<CameraOverlayMode>('overlay');
  const [thresholds, setThresholds] = useState<WeedThresholdConfig>(() => loadActiveThresholds());
  const [presets, setPresets] = useState<ThresholdPreset[]>(() => loadThresholdPresets());
  const [presetName, setPresetName] = useState<string>('');
  const [presetNotes, setPresetNotes] = useState<string>('');
  const [presetFeedback, setPresetFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [sourceName, setSourceName] = useState<string>('No camera active');

  // Row-end turn trajectory overlay controls
  const [showTurnOverlay, setShowTurnOverlay] = useState<boolean>(true);
  const [turnDirection, setTurnDirection] = useState<ProjectedTurnDirection>('right');
  const [turnRadiusM, setTurnRadiusM] = useState<number>(0.55);
  const [rowSpacingM, setRowSpacingM] = useState<number>(0.6);
  const [forceTurnPreview, setForceTurnPreview] = useState<boolean>(false);

  const [blobs, setBlobs] = useState<FoliageBlob[]>([]);
  const [ndviFilterEnabled, setNdviFilterEnabled] = useState<boolean>(false);
  const [ndviColormap, setNdviColormap] = useState<NdviColormapMode>('spectral');
  const [ndviStressCutoff, setNdviStressCutoff] = useState<number>(0.58);
  const [ndviCursorProbe, setNdviCursorProbe] = useState<NdviCursorProbe | null>(null);
  const [ndviSummary, setNdviSummary] = useState<{
    meanNdvi: number;
    cropCanopyNdvi: number;
    healthyPct: number;
    mildStressPct: number;
    severeStressPct: number;
    stressedCanopyCount: number;
    overallStressStatus: NdviFrameAnalysis['overallStressStatus'];
    blobAssessments: Record<number, BlobNdviAssessment>;
  }>({
    meanNdvi: 0,
    cropCanopyNdvi: 0,
    healthyPct: 0,
    mildStressPct: 0,
    severeStressPct: 0,
    stressedCanopyCount: 0,
    overallStressStatus: 'Vigorous',
    blobAssessments: {},
  });
  const [laserConfig, setLaserConfig] = useState<LaserWeedingConfig>(DEFAULT_LASER_CONFIG);
  const [laserSummary, setLaserSummary] = useState<LaserTargetingFrameSummary>(() =>
    analyzeInvasiveWeedClusters([], null, PROC_W, PROC_H, DEFAULT_LASER_CONFIG)
  );
  const [selectedClusterId, setSelectedClusterId] = useState<number | null>(null);
  const [cropContext, setCropContext] = useState<CropContextId>('corn_seedling');
  const [speciesSafetyMarginPct, setSpeciesSafetyMarginPct] = useState<number>(15);
  const [selectedSpeciesBlobId, setSelectedSpeciesBlobId] = useState<number | null>(null);
  const [strikeSweepActive, setStrikeSweepActive] = useState<boolean>(false);
  const [strikeCursor, setStrikeCursor] = useState<{ clusterIdx: number; stemIdx: number }>({
    clusterIdx: 0,
    stemIdx: 0,
  });
  const [metrics, setMetrics] = useState({
    fps: 0,
    processingMs: 0,
    otsuThreshold: 24,
    greenCoveragePct: 0,
    distanceToFurrowEndM: 1.6,
    rowEndConfidence: 0,
    arcLengthM: 2.48,
    turnImminent: false,
  });

  const [latencyHistory, setLatencyHistory] = useState<
    Array<{ time: string; cvMs: number; blobs: number }>
  >(() =>
    Array.from({ length: 20 }, (_, i) => ({
      time: `-${(20 - i) * 1}s`,
      cvMs: 0,
      blobs: 0,
    }))
  );

  const [testU, setTestU] = useState<number>(640);
  const [testV, setTestV] = useState<number>(360);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ndviGridRef = useRef<Float32Array | null>(null);
  const ndviProbePosRef = useRef<{ normX: number; normY: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync active weed detection thresholds to localStorage so Vision & Calibration stay aligned
  useEffect(() => {
    saveActiveThresholds(thresholds);
  }, [thresholds]);

  const updateThreshold = useCallback(
    <K extends keyof WeedThresholdConfig>(key: K, value: WeedThresholdConfig[K]) => {
      setThresholds((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const matchingPreset = presets.find(
    (p) =>
      p.config.minExgFloor === thresholds.minExgFloor &&
      p.config.minBlobAreaPx === thresholds.minBlobAreaPx &&
      Math.abs(p.config.cropAreaFracPct - thresholds.cropAreaFracPct) < 0.05 &&
      p.config.minConfidencePct === thresholds.minConfidencePct
  );

  const existingNameMatch = presetName.trim()
    ? presets.find((p) => p.name.toLowerCase() === presetName.trim().toLowerCase())
    : undefined;

  const handleSavePreset = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = presetName.trim();
      if (!trimmed) {
        setPresetFeedback({
          kind: 'error',
          text: 'Enter a configuration preset name before saving.',
        });
        return;
      }

      const { presets: nextPresets, saved, replaced } = upsertThresholdPreset(
        trimmed,
        thresholds,
        presetNotes
      );
      setPresets(nextPresets);
      setPresetName('');
      setPresetNotes('');
      setPresetFeedback({
        kind: 'success',
        text: replaced
          ? `Updated preset "${saved.name}" in local storage.`
          : `Saved preset "${saved.name}" to local storage.`,
      });
      onLogEvent(
        `[Calibration] ${replaced ? 'Updated' : 'Saved'} weed threshold preset "${saved.name}" (ExG≥${saved.config.minExgFloor}, Area≥${saved.config.minBlobAreaPx}px², Canopy=${saved.config.cropAreaFracPct.toFixed(1)}%, Conf≥${saved.config.minConfidencePct}%).`
      );
    },
    [presetName, presetNotes, thresholds, onLogEvent]
  );

  const handleApplyPreset = useCallback(
    (preset: ThresholdPreset) => {
      setThresholds({ ...preset.config });
      setPresetFeedback({
        kind: 'success',
        text: `Applied preset "${preset.name}" to live weed detection.`,
      });
      onLogEvent(
        `[Calibration] Applied preset "${preset.name}" (ExG≥${preset.config.minExgFloor}, Area≥${preset.config.minBlobAreaPx}px², Canopy=${preset.config.cropAreaFracPct.toFixed(1)}%, Conf≥${preset.config.minConfidencePct}%).`
      );
    },
    [onLogEvent]
  );

  const handleDeletePreset = useCallback(
    (preset: ThresholdPreset) => {
      const next = deleteThresholdPreset(preset.id);
      setPresets(next);
      setPresetFeedback({
        kind: 'success',
        text: `Deleted preset "${preset.name}" from local storage.`,
      });
      onLogEvent(`[Calibration] Deleted weed threshold preset "${preset.name}".`);
    },
    [onLogEvent]
  );

  const handleResetThresholds = useCallback(() => {
    setThresholds({ ...DEFAULT_WEED_THRESHOLDS });
    setPresetFeedback({
      kind: 'success',
      text: 'Restored default weed detection thresholds.',
    });
    onLogEvent('[Calibration] Restored default weed detection thresholds.');
  }, [onLogEvent]);

  const paramsRef = useRef({
    overlayMode,
    ndviFilterEnabled,
    ndviColormap,
    ndviStressCutoff,
    minExgFloor: thresholds.minExgFloor,
    minBlobAreaPx: thresholds.minBlobAreaPx,
    cropAreaFracPct: thresholds.cropAreaFracPct,
    minConfidencePct: thresholds.minConfidencePct,
    showTurnOverlay,
    turnDirection,
    turnRadiusM,
    rowSpacingM,
    forceTurnPreview,
    laserConfig,
    selectedClusterId,
    cropContext,
    speciesSafetyMarginPct,
    selectedSpeciesBlobId,
    strikeSweepActive,
    strikeCursor,
    estopActive,
  });
  useEffect(() => {
    paramsRef.current = {
      overlayMode,
      ndviFilterEnabled,
      ndviColormap,
      ndviStressCutoff,
      minExgFloor: thresholds.minExgFloor,
      minBlobAreaPx: thresholds.minBlobAreaPx,
      cropAreaFracPct: thresholds.cropAreaFracPct,
      minConfidencePct: thresholds.minConfidencePct,
      showTurnOverlay,
      turnDirection,
      turnRadiusM,
      rowSpacingM,
      forceTurnPreview,
      laserConfig,
      selectedClusterId,
      cropContext,
      speciesSafetyMarginPct,
      selectedSpeciesBlobId,
      strikeSweepActive,
      strikeCursor,
      estopActive,
    };
  }, [
    overlayMode,
    ndviFilterEnabled,
    ndviColormap,
    ndviStressCutoff,
    thresholds,
    showTurnOverlay,
    turnDirection,
    turnRadiusM,
    rowSpacingM,
    forceTurnPreview,
    laserConfig,
    selectedClusterId,
    cropContext,
    speciesSafetyMarginPct,
    selectedSpeciesBlobId,
    strikeSweepActive,
    strikeCursor,
    estopActive,
  ]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
      videoRef.current.removeAttribute('src');
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    imageRef.current = null;
  }, []);

  const startWebcam = useCallback(
    async (nextFacing?: 'environment' | 'user') => {
      stopStream();
      setCameraError(null);
      setSourceState('requesting');

      if (!navigator.mediaDevices?.getUserMedia) {
        setSourceState('error');
        setCameraError('Browser camera API (getUserMedia) unavailable. Upload a real image or video instead.');
        return;
      }

      const targetFacing = nextFacing ?? facingMode;
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 640 },
              height: { ideal: 360 },
            },
            audio: false,
          });
        } catch (constraintErr: unknown) {
          const errName = (constraintErr as { name?: string })?.name;
          if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          } else {
            throw constraintErr;
          }
        }
        streamRef.current = stream;

        if (!videoRef.current) {
          const vid = document.createElement('video');
          vid.playsInline = true;
          vid.muted = true;
          vid.autoplay = true;
          videoRef.current = vid;
        }
        const vid = videoRef.current;
        vid.srcObject = stream;
        await vid.play();

        const label = stream.getVideoTracks()[0]?.label || 'Live Webcam';
        setSourceName(label);
        setSourceState('webcam');
        onLogEvent(
          `[Weed Vision] Live webcam started (${label}) — ExG+Otsu CV & animated row-end turn trajectory overlay active.`
        );
      } catch (err: any) {
        const msg =
          err?.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow camera access or upload a real photo/video.'
            : err?.name === 'NotFoundError'
            ? 'No camera hardware found. Upload a real photo or video to run CV.'
            : `Camera error: ${err?.message || 'Unable to access stream'}`;
        setCameraError(msg);
        setSourceState('error');
        onLogEvent(`[Weed Vision] ${msg}`);
      }
    },
    [facingMode, stopStream, onLogEvent]
  );

  const handleStopCamera = useCallback(() => {
    stopStream();
    setSourceState('idle');
    setSourceName('No camera active');
    setBlobs([]);
    ndviGridRef.current = null;
    ndviProbePosRef.current = null;
    setNdviCursorProbe(null);
    setNdviSummary({
      meanNdvi: 0,
      cropCanopyNdvi: 0,
      healthyPct: 0,
      mildStressPct: 0,
      severeStressPct: 0,
      stressedCanopyCount: 0,
      overallStressStatus: 'Vigorous',
      blobAssessments: {},
    });
    setMetrics({
      fps: 0,
      processingMs: 0,
      otsuThreshold: thresholds.minExgFloor,
      greenCoveragePct: 0,
      distanceToFurrowEndM: 1.6,
      rowEndConfidence: 0,
      arcLengthM: 2.48,
      turnImminent: false,
    });
    onLogEvent('[Weed Vision] Stopped live camera feed.');
  }, [stopStream, thresholds.minExgFloor, onLogEvent]);

  const handleLoadFile = useCallback(
    (file: File) => {
      stopStream();
      setCameraError(null);
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;

      if (file.type.startsWith('video/')) {
        setSourceState('requesting');
        if (!videoRef.current) {
          const vid = document.createElement('video');
          vid.playsInline = true;
          vid.muted = true;
          vid.loop = true;
          videoRef.current = vid;
        }
        const vid = videoRef.current;
        vid.loop = true;
        vid.muted = true;
        vid.src = url;
        vid
          .play()
          .then(() => {
            setSourceName(file.name);
            setSourceState('media');
            onLogEvent(`[Weed Vision] Running real-time ExG blob segmentation on video: ${file.name}`);
          })
          .catch((e) => {
            setSourceState('error');
            setCameraError(`Could not play video: ${e?.message || 'unsupported format'}`);
          });
      } else if (file.type.startsWith('image/')) {
        setSourceState('requesting');
        const img = new Image();
        img.onload = () => {
          imageRef.current = img;
          setSourceName(file.name);
          setSourceState('media');
          onLogEvent(`[Weed Vision] Running ExG blob segmentation on image: ${file.name}`);
        };
        img.onerror = () => {
          setSourceState('error');
          setCameraError('Could not decode uploaded image.');
        };
        img.src = url;
      } else {
        setSourceState('error');
        setCameraError('Unsupported file type. Select a video or image.');
      }
    },
    [stopStream, onLogEvent]
  );

  const handleLoadSampleField = useCallback(
    (activateLaserMode = false) => {
      stopStream();
      setCameraError(null);
      setSourceState('requesting');
      const dataUrl = renderSampleWeedFieldDataUrl();
      if (!dataUrl) {
        setSourceState('error');
        setCameraError('Could not render sample field frame.');
        return;
      }
      const img = new Image();
      img.onload = () => {
        imageRef.current = img;
        setSourceName('Field Furrow Plate (960×540)');
        setSourceState('media');
        if (activateLaserMode) {
          setOverlayMode('laser');
        }
        onLogEvent(
          '[Weed Vision] Loaded agricultural furrow test plate into live ExG+Otsu CV & Selective Laser Targeting pipeline.'
        );
      };
      img.onerror = () => {
        setSourceState('error');
        setCameraError('Could not decode sample field plate.');
      };
      img.src = dataUrl;
    },
    [stopStream, onLogEvent]
  );

  // Stop laser beam sweep if E-Stop engages or source stops
  useEffect(() => {
    if (estopActive && strikeSweepActive) {
      setStrikeSweepActive(false);
    }
  }, [estopActive, strikeSweepActive]);

  // Step through detected invasive clusters & stems during a simulated beam sweep
  useEffect(() => {
    if (!strikeSweepActive || estopActive || laserSummary.clusters.length === 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setStrikeCursor((prev) => {
        const curCluster = laserSummary.clusters[prev.clusterIdx];
        if (!curCluster) {
          return { clusterIdx: 0, stemIdx: 0 };
        }
        if (prev.stemIdx + 1 < curCluster.stems.length) {
          return { clusterIdx: prev.clusterIdx, stemIdx: prev.stemIdx + 1 };
        }
        const nextClusterIdx = (prev.clusterIdx + 1) % laserSummary.clusters.length;
        return { clusterIdx: nextClusterIdx, stemIdx: 0 };
      });
    }, 340);
    return () => window.clearInterval(timer);
  }, [strikeSweepActive, estopActive, laserSummary.clusters]);

  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  // Real-time pixel CV loop
  useEffect(() => {
    if (mode !== 'vision' || (sourceState !== 'webcam' && sourceState !== 'media')) return;

    if (!workCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = PROC_W;
      c.height = PROC_H;
      workCanvasRef.current = c;
    }

    let rafId = 0;
    let frameCount = 0;
    let fpsStart = performance.now();
    let currentFps = 0;
    let lastUiSync = 0;
    let lastChartSync = 0;

    // Smooth EMA tracker for row centerline & furrow-end horizon to keep path projection fluid
    const smoothGeo = {
      initialized: false,
      centerBottomPx: PROC_W * 0.5,
      centerTopPx: PROC_W * 0.5,
      furrowEndYPx: PROC_H * 0.46,
      distanceToFurrowEndM: 1.4,
      rowEndConfidence: 0,
    };

    const tick = (now: number) => {
      const displayCanvas = canvasRef.current;
      const workCanvas = workCanvasRef.current;
      if (!displayCanvas || !workCanvas) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
      const dispCtx = displayCanvas.getContext('2d');
      if (!workCtx || !dispCtx) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      let hasFrame = false;
      const vid = videoRef.current;
      const img = imageRef.current;

      if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
        workCtx.drawImage(vid, 0, 0, PROC_W, PROC_H);
        hasFrame = true;
      } else if (img && img.complete && img.naturalWidth > 0) {
        workCtx.drawImage(img, 0, 0, PROC_W, PROC_H);
        hasFrame = true;
      }

      if (hasFrame) {
        const p = paramsRef.current;
        const frame = workCtx.getImageData(0, 0, PROC_W, PROC_H);
        const res = detectFoliageBlobsFromFrame(
          frame,
          p.minExgFloor,
          p.minBlobAreaPx,
          p.cropAreaFracPct / 100,
          p.minConfidencePct / 100
        );
        const { observation: rowObs } = detectCropRowFromFrame(frame, {
          rowWidthM: p.rowSpacingM,
          minExgFloor: p.minExgFloor,
        });

        const alpha = 0.25;
        if (!smoothGeo.initialized) {
          smoothGeo.centerBottomPx = rowObs.valid ? rowObs.centerBottomPx : PROC_W * 0.5;
          smoothGeo.centerTopPx = rowObs.valid ? rowObs.centerTopPx : PROC_W * 0.5;
          smoothGeo.furrowEndYPx = rowObs.furrowEndYPx;
          smoothGeo.distanceToFurrowEndM = rowObs.distanceToFurrowEndM;
          smoothGeo.rowEndConfidence = rowObs.rowEndConfidence;
          smoothGeo.initialized = true;
        } else {
          if (rowObs.valid) {
            smoothGeo.centerBottomPx =
              (1 - alpha) * smoothGeo.centerBottomPx + alpha * rowObs.centerBottomPx;
            smoothGeo.centerTopPx =
              (1 - alpha) * smoothGeo.centerTopPx + alpha * rowObs.centerTopPx;
          }
          smoothGeo.furrowEndYPx =
            (1 - alpha) * smoothGeo.furrowEndYPx + alpha * rowObs.furrowEndYPx;
          smoothGeo.distanceToFurrowEndM =
            (1 - alpha) * smoothGeo.distanceToFurrowEndM + alpha * rowObs.distanceToFurrowEndM;
          smoothGeo.rowEndConfidence =
            (1 - alpha) * smoothGeo.rowEndConfidence + alpha * rowObs.rowEndConfidence;
        }

        frameCount++;
        const dtFps = now - fpsStart;
        if (dtFps >= 500) {
          currentFps = (frameCount * 1000) / dtFps;
          frameCount = 0;
          fpsStart = now;
        }

        if (displayCanvas.width !== PROC_W || displayCanvas.height !== PROC_H) {
          displayCanvas.width = PROC_W;
          displayCanvas.height = PROC_H;
        }

        const ndviAnalysis = p.ndviFilterEnabled
          ? analyzeNdviStressFrame(frame, res.blobs, res.mask, p.ndviStressCutoff)
          : null;
        if (ndviAnalysis) {
          ndviGridRef.current = ndviAnalysis.ndviGrid;
        }

        // Draw frame / multi-spectral NDVI / ExG mask
        if (p.overlayMode === 'mask') {
          const out = dispCtx.createImageData(PROC_W, PROC_H);
          const dst = out.data;
          for (let i = 0; i < PROC_W * PROC_H; i++) {
            const o = i * 4;
            if (res.mask[i]) {
              dst[o] = 16;
              dst[o + 1] = 215;
              dst[o + 2] = 125;
              dst[o + 3] = 255;
            } else {
              dst[o] = 15;
              dst[o + 1] = 23;
              dst[o + 2] = 20;
              dst[o + 3] = 255;
            }
          }
          dispCtx.putImageData(out, 0, 0);
        } else if (ndviAnalysis) {
          renderNdviSpectralBase(dispCtx, frame, ndviAnalysis, p.ndviColormap);
        } else if (p.overlayMode === 'overlay' || p.overlayMode === 'laser') {
          const out = dispCtx.createImageData(PROC_W, PROC_H);
          const dst = out.data;
          dst.set(frame.data);
          for (let i = 0; i < PROC_W * PROC_H; i++) {
            if (res.mask[i]) {
              const o = i * 4;
              if (p.overlayMode === 'laser') {
                // Subtle thermal targeting tint on segmented foliage
                dst[o] = Math.min(255, Math.round(frame.data[o] * 0.78 + 18));
                dst[o + 1] = Math.min(255, Math.round(frame.data[o + 1] * 0.82 + 24));
                dst[o + 2] = Math.min(255, Math.round(frame.data[o + 2] * 0.72 + 8));
              } else {
                dst[o] = Math.min(255, Math.round(frame.data[o] * 0.62 + 8));
                dst[o + 1] = Math.min(255, Math.round(frame.data[o + 1] * 0.65 + 88));
                dst[o + 2] = Math.min(255, Math.round(frame.data[o + 2] * 0.62 + 40));
              }
            }
          }
          dispCtx.putImageData(out, 0, 0);
        } else {
          dispCtx.putImageData(frame, 0, 0);
        }

        const frameLaserSummary = analyzeInvasiveWeedClusters(
          res.blobs,
          res.mask,
          PROC_W,
          PROC_H,
          p.laserConfig
        );

        let arcLengthM = Number((Math.PI * p.turnRadiusM + 0.75).toFixed(2));
        let turnImminent = p.forceTurnPreview;

        // Draw animated predicted row-end turn trajectory path projection over real-time camera feed
        if (p.showTurnOverlay && p.overlayMode !== 'raw' && p.overlayMode !== 'laser') {
          const proj = drawTurnTrajectoryOverlay(dispCtx, {
            width: PROC_W,
            height: PROC_H,
            nowMs: now,
            turnDirection: p.turnDirection,
            turnRadiusM: p.turnRadiusM,
            rowSpacingM: p.rowSpacingM,
            centerBottomPx: smoothGeo.centerBottomPx,
            centerTopPx: smoothGeo.centerTopPx,
            furrowEndYPx: smoothGeo.furrowEndYPx,
            distanceToFurrowEndM: smoothGeo.distanceToFurrowEndM,
            rowEndConfidence: smoothGeo.rowEndConfidence,
            hasVisionLock: rowObs.valid,
            forceTurnAlertStyle: p.forceTurnPreview,
          });
          arcLengthM = proj.arcLengthM;
          turnImminent = proj.turnImminent;
        }

        if (p.overlayMode === 'laser') {
          drawLaserTargetingOverlay(dispCtx, {
            width: PROC_W,
            height: PROC_H,
            nowMs: now,
            summary: frameLaserSummary,
            selectedClusterId: p.selectedClusterId,
            strikeState: {
              active: p.strikeSweepActive,
              clusterIndex: p.strikeCursor.clusterIdx,
              stemIndex: p.strikeCursor.stemIdx,
              estopInhibited: p.estopActive,
            },
            fps: currentFps,
            processingMs: res.processingMs + rowObs.processingMs,
          });
        } else if (p.overlayMode !== 'raw') {
          const frameSpecies = classifyFrameSpecies(
            res.blobs,
            p.cropContext,
            p.speciesSafetyMarginPct
          );
          const speciesByBlobId = new Map(
            frameSpecies.classifications.map((c) => [c.blobId, c])
          );

          // Draw real detected connected-component bounding boxes & ground projections
          for (const b of res.blobs) {
            const bx = b.x * PROC_W;
            const by = b.y * PROC_H;
            const bw = b.width * PROC_W;
            const bh = b.height * PROC_H;
            const sp = speciesByBlobId.get(b.id);
            const isWeed = sp ? sp.topGuild === 'Weed' : b.classification === 'weed_candidate';
            const isAmbiguous = sp?.decision === 'AMBIGUOUS HOLD';
            const isSelectedSpecies = p.selectedSpeciesBlobId === b.id;
            const blobNdvi = ndviAnalysis?.blobAssessments[b.id];
            const isCropStressed = !isWeed && blobNdvi && blobNdvi.stressTier !== 'Healthy';

            dispCtx.strokeStyle = isSelectedSpecies
              ? '#FACC15'
              : isAmbiguous
              ? '#F59E0B'
              : isWeed
              ? '#F43F5E'
              : isCropStressed
              ? '#F59E0B'
              : '#10B981';
            dispCtx.lineWidth = isSelectedSpecies ? 2.6 : isCropStressed ? 2 : 1.75;
            dispCtx.strokeRect(bx, by, bw, bh);

            // Centroid crosshair
            const cx = b.centerX * PROC_W;
            const cy = b.centerY * PROC_H;
            dispCtx.beginPath();
            dispCtx.moveTo(cx - 4, cy);
            dispCtx.lineTo(cx + 4, cy);
            dispCtx.moveTo(cx, cy - 4);
            dispCtx.lineTo(cx, cy + 4);
            dispCtx.stroke();

            // Bounding box header tag with live multi-class species label (or NDVI stress reading)
            const tag = blobNdvi
              ? `#${b.id} ${sp ? sp.topShortLabel.toUpperCase() : isWeed ? 'WEED' : 'CROP'} NDVI ${blobNdvi.meanNdvi.toFixed(2)}${
                  isCropStressed ? ' · STRESS' : ''
                }`
              : sp
              ? `#${b.id} ${sp.topShortLabel} ${sp.topConfidencePct.toFixed(0)}%`
              : `#${b.id} ${isWeed ? 'WEED?' : 'CROP'} ${(b.confidence * 100).toFixed(0)}%`;
            dispCtx.font = '600 10px "IBM Plex Mono", monospace';
            const tw = dispCtx.measureText(tag).width + 8;
            const ly = Math.max(14, by);
            dispCtx.fillStyle = isAmbiguous
              ? 'rgba(217, 119, 6, 0.92)'
              : isWeed
              ? 'rgba(225, 29, 72, 0.88)'
              : isCropStressed
              ? 'rgba(217, 119, 6, 0.9)'
              : 'rgba(5, 150, 105, 0.88)';
            dispCtx.fillRect(bx, ly - 14, tw, 14);
            dispCtx.fillStyle = '#FFFFFF';
            dispCtx.fillText(tag, bx + 4, ly - 3);
          }

          // Top status bar
          dispCtx.fillStyle = 'rgba(15, 23, 42, 0.8)';
          dispCtx.fillRect(8, 8, PROC_W - 16, 20);
          dispCtx.fillStyle = ndviAnalysis ? '#67E8F9' : '#A7F3D0';
          dispCtx.font = '600 10px "IBM Plex Mono", monospace';
          dispCtx.fillText(
            ndviAnalysis
              ? `MULTI-SPECTRAL NDVI (${p.ndviColormap.toUpperCase()}) · ${currentFps.toFixed(0)} FPS · MEAN ${ndviAnalysis.meanNdvi.toFixed(2)} · STRESS ${ndviAnalysis.mildStressPct + ndviAnalysis.severeStressPct}%`
              : `LIVE ExG CV + TURN PATH AR · ${currentFps.toFixed(0)} FPS · ${(
                  res.processingMs + rowObs.processingMs
                ).toFixed(1)} ms · ${res.blobs.length} BLOBS`,
            14,
            21
          );
        }

        if (ndviAnalysis) {
          drawNdviSpectralScaleHud(
            dispCtx,
            PROC_W,
            PROC_H,
            p.ndviColormap,
            p.ndviStressCutoff
          );

          // Draw live cursor spectral crosshair when hovering canvas
          const probe = ndviProbePosRef.current;
          if (probe) {
            const px = Math.max(0, Math.min(PROC_W - 1, Math.round(probe.normX * PROC_W)));
            const py = Math.max(0, Math.min(PROC_H - 1, Math.round(probe.normY * PROC_H)));
            dispCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
            dispCtx.lineWidth = 1;
            dispCtx.beginPath();
            dispCtx.moveTo(px - 8, py);
            dispCtx.lineTo(px + 8, py);
            dispCtx.moveTo(px, py - 8);
            dispCtx.lineTo(px, py + 8);
            dispCtx.stroke();
            dispCtx.strokeRect(px - 3, py - 3, 6, 6);
          }
        }

        if (now - lastUiSync > 120) {
          lastUiSync = now;
          setBlobs(res.blobs);
          setLaserSummary(frameLaserSummary);
          if (ndviAnalysis) {
            setNdviSummary({
              meanNdvi: ndviAnalysis.meanNdvi,
              cropCanopyNdvi: ndviAnalysis.cropCanopyNdvi,
              healthyPct: ndviAnalysis.healthyPct,
              mildStressPct: ndviAnalysis.mildStressPct,
              severeStressPct: ndviAnalysis.severeStressPct,
              stressedCanopyCount: ndviAnalysis.stressedCanopyCount,
              overallStressStatus: ndviAnalysis.overallStressStatus,
              blobAssessments: ndviAnalysis.blobAssessments,
            });
          }
          setMetrics({
            fps: currentFps,
            processingMs: res.processingMs + rowObs.processingMs,
            otsuThreshold: res.otsuThreshold,
            greenCoveragePct: res.greenCoveragePct,
            distanceToFurrowEndM: smoothGeo.distanceToFurrowEndM,
            rowEndConfidence: smoothGeo.rowEndConfidence,
            arcLengthM,
            turnImminent,
          });
        }

        if (now - lastChartSync > 900) {
          lastChartSync = now;
          setLatencyHistory((prev) => {
            const next = [
              ...prev.slice(1),
              {
                time: 'Now',
                cvMs: Number((res.processingMs + rowObs.processingMs).toFixed(1)),
                blobs: res.blobs.length,
              },
            ];
            return next.map((row, idx) => ({
              ...row,
              time: idx === next.length - 1 ? 'Now' : `-${next.length - 1 - idx}s`,
            }));
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, sourceState]);

  const isLive = sourceState === 'webcam' || sourceState === 'media';
  const isLaserMode = overlayMode === 'laser';

  const speciesSummary = useMemo(
    () => classifyFrameSpecies(blobs, cropContext, speciesSafetyMarginPct),
    [blobs, cropContext, speciesSafetyMarginPct]
  );

  const speciesByBlobId = useMemo(
    () => new Map(speciesSummary.classifications.map((c) => [c.blobId, c])),
    [speciesSummary.classifications]
  );

  const handleCanvasTargetClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;

      if (isLaserMode && laserSummary.clusters.length > 0) {
        const hit = laserSummary.clusters.find(
          (c) =>
            nx >= c.bbox.x - 0.015 &&
            nx <= c.bbox.x + c.bbox.width + 0.015 &&
            ny >= c.bbox.y - 0.015 &&
            ny <= c.bbox.y + c.bbox.height + 0.015
        );

        if (hit) {
          setSelectedClusterId((prev) => (prev === hit.blobId ? null : hit.blobId));
          setSelectedSpeciesBlobId(hit.blobId);
          onLogEvent(
            `[Laser Targeting] Locked invasive cluster #${hit.priorityRank} (${hit.morphologyClass}, ${hit.estimatedStems} stems, ${hit.joulesPerStem.toFixed(1)} J/stem).`
          );
        } else {
          setSelectedClusterId(null);
        }
        return;
      }

      if (blobs.length > 0) {
        const hitBlob = blobs.find(
          (b) =>
            nx >= b.x - 0.015 &&
            nx <= b.x + b.width + 0.015 &&
            ny >= b.y - 0.015 &&
            ny <= b.y + b.height + 0.015
        );
        if (hitBlob) {
          setSelectedSpeciesBlobId(hitBlob.id);
        }
      }
    },
    [blobs, isLaserMode, laserSummary.clusters, onLogEvent]
  );

  const handleToggleNdviFilter = useCallback(() => {
    setNdviFilterEnabled((prev) => {
      const next = !prev;
      if (!next) {
        ndviProbePosRef.current = null;
        setNdviCursorProbe(null);
      }
      onLogEvent(
        next
          ? '[Vision Lab] Multi-spectral NDVI crop stress filter enabled.'
          : '[Vision Lab] Multi-spectral NDVI crop stress filter disabled.'
      );
      return next;
    });
  }, [onLogEvent]);

  const handleCanvasPointerMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!ndviFilterEnabled || !ndviGridRef.current) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      ndviProbePosRef.current = { normX, normY };

      const px = Math.max(0, Math.min(PROC_W - 1, Math.floor(normX * PROC_W)));
      const py = Math.max(0, Math.min(PROC_H - 1, Math.floor(normY * PROC_H)));
      const val = ndviGridRef.current[py * PROC_W + px] ?? 0;

      setNdviCursorProbe({
        normX,
        normY,
        ndvi: Number(val.toFixed(2)),
        label: classifyNdviStressLabel(val),
      });
    },
    [ndviFilterEnabled]
  );

  const handleCanvasPointerLeave = useCallback(() => {
    ndviProbePosRef.current = null;
    setNdviCursorProbe(null);
  }, []);

  const handleToggleLaserTargetingMode = useCallback(() => {
    setOverlayMode((prev) => {
      const next: CameraOverlayMode = prev === 'laser' ? 'overlay' : 'laser';
      onLogEvent(
        next === 'laser'
          ? '[Laser Targeting] Selective laser weeding targeting mode enabled.'
          : '[Laser Targeting] Returned to standard foliage bounding overlay.'
      );
      return next;
    });
  }, [onLogEvent]);

  if (mode === 'calibration') {
    const xMm = 0.421 * testU - 0.012 * testV + 120.5;
    const yMm = 0.015 * testU + 0.418 * testV + 85.2;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-emerald-900/10 pb-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Downward Camera Homography &amp; Dual-Camera Calibration
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Preserved <span className="font-mono text-emerald-800">Weed_Detection/src/calibration.py</span> integrated via{' '}
              <span className="font-mono text-emerald-800">ros2_ws/src/weeding_controller/weed_localizer.py</span>
            </p>
          </div>
          <div className="text-xs font-mono text-emerald-700 font-semibold">
            ● Calibrated · RMS Reprojection Error: 0.28 px
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white border border-emerald-900/10 rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">01. Intrinsic Camera Matrix</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              9x6 checkerboard calibration removes radial distortion on the downward detection camera (mounted at 500 mm height).
            </p>
            <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded p-3 font-mono text-xs text-slate-700 space-y-1 tabular-nums">
              <div>fx = 1245.80 px · fy = 1246.20 px</div>
              <div>cx = 640.00 px · cy = 360.00 px</div>
              <div>k1 = 0.084 · k2 = -0.192</div>
              <div>p1 = 0.001 · p2 = 0.002</div>
            </div>
          </div>

          <div className="bg-white border border-emerald-900/10 rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">02. Extrinsic Homography (H)</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              12 ArUco markers at known base_footprint offsets map downward camera pixels (u, v) into ground-plane millimeters.
            </p>
            <pre className="bg-[#F8FBF9] border border-emerald-900/10 rounded p-3 font-mono text-xs text-emerald-900 leading-relaxed tabular-nums">
{`H = [
  [ 0.421, -0.012, 120.5 ],
  [ 0.015,  0.418,  85.2 ],
  [ 0.000,  0.000,   1.0 ]
]`}
            </pre>
          </div>

          <div className="bg-white border border-emerald-900/10 rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">03. Interactive Pixel-to-Ground Solver</h3>
            <div className="space-y-2.5 text-xs">
              <div>
                <div className="flex justify-between font-mono text-slate-600">
                  <span>Pixel u (0..1280)</span>
                  <span className="text-emerald-700 font-semibold tabular-nums">{testU} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1280}
                  value={testU}
                  onChange={(e) => setTestU(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between font-mono text-slate-600">
                  <span>Pixel v (0..720)</span>
                  <span className="text-emerald-700 font-semibold tabular-nums">{testV} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={720}
                  value={testV}
                  onChange={(e) => setTestV(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
              <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded p-3 font-mono tabular-nums space-y-1">
                <div className="text-slate-500">Computed Ground Target (base_footprint)</div>
                <div className="text-base text-emerald-700 font-semibold">
                  X = {xMm.toFixed(1)} mm · Y = {yMm.toFixed(1)} mm
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 04. Weed Detection Threshold Configuration & Named Presets (LocalStorage) */}
        <div className="bg-white border border-emerald-900/10 rounded-lg p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-900/10 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  04. Weed Detection Threshold Presets
                </h3>
                {matchingPreset && (
                  <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-emerald-50 border border-emerald-300 text-emerald-800 rounded">
                    Active: {matchingPreset.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Save the active ExG + Otsu segmentation thresholds as named configuration profiles in browser{' '}
                <span className="font-mono text-emerald-800">localStorage</span>. Changes sync automatically with the Weed Vision pipeline.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetThresholds}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#F8FBF9] hover:bg-emerald-50 border border-emerald-900/15 text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
              <span>Reset Defaults</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Current Active Thresholds + Save Named Preset Form */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Current Weed Detection Thresholds
                  </span>
                  <span className="text-[11px] font-mono text-emerald-700">
                    Synced to Vision CV
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                    <span>ExG Green Floor (2G − R − B)</span>
                    <span className="text-emerald-700 font-semibold">{thresholds.minExgFloor}</span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={65}
                    value={thresholds.minExgFloor}
                    onChange={(e) => updateThreshold('minExgFloor', Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                    <span>Minimum Blob Area</span>
                    <span className="text-emerald-700 font-semibold">{thresholds.minBlobAreaPx} px²</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={300}
                    step={5}
                    value={thresholds.minBlobAreaPx}
                    onChange={(e) => updateThreshold('minBlobAreaPx', Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                    <span>Crop Canopy Area Cutoff</span>
                    <span className="text-emerald-700 font-semibold">
                      {thresholds.cropAreaFracPct.toFixed(1)}% frame
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={12.0}
                    step={0.5}
                    value={thresholds.cropAreaFracPct}
                    onChange={(e) => updateThreshold('cropAreaFracPct', Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                    <span>Minimum Detection Confidence</span>
                    <span className="text-emerald-700 font-semibold">{thresholds.minConfidencePct}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={95}
                    step={1}
                    value={thresholds.minConfidencePct}
                    onChange={(e) => updateThreshold('minConfidencePct', Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>
              </div>

              <form
                onSubmit={handleSavePreset}
                className="bg-white border border-emerald-900/15 rounded-md p-4 space-y-3"
              >
                <div className="text-xs font-semibold text-slate-900">
                  Save Current Thresholds as Named Preset
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="threshold-preset-name"
                    className="block text-[11px] font-mono text-slate-600"
                  >
                    Preset Name
                  </label>
                  <input
                    id="threshold-preset-name"
                    type="text"
                    value={presetName}
                    onChange={(e) => {
                      setPresetName(e.target.value);
                      if (presetFeedback?.kind === 'error') setPresetFeedback(null);
                    }}
                    placeholder="e.g. Overcast Morning Loam, Bright Noon Glare"
                    maxLength={48}
                    className="w-full px-3 py-2 text-xs rounded-md bg-[#F8FBF9] border border-emerald-900/15 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="threshold-preset-notes"
                    className="block text-[11px] font-mono text-slate-600"
                  >
                    Field / Lighting Notes (optional)
                  </label>
                  <input
                    id="threshold-preset-notes"
                    type="text"
                    value={presetNotes}
                    onChange={(e) => setPresetNotes(e.target.value)}
                    placeholder="e.g. Wet dark soil, 60 cm tomato furrows"
                    maxLength={80}
                    className="w-full px-3 py-2 text-xs rounded-md bg-[#F8FBF9] border border-emerald-900/15 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2 px-3 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {existingNameMatch ? `Update Preset "${existingNameMatch.name}"` : 'Save Preset to Local Storage'}
                  </span>
                </button>

                {presetFeedback && (
                  <div
                    className={`px-3 py-2 rounded text-xs font-mono border ${
                      presetFeedback.kind === 'error'
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {presetFeedback.text}
                  </div>
                )}
              </form>
            </div>

            {/* Right: Saved Presets List */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
                    Saved Presets (localStorage)
                  </h4>
                </div>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {presets.length} {presets.length === 1 ? 'preset' : 'presets'} stored
                </span>
              </div>

              {presets.length === 0 ? (
                <div className="flex-1 bg-[#F8FBF9] border border-dashed border-emerald-900/15 rounded-md p-8 flex flex-col items-center justify-center text-center gap-2">
                  <Save className="w-5 h-5 text-emerald-600/70" />
                  <div className="text-sm font-semibold text-slate-800">
                    No saved threshold presets yet
                  </div>
                  <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                    Adjust the weed detection sliders on the left—or tune them live in the Weed Vision tab—then give the profile a name to store it locally for quick field recall.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
                  {presets.map((preset) => {
                    const isActive = matchingPreset?.id === preset.id;
                    return (
                      <div
                        key={preset.id}
                        className={`rounded-md border p-3.5 transition-colors ${
                          isActive
                            ? 'bg-emerald-50/60 border-emerald-400'
                            : 'bg-[#F8FBF9] border-emerald-900/10 hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {preset.name}
                              </span>
                              {isActive && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-600 text-white">
                                  <CheckCircle2 className="w-3 h-3" />
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              Saved {preset.savedAt}
                              {preset.notes ? ` · ${preset.notes}` : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleApplyPreset(preset)}
                              disabled={isActive}
                              className={`px-2.5 py-1 text-xs font-semibold rounded border transition-colors ${
                                isActive
                                  ? 'bg-white border-emerald-200 text-emerald-700 cursor-default'
                                  : 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white cursor-pointer'
                              }`}
                            >
                              {isActive ? 'Loaded' : 'Load Preset'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePreset(preset)}
                              aria-label={`Delete preset ${preset.name}`}
                              title="Delete preset"
                              className="p-1.5 rounded border border-emerald-900/15 bg-white hover:bg-rose-50 hover:border-rose-300 text-slate-500 hover:text-rose-700 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-2.5 border-t border-emerald-900/10 text-[11px] font-mono tabular-nums">
                          <div className="bg-white border border-emerald-900/10 rounded px-2 py-1">
                            <div className="text-slate-400 text-[10px]">ExG Floor</div>
                            <div className="text-slate-900 font-semibold">{preset.config.minExgFloor}</div>
                          </div>
                          <div className="bg-white border border-emerald-900/10 rounded px-2 py-1">
                            <div className="text-slate-400 text-[10px]">Min Area</div>
                            <div className="text-slate-900 font-semibold">{preset.config.minBlobAreaPx} px²</div>
                          </div>
                          <div className="bg-white border border-emerald-900/10 rounded px-2 py-1">
                            <div className="text-slate-400 text-[10px]">Canopy Cutoff</div>
                            <div className="text-slate-900 font-semibold">
                              {preset.config.cropAreaFracPct.toFixed(1)}%
                            </div>
                          </div>
                          <div className="bg-white border border-emerald-900/10 rounded px-2 py-1">
                            <div className="text-slate-400 text-[10px]">Min Conf</div>
                            <div className="text-slate-900 font-semibold">
                              {preset.config.minConfidencePct}%
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadFile(f);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-center gap-2 border-b border-emerald-900/10 pb-3">
        <button
          onClick={() => setVisionSubTab('vision')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-all ${
            visionSubTab === 'vision'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
          }`}
        >
          Live Optical Weeding &amp; CV Pipeline
        </button>
        <button
          onClick={() => setVisionSubTab('hf-benchmark')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer ${
            visionSubTab === 'hf-benchmark'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          Hugging Face Vision Benchmark Suite
        </button>
      </div>

      {visionSubTab === 'hf-benchmark' ? (
        <HuggingFaceVisionBenchmarkPanel onLogEvent={onLogEvent} />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-emerald-900/10 pb-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                Real-Time Downward Camera Vision &amp; Selective Laser Targeting
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Live Browser CV (ExG = 2G − R − B + Otsu + Connected Components + Homography H) · Zero mock boxes
              </p>
            </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleNdviFilter}
            aria-pressed={ndviFilterEnabled}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              ndviFilterEnabled
                ? 'bg-cyan-700 hover:bg-cyan-800 border-cyan-700 text-white'
                : 'bg-cyan-50 hover:bg-cyan-100 border-cyan-300 text-cyan-950'
            }`}
          >
            <Contrast className="w-3.5 h-3.5 shrink-0" />
            <span>{ndviFilterEnabled ? 'NDVI Filter: ON' : 'Multi-Spectral NDVI'}</span>
          </button>
          <button
            type="button"
            onClick={handleToggleLaserTargetingMode}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              isLaserMode
                ? 'bg-rose-600 hover:bg-rose-700 border-rose-600 text-white'
                : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isLaserMode ? 'Laser Targeting: ON' : 'Selective Laser Mode'}
            </span>
          </button>
          {sourceState === 'webcam' ? (
            <button
              onClick={handleStopCamera}
              className="px-3.5 py-2 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CameraOff className="w-3.5 h-3.5 shrink-0" />
              <span>Stop Camera</span>
            </button>
          ) : (
            <button
              onClick={() => void startWebcam()}
              className="px-3.5 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>Start Live Camera</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleLoadSampleField(isLaserMode)}
            className="px-3 py-2 text-xs font-medium rounded-md bg-[#F8FBF9] hover:bg-emerald-50 border border-emerald-900/15 text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Load Sample Field</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 text-xs font-medium rounded-md bg-white hover:bg-emerald-50 border border-emerald-900/15 text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Upload Video / Photo</span>
          </button>
        </div>
      </div>

      {/* Real-Time Camera Viewport + Detected Blobs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-emerald-900/10 rounded-lg p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Live Camera Pixel Pipeline ({sourceName})
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleNdviFilter}
                aria-pressed={ndviFilterEnabled}
                className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  ndviFilterEnabled
                    ? 'bg-cyan-700 border-cyan-700 text-white font-semibold'
                    : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-cyan-400'
                }`}
              >
                <Contrast className="w-3 h-3 shrink-0" />
                <span>NDVI Filter</span>
              </button>
              {!isLaserMode && (
                <button
                  onClick={() => setShowTurnOverlay((v) => !v)}
                  className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                    showTurnOverlay
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800 font-semibold'
                      : 'bg-[#F8FBF9] border-slate-200 text-slate-500 hover:border-emerald-300'
                  }`}
                >
                  <Route className="w-3 h-3 text-emerald-600" />
                  <span>Turn Path AR</span>
                </button>
              )}
              {(['overlay', 'laser', 'mask', 'raw'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setOverlayMode(m)}
                  className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    overlayMode === m
                      ? m === 'laser'
                        ? 'bg-rose-600 border-rose-600 text-white font-semibold'
                        : 'bg-emerald-600 border-emerald-600 text-white font-semibold'
                      : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-emerald-300'
                  }`}
                >
                  {m === 'overlay'
                    ? 'Boxes + Mask'
                    : m === 'laser'
                    ? 'Laser Target'
                    : m === 'mask'
                    ? 'ExG Mask'
                    : 'Raw'}
                </button>
              ))}
              {sourceState === 'webcam' && (
                <button
                  onClick={() => {
                    const next = facingMode === 'environment' ? 'user' : 'environment';
                    setFacingMode(next);
                    void startWebcam(next);
                  }}
                  className="px-2 py-1 text-[11px] font-mono rounded border border-slate-200 bg-[#F8FBF9] text-slate-700 hover:bg-emerald-50 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 text-emerald-600" />
                  <span>{facingMode === 'environment' ? 'Rear' : 'Front'}</span>
                </button>
              )}
            </div>
          </div>

          {ndviFilterEnabled && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F8FBF9] border border-emerald-900/10 rounded-md px-3 py-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] text-slate-500 mr-1">Spectral LUT</span>
                {(
                  [
                    { id: 'spectral', label: 'NDVI Spectral' },
                    { id: 'stress_highlight', label: 'Stress Alert' },
                    { id: 'nir_pseudo', label: 'NIR False-Color' },
                  ] as const
                ).map((modeOpt) => (
                  <button
                    key={modeOpt.id}
                    type="button"
                    onClick={() => setNdviColormap(modeOpt.id)}
                    className={`px-2 py-1 rounded text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      ndviColormap === modeOpt.id
                        ? 'bg-cyan-700 text-white font-semibold'
                        : 'bg-white border border-slate-200 text-slate-600 hover:border-cyan-400'
                    }`}
                  >
                    {modeOpt.label}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 font-mono text-[11px] text-slate-600 tabular-nums">
                <span>Stress Cutoff</span>
                <input
                  type="range"
                  min={0.42}
                  max={0.72}
                  step={0.02}
                  value={ndviStressCutoff}
                  onChange={(e) => setNdviStressCutoff(Number(e.target.value))}
                  className="w-24 accent-cyan-700 cursor-pointer"
                />
                <span className="font-semibold text-amber-700 w-9 text-right">
                  {ndviStressCutoff.toFixed(2)}
                </span>
              </label>
            </div>
          )}

          <div className="relative aspect-video bg-[#F4F8F5] border border-emerald-900/15 rounded overflow-hidden flex items-center justify-center">
            <canvas
              ref={canvasRef}
              width={PROC_W}
              height={PROC_H}
              onClick={handleCanvasTargetClick}
              onMouseMove={handleCanvasPointerMove}
              onMouseLeave={handleCanvasPointerLeave}
              title={
                ndviFilterEnabled
                  ? 'Move cursor to probe pixel NDVI & crop stress tier'
                  : isLaserMode
                  ? 'Click any invasive weed cluster box to lock and inspect stem joule breakdown'
                  : undefined
              }
              className={`w-full h-full object-contain bg-[#141A17] ${
                ndviFilterEnabled || isLaserMode ? 'cursor-crosshair' : ''
              } ${isLive ? 'block' : 'hidden'}`}
            />

            {isLive && ndviFilterEnabled && ndviCursorProbe && (
              <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded bg-slate-950/90 border border-white/15 px-2.5 py-1 text-[11px] font-mono tabular-nums text-white">
                Probe ({Math.round(ndviCursorProbe.normX * PROC_W)}, {Math.round(ndviCursorProbe.normY * PROC_H)}) · NDVI{' '}
                <strong className="text-cyan-300">{ndviCursorProbe.ndvi.toFixed(2)}</strong> ·{' '}
                <span
                  className={
                    ndviCursorProbe.label === 'Severe Stress'
                      ? 'text-rose-300'
                      : ndviCursorProbe.label === 'Mild Stress'
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }
                >
                  {ndviCursorProbe.label}
                </span>
              </div>
            )}

            {sourceState === 'idle' && (
              <div className="p-6 text-center space-y-3 max-w-lg bg-[#F8FBF9]">
                <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
                  {isLaserMode ? (
                    <Zap className="w-5 h-5 text-rose-600" />
                  ) : (
                    <Camera className="w-5 h-5 text-emerald-700" />
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  {isLaserMode
                    ? 'Selective Laser Weeding Targeting Ready'
                    : 'Real-Time Vision & Animated Row-End Turn Projection Ready'}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Open your device camera, load the downward soil furrow test plate, or upload a field video/photo to detect invasive weed clusters and calculate Joules per stem.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    onClick={() => void startWebcam()}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Live Camera
                  </button>
                  <button
                    onClick={() => handleLoadSampleField(true)}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-700 text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Load Field Plate + Laser Target
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 text-xs font-medium rounded-md bg-white border border-emerald-900/15 text-slate-800 hover:bg-emerald-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Upload Video / Photo
                  </button>
                </div>
              </div>
            )}

            {sourceState === 'requesting' && (
              <div className="text-xs font-mono text-emerald-800">
                Initializing camera stream...
              </div>
            )}

            {sourceState === 'error' && (
              <div className="p-6 text-center space-y-3 max-w-md">
                <CameraOff className="w-7 h-7 text-rose-600 mx-auto" />
                <p className="text-xs font-mono text-rose-800">{cameraError}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={() => void startWebcam()}
                    className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 text-white cursor-pointer"
                  >
                    Retry Camera
                  </button>
                  <button
                    onClick={() => handleLoadSampleField(isLaserMode)}
                    className="px-3 py-1.5 text-xs font-semibold rounded bg-rose-600 text-white cursor-pointer"
                  >
                    Load Sample Field
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-medium rounded bg-white border border-emerald-900/15 text-slate-800 cursor-pointer"
                  >
                    Upload Video / Photo
                  </button>
                </div>
              </div>
            )}
          </div>

          {ndviFilterEnabled && (
            <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md px-3 py-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span>
                    Canopy NDVI:{' '}
                    <strong className="text-cyan-800 text-sm">
                      {isLive ? ndviSummary.cropCanopyNdvi.toFixed(2) : '—'}
                    </strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    Frame Mean:{' '}
                    <strong className="text-slate-800">
                      {isLive ? ndviSummary.meanNdvi.toFixed(2) : '—'}
                    </strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span
                    className={`font-semibold ${
                      !isLive
                        ? 'text-slate-500'
                        : ndviSummary.overallStressStatus === 'High Stress'
                        ? 'text-rose-700'
                        : ndviSummary.overallStressStatus === 'Mild Stress'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {!isLive
                      ? '○ Standby'
                      : ndviSummary.overallStressStatus === 'High Stress'
                      ? '✖ High Stress'
                      : ndviSummary.overallStressStatus === 'Mild Stress'
                      ? '▲ Mild Stress'
                      : '● Vigorous'}
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-600">
                  Stressed Canopy:{' '}
                  <strong className={ndviSummary.stressedCanopyCount > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                    {ndviSummary.stressedCanopyCount}
                  </strong>
                </span>
              </div>

              <div className="space-y-1">
                <div className="h-2 w-full rounded bg-slate-200 overflow-hidden flex">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-150"
                    style={{ width: `${isLive ? ndviSummary.healthyPct : 0}%` }}
                  />
                  <div
                    className="h-full bg-amber-400 transition-[width] duration-150"
                    style={{ width: `${isLive ? ndviSummary.mildStressPct : 0}%` }}
                  />
                  <div
                    className="h-full bg-rose-500 transition-[width] duration-150"
                    style={{ width: `${isLive ? ndviSummary.severeStressPct : 0}%` }}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600">
                  <span className="text-emerald-700">
                    Healthy {isLive ? `${ndviSummary.healthyPct}%` : '—'}
                  </span>
                  <span className="text-amber-700">
                    Mild Stress {isLive ? `${ndviSummary.mildStressPct}%` : '—'}
                  </span>
                  <span className="text-rose-700">
                    Severe Stress {isLive ? `${ndviSummary.severeStressPct}%` : '—'}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-between gap-2 text-xs font-mono text-slate-600 tabular-nums">
            <span>
              FPS: <strong className="text-emerald-700">{metrics.fps.toFixed(0)}</strong> · Frame CV:{' '}
              <strong className="text-slate-900">{metrics.processingMs.toFixed(1)} ms</strong> · Otsu ≥{' '}
              {metrics.otsuThreshold}
            </span>
            {isLaserMode ? (
              <span>
                Invasive Locks:{' '}
                <strong className="text-rose-700">{laserSummary.totalClusters}</strong> · Stems:{' '}
                <strong className="text-slate-900">{laserSummary.totalStems}</strong> · Avg Dose:{' '}
                <strong className="text-amber-700">
                  {laserSummary.avgJoulesPerStem.toFixed(1)} J/stem
                </strong>
              </span>
            ) : (
              <span>
                Furrow End:{' '}
                <strong className={metrics.turnImminent ? 'text-amber-700' : 'text-emerald-700'}>
                  {isLive ? `${metrics.distanceToFurrowEndM.toFixed(2)} m` : '—'}
                </strong>{' '}
                · Canopy: <strong className="text-emerald-700">{metrics.greenCoveragePct.toFixed(1)}%</strong>
              </span>
            )}
          </div>
        </div>

        {/* Live CV Threshold Controls, Row-End Turn Trajectory Controls & Detected Blobs */}
        <div className="lg:col-span-5 bg-white border border-emerald-900/10 rounded-lg p-4 flex flex-col gap-4">
          {/* Predicted Turn Trajectory Overlay Controls */}
          <div className="space-y-2.5 pb-3 border-b border-emerald-900/10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Route className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Row-End Turn Path Projection
                </h3>
              </div>
              <span
                className={`text-[11px] font-mono font-semibold ${
                  !showTurnOverlay
                    ? 'text-slate-400'
                    : metrics.turnImminent
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {!showTurnOverlay
                  ? '○ OFF'
                  : metrics.turnImminent
                  ? '▲ TURN IMMINENT'
                  : '● AR ACTIVE'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => setTurnDirection('right')}
                className={`py-1.5 px-2 text-xs font-medium rounded border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  turnDirection === 'right'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                    : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-emerald-300'
                }`}
              >
                <CornerDownRight className="w-3.5 h-3.5 text-emerald-600" />
                <span>Right U-Turn</span>
              </button>
              <button
                onClick={() => setTurnDirection('left')}
                className={`py-1.5 px-2 text-xs font-medium rounded border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  turnDirection === 'left'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                    : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-emerald-300'
                }`}
              >
                <CornerDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                <span>Left U-Turn</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                  <span>Turn Radius</span>
                  <span className="text-emerald-700 font-semibold">{turnRadiusM.toFixed(2)} m</span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={0.9}
                  step={0.05}
                  value={turnRadiusM}
                  onChange={(e) => setTurnRadiusM(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                  <span>Row Spacing</span>
                  <span className="text-emerald-700 font-semibold">
                    {Math.round(rowSpacingM * 100)} cm
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={0.8}
                  step={0.05}
                  value={rowSpacingM}
                  onChange={(e) => setRowSpacingM(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 bg-[#F8FBF9] border border-emerald-900/10 rounded px-2.5 py-1.5 text-[11px] font-mono tabular-nums">
              <span className="text-slate-600">
                Arc: <strong className="text-slate-900">{metrics.arcLengthM.toFixed(2)} m</strong> ·
                End Conf:{' '}
                <strong className="text-emerald-700">
                  {Math.round(metrics.rowEndConfidence * 100)}%
                </strong>
              </span>
              <button
                onClick={() => setForceTurnPreview((v) => !v)}
                className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer transition-colors ${
                  forceTurnPreview
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-emerald-900/15 text-slate-600 hover:text-emerald-800'
                }`}
              >
                {forceTurnPreview ? 'Alert Style: ON' : 'Preview Turn Alert'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-semibold text-slate-900">Real-Time Segmentation Tuning</h3>
              </div>
              {matchingPreset && (
                <span className="text-[11px] font-mono text-emerald-700 font-semibold truncate max-w-[160px]">
                  Preset: {matchingPreset.name}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                  <span>ExG Floor</span>
                  <span className="text-emerald-700 font-semibold">{thresholds.minExgFloor}</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={65}
                  value={thresholds.minExgFloor}
                  onChange={(e) => updateThreshold('minExgFloor', Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                  <span>Min Blob Area</span>
                  <span className="text-emerald-700 font-semibold">{thresholds.minBlobAreaPx} px²</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={300}
                  step={5}
                  value={thresholds.minBlobAreaPx}
                  onChange={(e) => updateThreshold('minBlobAreaPx', Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                  <span>Canopy Cutoff</span>
                  <span className="text-emerald-700 font-semibold">
                    {thresholds.cropAreaFracPct.toFixed(1)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={1.5}
                  max={12.0}
                  step={0.5}
                  value={thresholds.cropAreaFracPct}
                  onChange={(e) => updateThreshold('cropAreaFracPct', Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                  <span>Min Confidence</span>
                  <span className="text-emerald-700 font-semibold">{thresholds.minConfidencePct}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={1}
                  value={thresholds.minConfidencePct}
                  onChange={(e) => updateThreshold('minConfidencePct', Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-emerald-900/10 space-y-2.5 flex-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-semibold text-slate-900">Live Localized Blobs</h3>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {blobs.length} detected
              </span>
            </div>

            {blobs.length === 0 ? (
              <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded p-4 text-xs font-mono text-slate-500 text-center">
                {isLive
                  ? 'No green vegetation clusters above ExG threshold in current frame.'
                  : 'Start live camera or upload an image/video to detect real foliage targets.'}
              </div>
            ) : (
              <div className="space-y-2 max-h-[245px] overflow-y-auto pr-1">
                {blobs.map((b) => {
                  const sp = speciesByBlobId.get(b.id);
                  const isWeed = sp ? sp.topGuild === 'Weed' : b.classification === 'weed_candidate';
                  const isSelected = selectedSpeciesBlobId === b.id;
                  const blobNdvi = ndviFilterEnabled
                    ? ndviSummary.blobAssessments[b.id]
                    : undefined;
                  return (
                    <button
                      type="button"
                      key={b.id}
                      onClick={() => setSelectedSpeciesBlobId(b.id)}
                      className={`w-full text-left border rounded p-2.5 flex items-center justify-between gap-2 text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#EAF5EE] border-emerald-500'
                          : 'bg-[#F8FBF9] border-emerald-900/10 hover:border-emerald-300'
                      }`}
                    >
                      <div>
                        <div className={isWeed ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                          #{b.id} {sp ? sp.topLabel : isWeed ? 'weed_candidate' : 'crop_canopy'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {sp ? `${sp.topGuild} · ${sp.decision} · ` : ''}
                          H: ({b.groundMm[0].toFixed(0)}, {b.groundMm[1].toFixed(0)}) mm
                        </div>
                      </div>
                      <div className="text-right text-[11px] text-slate-600">
                        {blobNdvi ? (
                          <>
                            <div
                              className={
                                blobNdvi.stressTier === 'Severe Stress'
                                  ? 'text-rose-700 font-semibold flex items-center justify-end gap-1'
                                  : blobNdvi.stressTier === 'Mild Stress'
                                  ? 'text-amber-700 font-semibold flex items-center justify-end gap-1'
                                  : 'text-emerald-700 font-semibold'
                              }
                            >
                              {blobNdvi.stressTier === 'Severe Stress' && (
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                              )}
                              <span>
                                NDVI {blobNdvi.meanNdvi.toFixed(2)} · {blobNdvi.stressTier}
                              </span>
                            </div>
                            <div className="text-slate-400">
                              {blobNdvi.chlorosisPct}% stressed · {b.pixelArea} px²
                            </div>
                          </>
                        ) : (
                          <>
                            <div className={isWeed ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                              {sp ? `${sp.topConfidencePct.toFixed(1)}%` : `${(b.confidence * 100).toFixed(0)}%`} conf
                            </div>
                            <div className="text-slate-400">{b.pixelArea} px²</div>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            {estopActive && (
              <div className="text-[11px] font-mono text-rose-700">
                Hardware E-Stop engaged — treatment hook inhibited.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Class Weed vs. Crop Species Classifier Breakdown */}
      <SpeciesClassifierBreakdownPanel
        blobs={blobs}
        summary={speciesSummary}
        isLive={isLive}
        cropContext={cropContext}
        onChangeCropContext={setCropContext}
        safetyMarginPct={speciesSafetyMarginPct}
        onChangeSafetyMarginPct={setSpeciesSafetyMarginPct}
        selectedBlobId={selectedSpeciesBlobId}
        onSelectBlob={(id) => setSelectedSpeciesBlobId(id)}
        onLoadSampleField={() => handleLoadSampleField(false)}
      />

      {/* Selective Laser Weeding Targeting & Joules/Stem Estimator Panel */}
      <div className="bg-white border border-emerald-900/10 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900/10 pb-3.5">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Selective Laser Weeding Targeting &amp; Joule-per-Stem Estimator
              </h3>
              <span
                className={`text-[11px] font-mono font-semibold ${
                  isLaserMode ? 'text-rose-700' : 'text-slate-500'
                }`}
              >
                {isLaserMode ? '● TARGETING OVERLAY ACTIVE' : '○ OVERLAY STANDBY'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Isolates invasive weed clusters outside crop exclusion zones, maps stem reticles to homography H ground coordinates, and calculates thermal ablation energy (J/stem) and galvo dwell time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isLaserMode && (
              <button
                type="button"
                onClick={() => setOverlayMode('laser')}
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Activate Laser Overlay</span>
              </button>
            )}
            <button
              type="button"
              disabled={estopActive || laserSummary.totalClusters === 0}
              onClick={() => {
                if (estopActive) return;
                if (overlayMode !== 'laser') {
                  setOverlayMode('laser');
                }
                setStrikeCursor({ clusterIdx: 0, stemIdx: 0 });
                setStrikeSweepActive((v) => !v);
                onLogEvent(
                  strikeSweepActive
                    ? '[Laser Targeting] Stopped optical laser strike sweep simulation.'
                    : `[Laser Targeting] Started optical strike sweep across ${laserSummary.totalClusters} invasive clusters (${laserSummary.totalFrameJoules.toFixed(1)} J total).`
                );
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                estopActive || laserSummary.totalClusters === 0
                  ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                  : strikeSweepActive
                  ? 'bg-slate-900 border-slate-900 text-white cursor-pointer'
                  : 'bg-[#F8FBF9] hover:bg-rose-50 border-rose-300 text-rose-800 cursor-pointer'
              }`}
            >
              {strikeSweepActive ? (
                <>
                  <Square className="w-3 h-3" />
                  <span>Stop Beam Sweep</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" />
                  <span>Simulate Beam Sweep</span>
                </>
              )}
            </button>
          </div>
        </div>

        {estopActive && (
          <div className="bg-rose-50 border border-rose-200 rounded-md px-3 py-2 flex items-center gap-2 text-xs font-mono text-rose-800">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              HARDWARE E-STOP ACTIVE — Laser emission and optical sweep simulation are hardware-inhibited. Bounding-box acquisition remains operational.
            </span>
          </div>
        )}

        {/* 4-KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-3">
            <div className="text-[11px] font-mono uppercase tracking-wide text-slate-500">
              Invasive Clusters
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-xl font-bold text-rose-700">
                {laserSummary.totalClusters}
              </span>
              <span className="text-xs text-slate-500">
                locks · {laserSummary.cropSafeZones.length} crop safe
              </span>
            </div>
          </div>

          <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-3">
            <div className="text-[11px] font-mono uppercase tracking-wide text-slate-500">
              Localized Stems
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-xl font-bold text-slate-900">
                {laserSummary.totalStems}
              </span>
              <span className="text-xs text-slate-500">
                stems · {laserSummary.scanPathDistanceMm} mm slew
              </span>
            </div>
          </div>

          <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-3">
            <div className="text-[11px] font-mono uppercase tracking-wide text-slate-500">
              Est. Energy / Stem
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-xl font-bold text-amber-700">
                {laserSummary.totalStems > 0 ? laserSummary.avgJoulesPerStem.toFixed(1) : '—'}
              </span>
              <span className="text-xs text-slate-500">
                J/stem{' '}
                {laserSummary.totalStems > 0
                  ? `(${laserSummary.minJoulesPerStem.toFixed(0)}–${laserSummary.maxJoulesPerStem.toFixed(0)})`
                  : ''}
              </span>
            </div>
          </div>

          <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-3">
            <div className="text-[11px] font-mono uppercase tracking-wide text-slate-500">
              Total Frame Dose
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-xl font-bold text-emerald-700">
                {laserSummary.totalStems > 0 ? laserSummary.totalFrameJoules.toFixed(1) : '—'}
              </span>
              <span className="text-xs text-slate-500">
                J ({laserSummary.totalDwellMs} ms @ {laserConfig.diodePowerW}W)
              </span>
            </div>
          </div>
        </div>

        {/* Optics Configuration + Prioritized Cluster Targeting Manifest */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Laser Optics & Species Calibration */}
          <div className="lg:col-span-4 bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Laser Rig &amp; Meristem Physics
              </span>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {laserSummary.totalEnergyWh.toFixed(4)} Wh/frame
              </span>
            </div>

            <div className="space-y-1 text-xs">
              <label
                htmlFor="laser-species-select"
                className="block font-mono text-slate-600"
              >
                Target Weed Species Profile
              </label>
              <select
                id="laser-species-select"
                value={laserConfig.speciesProfile}
                onChange={(e) =>
                  setLaserConfig((prev) => ({
                    ...prev,
                    speciesProfile: e.target.value as WeedSpeciesProfile,
                  }))
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded bg-white border border-emerald-900/15 text-slate-900 focus:outline-none focus:border-emerald-500"
              >
                <option value="seedling_soft">{getSpeciesProfileLabel('seedling_soft')}</option>
                <option value="broadleaf_mature">{getSpeciesProfileLabel('broadleaf_mature')}</option>
                <option value="fibrous_invasive">{getSpeciesProfileLabel('fibrous_invasive')}</option>
              </select>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                <span>Diode Optical Power</span>
                <span className="text-rose-700 font-semibold">{laserConfig.diodePowerW} W</span>
              </div>
              <input
                type="range"
                min={25}
                max={150}
                step={1}
                value={laserConfig.diodePowerW}
                onChange={(e) =>
                  setLaserConfig((prev) => ({ ...prev, diodePowerW: Number(e.target.value) }))
                }
                className="w-full accent-rose-600 cursor-pointer"
              />
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                <span>Focused Beam Spot Ø</span>
                <span className="text-slate-900 font-semibold">
                  {laserConfig.beamSpotMm.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={1.5}
                max={6.0}
                step={0.1}
                value={laserConfig.beamSpotMm}
                onChange={(e) =>
                  setLaserConfig((prev) => ({ ...prev, beamSpotMm: Number(e.target.value) }))
                }
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between font-mono text-slate-600 tabular-nums">
                <span>Thermal Overdose Margin</span>
                <span className="text-slate-900 font-semibold">
                  {laserConfig.thermalSafetyFactor.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={1.0}
                max={1.5}
                step={0.05}
                value={laserConfig.thermalSafetyFactor}
                onChange={(e) =>
                  setLaserConfig((prev) => ({
                    ...prev,
                    thermalSafetyFactor: Number(e.target.value),
                  }))
                }
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>
          </div>

          {/* Right: Prioritized Invasive Weed Cluster Manifest */}
          <div className="lg:col-span-8 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                Prioritized Invasive Weed Cluster Queue (Nearest-Neighbor Scan Order)
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                Click any row or canvas box to lock target
              </span>
            </div>

            {laserSummary.clusters.length === 0 ? (
              <div className="flex-1 bg-[#F8FBF9] border border-dashed border-emerald-900/15 rounded-md p-6 flex flex-col items-center justify-center text-center gap-2">
                <Crosshair className="w-5 h-5 text-slate-400" />
                <div className="text-xs font-semibold text-slate-800">
                  {isLive
                    ? 'No invasive weed clusters isolated outside crop canopy threshold'
                    : 'No active camera or field frame'}
                </div>
                <p className="text-[11px] text-slate-500 max-w-md">
                  {isLive
                    ? 'Adjust Canopy Cutoff or ExG Floor above if small weed clusters are currently filtered.'
                    : 'Click "Load Field Plate + Laser Target" or start your camera to compute live invasive weed cluster bounding boxes and Joules per stem.'}
                </p>
              </div>
            ) : (
              <div className="border border-emerald-900/10 rounded-md overflow-x-auto max-h-[275px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead className="bg-[#F8FBF9] border-b border-emerald-900/10 text-[11px] text-slate-500 sticky top-0">
                    <tr>
                      <th className="py-2 px-2.5 font-semibold">Order</th>
                      <th className="py-2 px-2.5 font-semibold">Morphology</th>
                      <th className="py-2 px-2.5 font-semibold">Ground (X, Y)</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Area</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Stems</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Stem Ø</th>
                      <th className="py-2 px-2.5 font-semibold text-right">J / Stem</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Pulse</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-900/10">
                    {laserSummary.clusters.map((cluster, idx) => {
                      const isLocked = selectedClusterId === cluster.blobId;
                      const isCurrentlyStriking =
                        strikeSweepActive &&
                        !estopActive &&
                        strikeCursor.clusterIdx === idx;

                      return (
                        <tr
                          key={cluster.blobId}
                          onClick={() =>
                            setSelectedClusterId((prev) =>
                              prev === cluster.blobId ? null : cluster.blobId
                            )
                          }
                          className={`cursor-pointer transition-colors ${
                            isCurrentlyStriking
                              ? 'bg-rose-100/80'
                              : isLocked
                              ? 'bg-amber-50'
                              : 'bg-white hover:bg-[#F8FBF9]'
                          }`}
                        >
                          <td className="py-2 px-2.5 font-semibold text-rose-700 whitespace-nowrap">
                            #{cluster.priorityRank}
                            {isLocked ? ' ★' : ''}
                            {isCurrentlyStriking ? ' ⚡' : ''}
                          </td>
                          <td className="py-2 px-2.5 text-slate-800 whitespace-nowrap">
                            {cluster.morphologyClass}
                          </td>
                          <td className="py-2 px-2.5 text-slate-600 whitespace-nowrap">
                            ({cluster.groundMm[0].toFixed(0)}, {cluster.groundMm[1].toFixed(0)}) mm
                          </td>
                          <td className="py-2 px-2.5 text-right text-slate-600 whitespace-nowrap">
                            {cluster.groundAreaMm2} mm²
                          </td>
                          <td className="py-2 px-2.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                            {cluster.estimatedStems}
                          </td>
                          <td className="py-2 px-2.5 text-right text-slate-600 whitespace-nowrap">
                            {cluster.avgStemDiameterMm.toFixed(1)} mm
                          </td>
                          <td className="py-2 px-2.5 text-right font-bold text-amber-700 whitespace-nowrap">
                            {cluster.joulesPerStem.toFixed(1)} J
                          </td>
                          <td className="py-2 px-2.5 text-right text-slate-700 whitespace-nowrap">
                            {cluster.pulseMsPerStem} ms
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Real Measured CV Frame Processing Latency Chart */}
      <div className="bg-white border border-emerald-900/10 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Measured Browser CV Processing Time (ms / frame)
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-500">
            Actual performance.now() timing on live pixels
          </span>
        </div>
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={latencyHistory} margin={{ top: 5, right: 16, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" />
              <XAxis dataKey="time" stroke="#64748B" fontSize={11} tickLine={false} />
              <YAxis stroke="#64748B" fontSize={11} tickLine={false} unit="ms" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#CBD5E1',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontFamily: 'IBM Plex Mono, monospace',
                  color: '#0F172A',
                }}
              />
              <Line
                type="monotone"
                dataKey="cvMs"
                name="ExG + Otsu + BFS (ms)"
                stroke="#059669"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
        </>
      )}
    </div>
  );
};

