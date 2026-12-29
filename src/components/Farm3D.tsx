import { useEffect, useRef, useState } from 'react';
import { requestOneHintReward } from '../services/rewardedHintAdService';

export default function Farm3D({ onOpenLearn, onUseLight }: { onOpenLearn: () => void; onUseLight: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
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
      if (data.type === 'agrifarma-3d-error') { setLoadError(true); return; }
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

  return <main className="flex min-h-0 flex-1 flex-col bg-[#243c30] p-1 sm:p-2">
    <div className="mb-1 flex shrink-0 items-center gap-2 px-1 text-[#fff1c6]">
      <button type="button" onClick={() => menu.current?.showModal()} className="rounded-lg bg-[#e5e9d6] px-3 py-2 text-sm font-bold text-[#203829]">☰ Menu</button>
      <h1 className="min-w-0 flex-1 truncate text-base font-black sm:text-lg">AgriFarma</h1>
      <span className="hidden text-xs text-[#dce5c5] sm:inline">3D farm · saved on this device</span>
    </div>
    <dialog ref={menu} aria-labelledby="farm-menu-title" className="m-auto w-[min(90vw,360px)] rounded-2xl border-0 bg-[#f5f0dc] p-5 text-[#203829] shadow-xl backdrop:bg-black/50">
      <h2 id="farm-menu-title" className="mb-3 text-xl font-black">Farm menu</h2>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => menu.current?.close()} className="min-h-11 rounded-xl bg-[#edc45e] px-4 font-bold">Resume farm</button>
        {([
          ['build', 'Build'],
          ['market', 'Market'],
          ['goals', 'Farm goals'],
          ['studio', 'Robot studio'],
          ['controls', 'Controls'],
        ] as const).map(([panel, label]) => <button key={panel} type="button" disabled={!loaded} onClick={() => {
          frame.current?.contentWindow?.postMessage({ type: 'agrifarma-3d-open-panel', panel }, window.location.origin);
          menu.current?.close();
        }} className="min-h-11 rounded-xl bg-[#e5e9d6] px-4 font-bold disabled:opacity-50">{label}</button>)}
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
        <p>{loadError ? 'The 3D farm could not start on this device.' : 'Loading the 3D farm…'}</p>
        <button type="button" className="rounded-xl bg-[#edc45e] px-4 py-2 font-bold text-[#203b29]" onClick={onUseLight}>
          Open lightweight farm
        </button>
        {loadError && <button type="button" className="rounded-xl bg-white px-4 py-2 font-bold text-[#203b29]" onClick={() => {
          setLoadError(false); setLoaded(false); setAttempt(n => n + 1);
        }}>Retry</button>}
      </div>}
      <iframe key={attempt} ref={frame} tabIndex={saveConflict ? -1 : 0} title="AgriFarma 3D farm" src={`${import.meta.env.BASE_URL}farm-game/index.html`}
        className="absolute inset-0 h-full w-full border-0" allow="fullscreen; autoplay" allowFullScreen
        onError={() => setLoadError(true)} />
    </div>
  </main>;
}
