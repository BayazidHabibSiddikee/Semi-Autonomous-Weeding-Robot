import React, { useEffect, useRef, useState } from 'react';
import { getProductMetricsConsent, observeProductMetricsConsent, productMetricsConfigured, resumeProductMetrics, setProductMetricsConsent } from '../services/productMetrics';
import { openPrivacySettings, type PrivacyWindow } from '../services/privacySettings';

const contact = (import.meta.env.VITE_PRIVACY_CONTACT_EMAIL as string | undefined)?.trim();
const validContact = contact && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);

export function PrivacyFooter() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState('');
  const [exporting, setExporting] = useState(false);
  const [metricsConsent, setMetricsConsent] = useState(getProductMetricsConsent);
  useEffect(() => { resumeProductMetrics(); return observeProductMetricsConsent(setMetricsConsent); }, []);
  const open = () => {
    setMessage('');
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  useEffect(() => {
    const onHash = () => { if (window.location.hash === '#privacy') open(); };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const close = () => {
    if (window.location.hash === '#privacy') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };
  const closeDialog = () => { dialog.current?.close(); close(); };
  const settings = async () => {
    setMessage('');
    try {
      await openPrivacySettings(window as unknown as PrivacyWindow, import.meta.env.VITE_PRIVACY_CMP ?? '');
      closeDialog();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Privacy settings could not be opened.');
    }
  };
  const exportData = async () => {
    setMessage('');
    setExporting(true);
    try {
      const { downloadPlayerData } = await import('../services/playerDataExport');
      await downloadPlayerData();
      setMessage('Your cloud data download is ready.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Cloud data export failed.');
    } finally {
      setExporting(false);
    }
  };
  return <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#174D36]/15 px-3 py-1.5 text-xs text-[#526457]">
    <span>AgriFarma</span>
    <a href="#privacy" onClick={event => {
      event.preventDefault();
      window.history.replaceState(null, '', window.location.pathname + window.location.search + '#privacy');
      open();
    }} className="rounded underline underline-offset-2">Privacy and cookie settings</a>
    <dialog ref={dialog} onClose={close} aria-labelledby="privacy-title"
      className="fixed inset-0 m-auto max-h-[85vh] w-[min(92vw,38rem)] overflow-auto rounded-xl border border-[#174D36]/20 bg-white p-5 text-[#17211D] shadow-xl backdrop:bg-black/40">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h2 id="privacy-title" className="text-xl font-semibold">Privacy and cookies</h2>
          <button type="button" onClick={closeDialog} className="rounded border px-3 py-1">Close</button>
        </div>
        <p className="text-sm">AgriFarma stores career progress, robot designs and preferences in your browser. If you connect a verified account and use cloud features, account and career data are processed through Firebase.</p>
        <p className="text-sm">Model Lab sends the model requests and images you choose to Hugging Face for inference. Review the provider and model terms before uploading data. Avoid uploading personal or sensitive images.</p>
        <p className="text-sm">Optional advertising providers may use cookies or similar technologies according to your choices and applicable settings. The Android host uses Google AdMob and its privacy messaging service. Rewarded hints are optional. You can play without viewing ads.</p>
        <button type="button" onClick={() => void settings()} className="rounded-lg bg-[#174D36] px-4 py-2 text-sm font-semibold text-white">Manage advertising privacy</button>
        {productMetricsConfigured && <label className="flex items-start gap-2 rounded-lg border border-[#174D36]/20 p-3 text-sm">
          <input type="checkbox" checked={metricsConsent} onChange={e => {
            setProductMetricsConsent(e.target.checked);
          }} />
          <span><strong>Share optional product metrics</strong><br />Send session, career-level and rewarded-hint outcome counts to the game operator. No account ID is stored in the metrics records. This is separate from advertising consent. You can turn it off here at any time.</span>
        </label>}
        {message && <p role="status" className="text-sm text-amber-800">{message}</p>}
        <button type="button" disabled={exporting} onClick={() => void exportData()} className="rounded-lg border border-[#174D36] px-3 py-2 text-sm font-semibold text-[#174D36] disabled:opacity-50">
          {exporting ? 'Exporting cloud data…' : 'Export cloud data'}
        </button>
        <p className="text-sm">Cloud export requires signing in again. The JSON download includes your stored career, designs, field records and other cloud records.</p>
        <p className="text-sm">Local career archives remain in this browser until you delete them in career save management or clear this site's stored data in browser settings. Cloud account and data requests require the service operator's assistance.</p>
        <a className="text-sm underline" href="/privacy.html">Read the privacy policy</a>
        {validContact && <a className="text-sm underline" href={`mailto:${contact}`}>Contact the privacy operator</a>}
      </div>
    </dialog>
  </footer>;
}
