import { useEffect, useRef, useState } from 'react';
import { requestOneHintReward } from '../services/rewardedHintAdService';

// Release the probe context immediately so the game can use the GPU slot.
function hasWebGL2(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'low-power' });
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export default function Farm3D({ onOpenLearn, onUseLight }: { onOpenLearn: () => void; onUseLight: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [webglAvailable, setWebglAvailable] = useState(hasWebGL2);
  const [loadError, setLoadError] = useState(!webglAvailable);
  const [attempt, setAttempt] = useState(0);
  const [adStatus, setAdStatus] = useState('');
  const [navigationStatus, setNavigationStatus] = useState('');
  const [saveConflict, setSaveConflict] = useState(false);
  const [pendingConflict, setPendingConflict] = useState(false);

  useEffect(() => {
    const handled = new Set<number>();
    let mounted = true;
    const receive = (event: MessageEvent) => {
      const child = frame.current?.contentWindow;
      if (!child || event.source !== child || event.origin !== window.location.origin) return;
      const data: unknown = event.data;
      if (!data || typeof data !== 'object' || !('type' in data)) return;
      if (data.type === 'agrifarma-3d-ready') { setLoaded(true); setLoadError(false); return; }
      if (data.type === 'agrifarma-3d-app-menu') {
        if (menu.current && !menu.current.open) menu.current.showModal();
        return;
      }
      if (data.type === 'agrifarma-3d-error') { setLoaded(false); setLoadError(true); return; }
      if (data.type === 'agrifarma-3d-save-conflict') { setSaveConflict(true); return; }
      if (data.type === 'agrifarma-3d-pending-conflict') { setPendingConflict(true); return; }
      if (data.type === 'agrifarma-3d-navigation-status') {
        setNavigationStatus('busy' in data && data.busy ? 'Finish or cancel the current activity before opening another menu.' : '');
        return;
      }
      if (data.type !== 'agrifarma-3d-hint-request' || !('id' in data) || typeof data.id !== 'number' || !Number.isSafeInteger(data.id) || data.id < 1) return;
      const id = data.id;
      if (handled.has(id)) return;
      handled.add(id);
      setAdStatus('Opening a rewarded ad for one hint…');
      void requestOneHintReward().then(
        () => child.postMessage({ type: 'agrifarma-3d-hint-result', id, earned: true }, window.location.origin),
        () => child.postMessage({ type: 'agrifarma-3d-hint-result', id, earned: false }, window.location.origin),
      ).finally(() => { if (mounted) setAdStatus(''); });
    };
    window.addEventListener('message', receive);
    return () => { mounted = false; window.removeEventListener('message', receive); };
  }, []);

  useEffect(() => {
    if (loaded || loadError) return;
    const timer = window.setTimeout(() => setLoadError(true), 90000);
    return () => window.clearTimeout(timer);
  }, [loaded, loadError, attempt]);

  return <main className="flex min-h-0 flex-1 flex-col bg-[#243c30]">
    <h1 className="sr-only">AgriFarma 3D farm</h1>
    <dialog ref={menu} onClose={() => frame.current?.focus()} aria-labelledby="farm-menu-title" className="m-auto w-[min(90vw,360px)] rounded-2xl border-0 bg-[#f5f0dc] p-5 text-[#203829] shadow-xl backdrop:bg-black/50">
      <h2 id="farm-menu-title" className="mb-3 text-xl font-black">App options</h2>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => menu.current?.close()} className="min-h-11 rounded-xl bg-[#edc45e] px-4 font-bold">Resume farm</button>
        <button type="button" onClick={() => { menu.current?.close(); onUseLight(); }}
          className="min-h-11 rounded-xl bg-[#e5e9d6] px-4 font-bold">Lightweight farm</button>
        <button type="button" onClick={() => { menu.current?.close(); onOpenLearn(); }}
          className="min-h-11 rounded-xl bg-[#e5e9d6] px-4 font-bold">Learning library</button>
      </div>
    </dialog>
    {pendingConflict && <div role="alert" className="mb-1 rounded-lg bg-[#fff4c6] p-2 text-sm text-[#203b29]">
      The lightweight and 3D saves differ. Review them before continuing.
      <button className="ml-2 font-bold underline" onClick={onUseLight}>Review saves</button>
    </div>}
    {saveConflict && <div role="alert" className="mb-1 rounded-lg bg-[#fff4c6] p-2 text-sm text-[#203b29]">
      The farm changed in another tab. Further changes in this view cannot be saved. Open the lightweight farm to review the latest save.
      <button className="ml-2 font-bold underline" onClick={onUseLight}>Review save</button>
    </div>}
    {navigationStatus && <div role="status" className="mb-1 flex items-center gap-2 rounded-lg bg-[#fff4c6] p-2 text-sm text-[#203b29]">
      <span className="flex-1">{navigationStatus}</span>
      <button type="button" onClick={() => setNavigationStatus('')} className="rounded px-2 font-bold" aria-label="Dismiss message">×</button>
    </div>}
    {adStatus && <p role="status" className="mb-2 rounded-lg bg-[#fff4c6] p-2 text-sm text-[#203b29]">{adStatus}</p>}
    <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-[#243c30]">
      {saveConflict && <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#243c30] p-4 text-center text-[#fff1c6]">
        <button className="rounded-xl bg-[#edc45e] px-4 py-3 font-bold text-[#203829]" onClick={onUseLight}>Review the latest save</button>
      </div>}
      {!loaded && <div role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#243c30] p-4 text-center text-white">
        <img src={`${import.meta.env.BASE_URL}farm-game/farm-loading.svg`} alt=""
          className="max-h-[36%] w-full max-w-md object-contain"/>
        <h2 className="text-2xl font-black text-[#fff1c6]">AgriFarma</h2>
        <p>{loadError ? (webglAvailable ? 'The 3D farm could not start on this device.' : 'This browser cannot run WebGL 2. You can play the lightweight farm instead.') : 'Loading the 3D farm…'}</p>
        <button type="button" className="rounded-xl bg-[#edc45e] px-4 py-2 font-bold text-[#203b29]" onClick={onUseLight}>
          Open lightweight farm
        </button>
        {loadError && <button type="button" className="rounded-xl bg-white px-4 py-2 font-bold text-[#203b29]" onClick={() => {
          const available = hasWebGL2();
          setWebglAvailable(available); setLoadError(!available); setLoaded(false); setAttempt(n => n + 1);
        }}>Retry</button>}
      </div>}
      {!loadError && <iframe key={attempt} ref={frame} tabIndex={saveConflict ? -1 : 0} title="AgriFarma 3D farm" src={`${import.meta.env.BASE_URL}farm-game/index.html`}
        className="absolute inset-0 h-full w-full border-0" allow="fullscreen; autoplay" allowFullScreen
        onError={() => { setLoaded(false); setLoadError(true); }} />}
    </div>
  </main>;
}
