import { useEffect, useRef, type RefObject } from 'react';

type Focusable=HTMLElement|SVGElement;
const selector='button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';
function focusable(root:Element):Focusable[] {
  return Array.from(root.querySelectorAll<Focusable>(selector)).filter(el=>{
    const closed=el.closest('details:not([open])');
    return !el.hasAttribute('hidden') && el.getAttribute('aria-disabled')!=='true' &&
      (!closed || el.tagName.toLowerCase()==='summary') && el.getClientRects().length>0;
  });
}
function clearFocus() {
  document.querySelectorAll('.gamepad-nav-focus').forEach(el=>el.classList.remove('gamepad-nav-focus'));
}
function focus(el:Focusable) {
  clearFocus();el.classList.add('gamepad-nav-focus');el.focus({preventScroll:true});
  el.scrollIntoView({block:'nearest',inline:'nearest'});
}
function move(items:Focusable[],current:Focusable,dx:number,dy:number) {
  const origin=current.getBoundingClientRect(), x=origin.x+origin.width/2,y=origin.y+origin.height/2;
  let best:Focusable|undefined, score=Infinity;
  for(const el of items) {
    if(el===current) continue;
    const r=el.getBoundingClientRect(), ax=r.x+r.width/2-x, ay=r.y+r.height/2-y;
    const forward=ax*dx+ay*dy, side=Math.abs(ax*dy-ay*dx);
    if(forward<=3) continue;
    const distance=forward+side*2.5;
    if(distance<score) {best=el;score=distance;}
  }
  if(best) focus(best);
}

/** Standard controller navigation for the shared farm and its dialogs. */
export function FarmGamepadNavigator({root,onPlacementMove}:{root:RefObject<HTMLElement|null>;onPlacementMove:(dx:number,dz:number)=>void}) {
  const placementMove=useRef(onPlacementMove);
  placementMove.current=onPlacementMove;
  useEffect(()=>{
    let timer=0,lastMove=0,lastDirection='',previous:boolean[]=[];
    let scope:Element|null=null, placementMode=false, optionsMode=false;
    let returnFocus:Focusable|null=null;
    const pads=()=>{try{return Array.from(navigator.getGamepads?.()??[]).filter(p=>p?.connected && p.mapping==='standard');}catch{return [];}};
    const tick=(now:number)=>{
      timer=0;
      const pad=pads()[0];
      if(!pad) {root.current?.removeAttribute('data-controller-connected');previous=[];lastDirection='';scope=null;clearFocus();return;}
      timer=window.setTimeout(()=>tick(performance.now()),90);
      const host=root.current;
      if(!host) return;
      host.setAttribute('data-controller-connected','');
      const dialog=document.querySelector('dialog[open], [aria-modal="true"]');
      const nextScope=dialog??host;
      const placing=!dialog && !!host.querySelector('[data-gamepad-placement]');
      if(scope!==nextScope || placing!==placementMode) {
        const closedDialog=scope instanceof HTMLDialogElement && !dialog;
        scope=nextScope;placementMode=placing;optionsMode=false;clearFocus();
        if(closedDialog && !placing && returnFocus?.isConnected && host.contains(returnFocus)) focus(returnFocus);
        if(closedDialog) returnFocus=null;
        if(dialog) {
          const first=dialog.querySelector<Focusable>('[data-gamepad-initial-focus]') ??
            focusable(dialog).find(el=>!el.hasAttribute('data-gamepad-back'));
          if(first) focus(first);
        }
      }
      const buttons=pad.buttons.map(b=>b.pressed), pressed=(i:number)=>buttons[i] && !previous[i];
      const x=pad.axes[0]??0,y=pad.axes[1]??0;
      const direction=buttons[12] || y<-.6?'up':buttons[13] || y>.6?'down':
        buttons[14] || x<-.6?'left':buttons[15] || x>.6?'right':'';
      const step=direction && (direction!==lastDirection || now-lastMove>=350);
      const confirm=pressed(0), back=pressed(1);
      const rotate=pressed(2), options=pressed(3);
      previous=buttons;lastDirection=direction;
      if(placing) {
        const panel=host.querySelector<HTMLElement>('[data-gamepad-placement]');
        if(back) {
          const design=panel?.querySelector<HTMLButtonElement>('[data-placement-design][aria-expanded="true"]');
          const expanded=panel?.querySelector<HTMLButtonElement>('[data-placement-options][aria-expanded="true"]');
          if(design) {design.click();focus(design);}
          else if(expanded) {expanded.click();clearFocus();}
          else panel?.querySelector<HTMLElement>('[data-placement-cancel]')?.click();
          return;
        }
        if(rotate) {panel?.querySelector<HTMLElement>('[data-placement-rotate]')?.click();return;}
        if(options) {
          const toggle=panel?.querySelector<HTMLButtonElement>('[data-placement-options]');
          optionsMode=toggle?.getAttribute('aria-expanded')!=='true';
          toggle?.click();clearFocus();
          if(optionsMode && toggle) focus(toggle);
          return;
        }
        optionsMode=panel?.querySelector('[data-placement-options]')?.getAttribute('aria-expanded')==='true';
        if(!optionsMode) {
          if(step) {lastMove=now;placementMove.current(direction==='right'?1:direction==='left'?-1:0,direction==='down'?1:direction==='up'?-1:0);}
          if(confirm) panel?.querySelector<HTMLButtonElement>('[data-placement-confirm]:not(:disabled)')?.click();
          return;
        }
      }
      if(!step && !confirm && !back) return;
      const items=focusable(placing && optionsMode ? host.querySelector('[data-gamepad-placement]') ?? nextScope : nextScope);
      if(back && dialog) {
        if(dialog instanceof HTMLDialogElement) dialog.close();
        else dialog.querySelector<HTMLElement>('[data-gamepad-cancel], [aria-label*="close" i], button[title*="close" i]')?.click();
        return;
      }
      if(back && !dialog) {host.querySelector<HTMLElement>('[data-gamepad-back]')?.click();return;}
      if(!items.length) return;
      const current=items.find(el=>el===document.activeElement);
      if(!current) {
        focus(nextScope.querySelector<Focusable>('[data-gamepad-initial-focus]')??items[0]);
        lastMove=now;return;
      }
      if(step) {
        lastMove=now;
        if(current instanceof HTMLSelectElement && (direction==='left' || direction==='right')) {
          const options=Array.from(current.options).filter(o=>!o.disabled);
          const at=options.findIndex(o=>o.selected), delta=direction==='right'?1:-1;
          if(options.length) {
            current.value=options[(at+delta+options.length)%options.length].value;
            current.dispatchEvent(new Event('change',{bubbles:true}));
          }
        } else move(items,current,direction==='right'?1:direction==='left'?-1:0,direction==='down'?1:direction==='up'?-1:0);
      }
      if(confirm) {
        if(!dialog && !placing) returnFocus=current;
        if(current instanceof HTMLElement) current.click();
        else current.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      }
    };
    const start=()=>{if(!timer && pads().length) timer=window.setTimeout(()=>tick(performance.now()),0);};
    const pointer=()=>{returnFocus=null;clearFocus();};
    window.addEventListener('gamepadconnected',start);
    window.addEventListener('pointerdown',pointer,true);
    start();
    return ()=>{
      if(timer) window.clearTimeout(timer);
      window.removeEventListener('gamepadconnected',start);
      window.removeEventListener('pointerdown',pointer,true);root.current?.removeAttribute('data-controller-connected');clearFocus();
    };
  },[root]);
  return null;
}
