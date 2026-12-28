import React, { useEffect, useState } from 'react';
import { careerEconomyStore } from '../services/careerEconomyService';
import { cropRequirements, isCropReady, type CropCareCommand } from '../game/cropCare';
import { VERIFIED_CROP_CATALOG } from '../game/farmCareerCatalog';
import type { CropFieldId } from '../game/types';
import { VERIFIED_FIELD_PLOTS, type VerifiedPlotId } from '../game/verifiedFieldPhysics';
import { usePlayerLanguage } from '../i18n/PlayerLanguage';
import { cropNamesBn, plotNamesBn } from '../i18n/playerText';
import type { PlayerTextKey } from '../i18n/playerText';

export function CropPlanner({ mode, plotId, cropId, onSelectLocalCrop, onSelectLocalPlot }: {
  mode:'local'|'cloud'; plotId:string; cropId:CropFieldId; onSelectLocalCrop?: (id:CropFieldId)=>void;
  onSelectLocalPlot?: (id:VerifiedPlotId)=>void;
}) {
  const {language,t}=usePlayerLanguage();
  const cropName=(id:string)=>language==='bn' ? cropNamesBn[id] ?? id : id;
  const plotName=(id:string)=>language==='bn' ? plotNamesBn[id] ?? id : id.replaceAll('_',' ');
  const [snapshot,setSnapshot]=useState(()=>careerEconomyStore.getSnapshot());
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [litres,setLitres]=useState<number | null>(null);
  useEffect(()=>careerEconomyStore.subscribe(()=>setSnapshot(careerEconomyStore.getSnapshot())),[]);
  useEffect(()=>{setMessage('');setLitres(null);},[plotId,cropId]);
  const {career}=snapshot;
  const batch=career.cropBatches[plotId];
  const need=cropRequirements(batch?.cropId ?? cropId,batch?.countryId ?? career.countryId);
  const ready=isCropReady(batch);
  const canUse=mode==='cloud' ? snapshot.cloudFieldReady : !snapshot.cloudFieldReady;
  const act=async(command:CropCareCommand) => {
    if (busy || !canUse) return;
    if (command==='clear_crop' && !window.confirm(t('confirmClear'))) return;
    setBusy(true); setMessage('');
    const result=await careerEconomyStore.performCropCare({command,plotId,cropId,
      ...(command==='water_crop' ? {litres:litres ?? need?.dailyLitres ?? 0} : {})},mode==='cloud');
    const feedback:Record<CropCareCommand,PlayerTextKey>={plant_crop:'planted',water_crop:'watered',clear_crop:'cleared',nursery_rescue:'recovered'};
    setMessage(result.ok ? t(feedback[command]) : language==='bn' ? t('failed') : result.reason ?? t('failed'));
    setBusy(false);
  };
  const starter=cropRequirements('tomato',career.countryId);
  const rescue=Object.keys(career.cropBatches).length===0 && starter &&
    (career.seedsStock<1 || career.waterReserveL<starter.dailyLitres*starter.days);
  return <section className="space-y-2 rounded-lg border border-emerald-900/20 bg-emerald-50 p-3 text-sm text-emerald-950" aria-label={t('planner')}>
    <h2 className="font-semibold">{t('planner')} · {plotName(plotId)}</h2>
    <p className="text-xs">{t('careIntro')} {t('seeds')} {career.seedsStock} · {t('water')} {career.waterReserveL} L.</p>
    {mode==='local' && onSelectLocalPlot && <label className="block text-xs font-semibold">{t('plot')}
      <select className="ml-2 rounded border bg-white px-2 py-1" value={plotId} onChange={e=>onSelectLocalPlot(e.target.value as VerifiedPlotId)}>
        {VERIFIED_FIELD_PLOTS.map(p=><option key={p.id} value={p.id} disabled={p.minStage>career.farmStage}>{plotName(p.id)}{p.minStage>career.farmStage ? ' · '+p.minStage : ''}</option>)}
      </select>
    </label>}
    {mode==='local' && <label className="block text-xs font-semibold">{t('crop')}
      <select disabled={Boolean(batch)} className="ml-2 rounded border bg-white px-2 py-1" value={(batch?.cropId ?? cropId)} onChange={e=>onSelectLocalCrop?.(e.target.value as CropFieldId)}>
        {VERIFIED_CROP_CATALOG.map(c=><option key={c.id} value={c.id} disabled={c.minStage>career.farmStage}>{language==='bn' ? cropName(c.id) : c.label}</option>)}
      </select>
    </label>}
    {batch && need ? <>
      {mode==='local' && batch.cropId!==cropId && <button type="button" className="rounded border px-3 py-1.5" onClick={()=>onSelectLocalCrop?.(batch.cropId as CropFieldId)}>{t('useCrop')}</button>}
      <p>{cropName(batch.cropId)} · {ready ? t('ready') : `${t('growth')} ${Math.floor(100*batch.growth/(need.days*need.dailyLitres))}%`} · {batch.daysWatered} {t('wateringSteps')}</p>
      <progress className="w-full accent-emerald-700" value={batch.growth} max={need.days*need.dailyLitres} aria-label="Crop growth" />
      {!ready && <label className="flex flex-wrap items-center gap-2 text-xs">{t('waterDay')}
        <input type="number" min={1} max={need.dailyLitres*2} step={1} value={litres ?? need.dailyLitres}
          onChange={e=>setLitres(Number(e.target.value))} className="w-20 rounded border bg-white px-2 py-1" />
        <span>{t('target')} {need.dailyLitres} L. {t('extraWater')}</span>
      </label>}
      <div className="flex flex-wrap gap-2">
        {!ready && <button type="button" disabled={!canUse || busy} onClick={()=>void act('water_crop')} className="rounded bg-emerald-800 px-3 py-1.5 font-semibold text-white disabled:opacity-50">{t('waterAdvance')}</button>}
        <button type="button" disabled={!canUse || busy} onClick={()=>void act('clear_crop')} className="rounded border border-emerald-800 px-3 py-1.5 disabled:opacity-50">{t('clear')}</button>
      </div>
      {ready && <p className="text-xs font-semibold">{t('harvestReady')}</p>}
    </> : <button type="button" disabled={!canUse || busy} onClick={()=>void act('plant_crop')} className="rounded bg-emerald-800 px-3 py-1.5 font-semibold text-white disabled:opacity-50">{t('plant')} {cropName(cropId)} · {t('oneSeed')}</button>}
    {rescue && <button type="button" disabled={!canUse || busy} onClick={()=>void act('nursery_rescue')} className="rounded border border-emerald-800 px-3 py-1.5 disabled:opacity-50">{t('rescue')}</button>}
    <p role="status" className="text-xs">{message}</p>
  </section>;
}
