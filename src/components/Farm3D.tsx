import { useEffect, useRef, useState } from 'react';
import { requestOneHintReward } from '../services/rewardedHintAdService';

export default function Farm3D({ onBack }: { onBack: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [adStatus, setAdStatus] = useState('');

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

  return <main className="flex min-h-0 flex-1 flex-col bg-[#eaf2da] p-2 sm:p-4">
    <div className="mb-2 flex flex-wrap items-center gap-3">
      <button type="button" onClick={onBack} className="rounded-xl bg-white px-4 py-2 font-bold text-[#174d36]">← Farm village</button>
      <div className="min-w-0 flex-1">
        <h1 className="text-lg font-black text-[#203b29]">3D Farm</h1>
        <p className="text-xs text-[#52694b]">Separate local career · landscape works best</p>
      </div>
    </div>
    {adStatus && <p role="status" className="mb-2 rounded-lg bg-[#fff4c6] p-2 text-sm text-[#203b29]">{adStatus}</p>}
    <div className="relative min-h-[360px] flex-1 overflow-hidden rounded-2xl bg-[#243c30]">
      {!loaded && <div role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#243c30] p-4 text-center text-white">
        <p>{loadError ? 'The 3D farm could not start on this device.' : 'Loading the 3D farm…'}</p>
        {loadError && <button type="button" className="rounded-xl bg-white px-4 py-2 font-bold text-[#203b29]" onClick={() => {
          setLoadError(false); setLoaded(false); setAttempt(n => n + 1);
        }}>Retry</button>}
      </div>}
      <iframe key={attempt} ref={frame} title="AgriFarma 3D farm" src={`${import.meta.env.BASE_URL}farm-game/index.html`}
        className="absolute inset-0 h-full w-full border-0" allow="fullscreen; autoplay" allowFullScreen
        onError={() => setLoadError(true)} />
    </div>
    <p className="mt-2 text-xs text-[#52694b]">The 3D farm saves on this device. If WebGL is unavailable, return to Farm village.</p>
  </main>;
}
