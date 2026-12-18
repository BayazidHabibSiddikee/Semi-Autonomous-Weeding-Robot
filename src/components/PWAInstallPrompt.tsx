import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Download and install AgriFarma as a standalone desktop or mobile app"
        className="px-2.5 py-1.5 rounded-md border border-[#174D36]/25 bg-white hover:bg-[#EEF6F0] text-[#174D36] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install Game</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        title="Install AgriFarma on desktop or mobile for offline play"
        className="px-2.5 py-1.5 rounded-md border border-[#174D36]/20 bg-white hover:bg-[#F3F8F5] text-[#174D36] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden lg:inline">Install App</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install AgriFarma Offline App"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#174D36]/15 bg-white p-5 text-[#17211D] shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold">Download &amp; Install AgriFarma</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1 rounded text-[#526457] hover:text-[#17211D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <p className="text-sm text-[#526457] leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.<br />
                3. Launch AgriFarma directly with cached 3D assets and automatic Firebase cloud sync when online.
              </p>
            ) : (
              <p className="text-sm text-[#526457] leading-relaxed">
                Open your browser&apos;s address bar or menu and choose <strong>Install AgriFarma</strong> (or <strong>Add to Desktop / Home Screen</strong>). Your farm career, Farm Coins, and custom rover blueprints are saved locally and sync to Firebase whenever you sign in online.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 rounded-md bg-[#174D36] hover:bg-[#123d2b] text-white text-xs font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-md border border-amber-700/30 bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Local saves active, will sync to Firebase when online</span>
    </div>
  );
};
