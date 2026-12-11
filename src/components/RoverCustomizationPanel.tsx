import React from 'react';
import { Check, Palette, Radar, RotateCcw, X, Zap } from 'lucide-react';
import {
  CHASSIS_SKIN_PRESETS,
  getChassisSkinPreset,
  getLaserColorPreset,
  getLidarMountPreset,
  LASER_COLOR_PRESETS,
  LIDAR_MOUNT_PRESETS,
  SimulationRoverCustomization,
} from '../game/roverCustomization';
import { TreatmentToolType } from '../game/types';

interface RoverCustomizationPanelProps {
  open: boolean;
  customization: SimulationRoverCustomization;
  activeTool: TreatmentToolType;
  laserModuleInstalled: boolean;
  laserPreviewActive: boolean;
  onChangeCustomization: (next: SimulationRoverCustomization) => void;
  onSelectLaserTool: () => void;
  onTriggerLaserPreview: () => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export const RoverCustomizationPanel: React.FC<RoverCustomizationPanelProps> = ({
  open,
  customization,
  activeTool,
  laserModuleInstalled,
  laserPreviewActive,
  onChangeCustomization,
  onSelectLaserTool,
  onTriggerLaserPreview,
  onResetDefaults,
  onClose,
}) => {
  if (!open) return null;

  const currentSkin = getChassisSkinPreset(customization.chassisSkin);
  const currentLidar = getLidarMountPreset(customization.lidarMount);
  const currentLaser = getLaserColorPreset(customization.laserColor);

  return (
    <aside
      aria-label="Simulation Lab Rover Customization"
      className="absolute top-16 right-4 z-20 w-[min(372px,calc(100vw-2rem))] max-h-[calc(100%-132px)] flex flex-col rounded-xl border border-white/15 bg-[#111917]/95 text-white shadow-2xl pointer-events-auto overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Palette className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">Rover Customization</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
            {currentSkin.name} · {currentLidar.name} · {currentLaser.wavelengthLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customization panel"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
        {/* 1. Rover Chassis Skins */}
        <section aria-labelledby="custom-skin-heading" className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 id="custom-skin-heading" className="text-xs font-semibold text-slate-100">
              Chassis Skin
            </h3>
            <span className="text-[11px] text-slate-400 truncate">{currentSkin.finishSpec}</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {CHASSIS_SKIN_PRESETS.map((skin) => {
              const selected = customization.chassisSkin === skin.id;
              return (
                <button
                  key={skin.id}
                  type="button"
                  onClick={() =>
                    onChangeCustomization({
                      ...customization,
                      chassisSkin: skin.id,
                    })
                  }
                  aria-pressed={selected}
                  className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-emerald-400/75 bg-emerald-500/16 text-white'
                      : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:border-white/25'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-5 h-5 rounded-md border border-white/25 shrink-0 relative overflow-hidden"
                    style={{ backgroundColor: skin.swatchCss }}
                  >
                    <span
                      className="absolute inset-x-0 bottom-0 h-1.5"
                      style={{ backgroundColor: skin.accentCss }}
                    />
                  </span>
                  <span className="min-w-0 flex-1 text-xs font-medium truncate">
                    {skin.name}
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. LiDAR Sensor Mounts */}
        <section
          aria-labelledby="custom-lidar-heading"
          className="pt-3 border-t border-white/10 space-y-2"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3
              id="custom-lidar-heading"
              className="text-xs font-semibold text-slate-100 flex items-center gap-1.5"
            >
              <Radar className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>LiDAR Sensor Mount</span>
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {currentLidar.elevationMm} mm · {currentLidar.fovLabel}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {LIDAR_MOUNT_PRESETS.map((mount) => {
              const selected = customization.lidarMount === mount.id;
              return (
                <button
                  key={mount.id}
                  type="button"
                  onClick={() =>
                    onChangeCustomization({
                      ...customization,
                      lidarMount: mount.id,
                    })
                  }
                  aria-pressed={selected}
                  className={`flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-sky-400/75 bg-sky-500/16 text-white'
                      : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">{mount.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">{mount.mountSpec}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      +{mount.elevationMm} mm
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. High-Precision Laser Color Configurations */}
        <section
          aria-labelledby="custom-laser-heading"
          className="pt-3 border-t border-white/10 space-y-2.5"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3
              id="custom-laser-heading"
              className="text-xs font-semibold text-slate-100 flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Precision Laser Configuration</span>
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {currentLaser.wavelengthLabel} · {currentLaser.powerClass}
            </span>
          </div>

          <div className="space-y-1.5">
            {LASER_COLOR_PRESETS.map((preset) => {
              const selected = customization.laserColor === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onChangeCustomization({
                      ...customization,
                      laserColor: preset.id,
                    });
                    if (activeTool !== 'laser') {
                      onSelectLaserTool();
                    }
                  }}
                  aria-pressed={selected}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-white/45 bg-white/12 text-white'
                      : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/40"
                      style={{
                        backgroundColor: preset.swatchCss,
                        boxShadow: selected ? `0 0 10px ${preset.swatchCss}` : undefined,
                      }}
                    />
                    <span className="text-xs font-medium truncate">{preset.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums text-slate-300">
                    <span>{preset.wavelengthLabel}</span>
                    <span className="opacity-45">·</span>
                    <span className="text-slate-400">{preset.powerClass}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
            <span>
              Active attachment:{' '}
              <strong className="text-slate-200 font-medium capitalize">{activeTool}</strong>
            </span>
            {activeTool !== 'laser' && (
              <button
                type="button"
                onClick={onSelectLaserTool}
                className="text-xs font-medium text-emerald-300 hover:text-emerald-200 cursor-pointer whitespace-nowrap"
              >
                Switch to Laser
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-white/10 bg-[#0d1412] shrink-0">
        <button
          type="button"
          onClick={onTriggerLaserPreview}
          disabled={!laserModuleInstalled}
          title={
            laserModuleInstalled
              ? 'Equip diode laser and fire a brief calibration test pulse'
              : 'Install Step 9 (Attachment Tool) in Workshop to test laser beam'
          }
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap ${
            laserPreviewActive
              ? 'bg-amber-500 text-slate-950'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>{laserPreviewActive ? 'Firing Pulse…' : 'Test Laser Pulse'}</span>
        </button>

        <button
          type="button"
          onClick={onResetDefaults}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>
    </aside>
  );
};
