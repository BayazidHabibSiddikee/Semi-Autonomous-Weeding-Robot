import React, { useState } from 'react';
import { careerEconomyStore } from '../services/careerEconomyService';

type Props = {
  pending: { level: number; stage: number; coins: number } | null;
  archives: Array<{ key: string; createdAt: string }>;
  issue: string | null;
  syncing: boolean;
};
export function CloudCareerMigrationPanel({ pending, archives, issue, syncing }: Props) {
  const [confirmed,setConfirmed] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [hidden,setHidden] = useState(false);
  const act = async () => {
    if (!confirmed || busy) return;
    setBusy(true); setMessage('');
    try {
      await careerEconomyStore.switchToVerifiedCloudCareer();
      setConfirmed(false); setMessage('Local career archived. Secure cloud career is now active.');
    } catch (error) {
      setConfirmed(false);
      setMessage(error instanceof Error ? error.message : 'The career switch could not be completed.');
    } finally { setBusy(false); }
  };
  if (!pending && !archives.length && !message && !issue) return null;
  return <section className="space-y-2 border-b border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950" aria-label="Career save management">
    {issue && <div className="space-y-2">
      <h2 className="font-semibold">Cloud career unavailable</h2>
      <p role="status">{issue} Your local career is still available.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => careerEconomyStore.downloadLocalCareerBackup()} className="rounded border border-amber-700 px-3 py-1.5">Download local backup</button>
        <button type="button" disabled={syncing} onClick={() => {
          const user=careerEconomyStore.getSnapshot().syncStatus.user;
          if (user) void careerEconomyStore.reconcileWithCloud(user);
        }} className="rounded border border-amber-700 px-3 py-1.5 disabled:opacity-50">Retry cloud connection</button>
      </div>
    </div>}
    {pending && !hidden && <>
      <h2 className="font-semibold">Choose your career save</h2>
      <p>The secure cloud career is Level {pending.level}, Farm Stage {pending.stage}, with {pending.coins} Farm Coins. Your current local career stays on this device until you choose to switch.</p>
      <p>Switching archives your local career, designs and ledger in this browser. Cloud progress and coins come from the server. Local balances and milestones cannot be transferred.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => careerEconomyStore.downloadLocalCareerBackup()} className="rounded border border-amber-700 px-3 py-1.5">Download local backup</button>
        <button type="button" onClick={() => { setHidden(true); setConfirmed(false); }} className="rounded border border-amber-700 px-3 py-1.5">Keep local for now</button>
      </div>
      <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />
        <span>I understand the cloud career will replace the active local career after a local archive is saved.</span></label>
      <button type="button" disabled={!confirmed || busy} onClick={() => void act()} className="rounded bg-amber-900 px-3 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Checking cloud career…' : 'Archive and switch to cloud'}</button>
    </>}
    {pending && hidden && <button type="button" onClick={() => setHidden(false)} className="underline">Review cloud career switch</button>}
    {message && <p role="status">{message}</p>}
    {archives.length > 0 && <details><summary className="cursor-pointer font-medium">Saved local career archives ({archives.length})</summary>
      <ul className="mt-2 space-y-2">{archives.map(archive => <li key={archive.key} className="flex flex-wrap items-center gap-2">
        <span>{new Date(archive.createdAt).toLocaleString()}</span>
        <button type="button" className="underline" onClick={() => {
          try { careerEconomyStore.downloadArchivedCareer(archive.key); }
          catch { setMessage('This archive could not be downloaded.'); }
        }}>Download</button>
        <button type="button" className="underline" onClick={() => {
          if (window.confirm('Permanently delete this local archive? Download it first if you need a copy.')) {
            try { careerEconomyStore.deleteArchivedCareer(archive.key); }
            catch { setMessage('This archive could not be deleted.'); }
          }
        }}>Delete archive</button>
      </li>)}</ul>
    </details>}
  </section>;
}
