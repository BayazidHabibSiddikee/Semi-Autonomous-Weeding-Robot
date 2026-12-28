import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VerifiedFieldScene } from '../../src/components/VerifiedFieldScene';
import { initializeSnapGridRoverDynamics, getMechaCoreRuntime } from '../../src/game/snapGridRoverDynamics';
import { VerifiedField } from '../../src/game/verifiedField';
import '../../src/index.css';

function Preview() {
  const [field, setField] = useState<VerifiedField | null>(null);
  React.useEffect(() => {
    initializeSnapGridRoverDynamics().then(() => setField(new VerifiedField(42, 'harvest', getMechaCoreRuntime())));
  }, []);
  const [available, setAvailable] = useState(true);
  return <main className="mx-auto max-w-3xl p-4"><h1>Verified field scene preview</h1>
    {!field ? <p>Loading physics…</p> : available ? <VerifiedFieldScene field={field} onUnavailable={() => setAvailable(false)} /> : <p>WebGL unavailable</p>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Preview />);
