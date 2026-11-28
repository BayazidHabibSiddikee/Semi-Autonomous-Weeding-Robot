import React, { useEffect, useMemo, useState } from 'react';
import {
  CloudDrizzle,
  CloudSun,
  Droplets,
  Gauge,
  Sun,
  Thermometer,
  Wind,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from 'lucide-react';

export interface FieldWeatherWidgetProps {
  currentSpeedMps: number;
  onApplyRecommendedSpeed?: (speedMps: number, reason: string) => void;
}

type WeatherSlotId = 'dawn' | 'midday' | 'afternoon' | 'rain';

interface WeatherSlot {
  id: WeatherSlotId;
  timeLabel: string;
  windowRange: string;
  condition: string;
  icon: 'sun' | 'partly' | 'wind' | 'rain';
  tempC: number;
  humidityPct: number;
  windKmh: number;
  rainChancePct: number;
  soilMoisturePct: number;
  recommendedSpeedMps: number;
  advisory: string;
}

const LOCAL_FIELD_SLOTS: WeatherSlot[] = [
  {
    id: 'dawn',
    timeLabel: '06:30',
    windowRange: '06:30–09:30',
    condition: 'Calm & Clear',
    icon: 'sun',
    tempC: 24.4,
    humidityPct: 58,
    windKmh: 5.8,
    rainChancePct: 5,
    soilMoisturePct: 34,
    recommendedSpeedMps: 0.2,
    advisory: 'Low wind and firm soil — ideal for precision row weeding and clean headland turns.',
  },
  {
    id: 'midday',
    timeLabel: '11:30',
    windowRange: '11:00–13:30',
    condition: 'Breezy Sun',
    icon: 'partly',
    tempC: 32.8,
    humidityPct: 46,
    windKmh: 13.6,
    rainChancePct: 12,
    soilMoisturePct: 26,
    recommendedSpeedMps: 0.16,
    advisory: 'Moderate cross-breeze can deflect thermal weeding; keep rover speed moderate.',
  },
  {
    id: 'afternoon',
    timeLabel: '16:30',
    windowRange: '16:00–18:00',
    condition: 'Mild Breeze',
    icon: 'partly',
    tempC: 27.2,
    humidityPct: 54,
    windKmh: 7.4,
    rainChancePct: 10,
    soilMoisturePct: 31,
    recommendedSpeedMps: 0.19,
    advisory: 'Secondary optimal window — cooler soil temperature and steady calm airflow.',
  },
  {
    id: 'rain',
    timeLabel: '19:30',
    windowRange: '19:00–21:30',
    condition: 'Showers Likely',
    icon: 'rain',
    tempC: 23.1,
    humidityPct: 86,
    windKmh: 19.2,
    rainChancePct: 72,
    soilMoisturePct: 78,
    recommendedSpeedMps: 0.1,
    advisory: 'High rain & wet mud wheel-slip risk — postpone active weeding until morning window.',
  },
];

type WindowRating = 'optimal' | 'caution' | 'hold';

function evaluateWeedingWindow(slot: WeatherSlot): {
  rating: WindowRating;
  label: string;
  shortTag: string;
} {
  if (slot.rainChancePct >= 45 || slot.windKmh >= 18 || slot.soilMoisturePct >= 70) {
    return { rating: 'hold', label: 'Hold Weeding', shortTag: 'Avoid' };
  }
  if (slot.windKmh >= 11 || slot.tempC >= 32 || slot.rainChancePct >= 25) {
    return { rating: 'caution', label: 'Fair — Watch Wind', shortTag: 'Fair' };
  }
  return { rating: 'optimal', label: 'Optimal Now', shortTag: 'Best' };
}

function WeatherGlyph({ icon, className }: { icon: WeatherSlot['icon']; className?: string }) {
  if (icon === 'sun') return <Sun className={className} />;
  if (icon === 'rain') return <CloudDrizzle className={className} />;
  if (icon === 'wind') return <Wind className={className} />;
  return <CloudSun className={className} />;
}

export const FieldWeatherWidget: React.FC<FieldWeatherWidgetProps> = ({
  currentSpeedMps,
  onApplyRecommendedSpeed,
}) => {
  const [selectedId, setSelectedId] = useState<WeatherSlotId>('dawn');
  const [driftTick, setDriftTick] = useState<number>(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setDriftTick((t) => (t + 1) % 60);
    }, 6000);
    return () => window.clearInterval(id);
  }, []);

  const activeSlot = useMemo(() => {
    const base = LOCAL_FIELD_SLOTS.find((s) => s.id === selectedId) ?? LOCAL_FIELD_SLOTS[0];
    const wave = Math.sin(driftTick * 0.7);
    return {
      ...base,
      tempC: Number((base.tempC + wave * 0.2).toFixed(1)),
      windKmh: Number(Math.max(1.2, base.windKmh + Math.cos(driftTick * 0.9) * 0.4).toFixed(1)),
      humidityPct: Math.max(20, Math.min(98, Math.round(base.humidityPct + wave * 1))),
    };
  }, [selectedId, driftTick]);

  const evaluation = useMemo(() => evaluateWeedingWindow(activeSlot), [activeSlot]);

  const bestWindowSummary = useMemo(() => {
    const optimalSlots = LOCAL_FIELD_SLOTS.filter(
      (slot) => evaluateWeedingWindow(slot).rating === 'optimal'
    );
    return optimalSlots.map((s) => s.windowRange).join(' · ');
  }, []);

  const toneClasses =
    evaluation.rating === 'optimal'
      ? {
          statusText: 'text-emerald-700',
          icon: 'text-emerald-600',
          bannerBg: 'bg-[#F3FAF6] border-emerald-900/10',
        }
      : evaluation.rating === 'caution'
      ? {
          statusText: 'text-amber-700',
          icon: 'text-amber-600',
          bannerBg: 'bg-amber-50/70 border-amber-200/80',
        }
      : {
          statusText: 'text-rose-700',
          icon: 'text-rose-600',
          bannerBg: 'bg-rose-50/70 border-rose-200/80',
        };

  const speedDelta = Math.abs(currentSpeedMps - activeSlot.recommendedSpeedMps);

  return (
    <section
      aria-label="Local Field Weather and Weeding Window"
      className="bg-white border border-emerald-900/10 rounded-lg p-4 space-y-3.5"
    >
      {/* Compact Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <WeatherGlyph icon={activeSlot.icon} className={`w-4 h-4 shrink-0 ${toneClasses.icon}`} />
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              Field Weather &amp; Weeding Window
            </h3>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
            <span>Rajshahi Plain Sim</span>
            <span aria-hidden="true">·</span>
            <span>{activeSlot.condition}</span>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 leading-none">
            {activeSlot.tempC.toFixed(1)}°C
          </div>
          <div
            className={`text-[11px] font-medium mt-1 flex items-center justify-end gap-1 ${toneClasses.statusText}`}
          >
            {evaluation.rating === 'optimal' ? (
              <CheckCircle2 className="w-3 h-3 shrink-0" />
            ) : (
              <AlertTriangle className="w-3 h-3 shrink-0" />
            )}
            <span>{evaluation.label}</span>
          </div>
        </div>
      </div>

      {/* Hairline-Divided 3-Column Metric Row */}
      <div className="grid grid-cols-3 divide-x divide-emerald-900/10 border-y border-emerald-900/10 py-2 text-center">
        <div className="px-1">
          <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
            <Wind className="w-3 h-3 text-slate-400" />
            <span>Wind</span>
          </div>
          <div className="text-xs font-mono font-semibold tabular-nums text-slate-800 mt-0.5">
            {activeSlot.windKmh.toFixed(1)} km/h
          </div>
        </div>
        <div className="px-1">
          <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
            <Droplets className="w-3 h-3 text-slate-400" />
            <span>Rain / RH</span>
          </div>
          <div className="text-xs font-mono font-semibold tabular-nums text-slate-800 mt-0.5">
            {activeSlot.rainChancePct}% · {activeSlot.humidityPct}%
          </div>
        </div>
        <div className="px-1">
          <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
            <Thermometer className="w-3 h-3 text-slate-400" />
            <span>Soil Wet</span>
          </div>
          <div className="text-xs font-mono font-semibold tabular-nums text-slate-800 mt-0.5">
            {activeSlot.soilMoisturePct}%
          </div>
        </div>
      </div>

      {/* Optimal Weeding Recommendation */}
      <div className={`rounded-md border px-3 py-2.5 space-y-1.5 ${toneClasses.bannerBg}`}>
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-slate-800 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Suggested Weeding Times</span>
          </span>
          <span className="font-mono tabular-nums font-semibold text-emerald-800">
            {bestWindowSummary}
          </span>
        </div>
        <p className="text-[11px] text-slate-600 leading-snug">{activeSlot.advisory}</p>
      </div>

      {/* Interactive Simulated Forecast Slots */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>Simulated Local Forecast</span>
          <span className="font-mono tabular-nums">{activeSlot.windowRange}</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {LOCAL_FIELD_SLOTS.map((slot) => {
            const slotEval = evaluateWeedingWindow(slot);
            const isSelected = slot.id === activeSlot.id;
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => setSelectedId(slot.id)}
                className={`rounded-md border px-1.5 py-1.5 text-center transition-colors cursor-pointer space-y-0.5 ${
                  isSelected
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                    : 'bg-[#F8FBF9] border-emerald-900/10 text-slate-600 hover:border-emerald-300'
                }`}
              >
                <div className="text-[10px] font-mono tabular-nums font-semibold">
                  {slot.timeLabel}
                </div>
                <div className="flex justify-center py-0.5">
                  <WeatherGlyph
                    icon={slot.icon}
                    className={`w-3.5 h-3.5 ${
                      slotEval.rating === 'optimal'
                        ? 'text-emerald-600'
                        : slotEval.rating === 'caution'
                        ? 'text-amber-600'
                        : 'text-rose-600'
                    }`}
                  />
                </div>
                <div className="text-[10px] font-mono tabular-nums">{Math.round(slot.tempC)}°</div>
                <div
                  className={`text-[10px] font-medium ${
                    slotEval.rating === 'optimal'
                      ? 'text-emerald-700'
                      : slotEval.rating === 'caution'
                      ? 'text-amber-700'
                      : 'text-rose-700'
                  }`}
                >
                  {slotEval.shortTag}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Functional Speed Sync Action */}
      {onApplyRecommendedSpeed && (
        <button
          type="button"
          onClick={() =>
            onApplyRecommendedSpeed(
              activeSlot.recommendedSpeedMps,
              `${activeSlot.condition} (${activeSlot.windKmh.toFixed(1)} km/h wind, ${activeSlot.soilMoisturePct}% soil moisture)`
            )
          }
          disabled={speedDelta < 0.005}
          className="w-full px-3 py-1.5 text-xs font-medium rounded-md border border-emerald-900/15 bg-[#F8FBF9] hover:bg-emerald-50 disabled:opacity-55 text-slate-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Gauge className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span className="truncate">
            {speedDelta < 0.005
              ? `Speed Matched (${activeSlot.recommendedSpeedMps.toFixed(2)} m/s)`
              : `Apply Weather Speed (${activeSlot.recommendedSpeedMps.toFixed(2)} m/s)`}
          </span>
        </button>
      )}
    </section>
  );
};
