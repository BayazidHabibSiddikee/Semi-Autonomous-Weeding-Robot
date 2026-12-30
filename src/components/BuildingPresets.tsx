import { BUILD_MODULES, buildPartLimit } from '../game/buildingCatalog';
import { BUILDINGS, type BuildingKind } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import BuildingArt, { ModuleMark } from './BuildingArt';

/** Ready-to-build configurations; individual parts remain available for fine tuning. */
export default function BuildingPresets({kind,parts,coins,disabled,onSelect}: {
  kind:BuildingKind;parts:string[];coins:number;disabled:boolean;onSelect:(parts:string[])=>void;
}) {
  const ft=useFarmText();
  const specs=BUILD_MODULES[kind];
  const choices:{name:string;parts:string[]}[]=[
    {name:'Basic',parts:[]},
    ...Object.entries(specs).map(([id,spec])=>({name:spec.name,parts:[id]})),
    ...(kind==='workshop'?[{name:'Production pair',parts:['mixer','packer']}]:[]),
    {name:'Full setup',parts:Object.keys(specs).slice(0,buildPartLimit(kind))}
  ];
  return <fieldset className="grid gap-2">
    <legend className="mb-1 text-sm font-black">{ft('Quick designs')}</legend>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{choices.map(choice=>{
      const active=choice.parts.length===parts.length && choice.parts.every(id=>parts.includes(id));
      const price=BUILDINGS[kind].cost+choice.parts.reduce((sum,id)=>sum+specs[id].cost,0);
      return <button type="button" key={choice.name} aria-pressed={active} disabled={disabled}
        className={'grid min-h-16 content-start gap-1 rounded-xl border-2 p-2 text-left text-sm disabled:opacity-45 '+
          (active?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
        onClick={()=>onSelect([...choice.parts])}>
        <span className="flex items-center gap-1" aria-hidden="true">
          {choice.parts.length ? choice.parts.map(id=><svg key={id} viewBox="-20 -18 40 36" className="h-8 w-8 rounded bg-[#dce8bc]"><ModuleMark module={id}/></svg>) :
            <svg viewBox="-45 -52 90 82" className="h-8 w-8 rounded bg-[#dce8bc]"><BuildingArt kind={kind}/></svg>}
        </span>
        <strong>{ft(choice.name)}</strong>
        <span className="text-xs">{choice.parts.map(id=>ft(specs[id].effect)).join(' ') || ft('No parts')}</span>
        <span className="font-bold">{price} {ft('coins')}</span>
        {price>coins && <span className="text-xs">{price-coins} {ft('more coins needed')}</span>}
      </button>;
    })}</div>
  </fieldset>;
}
