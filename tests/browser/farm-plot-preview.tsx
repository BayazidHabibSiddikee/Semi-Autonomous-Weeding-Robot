import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FarmPlotPicker } from '../../src/components/FarmPlotPicker';
import type { VerifiedPlotId } from '../../src/game/verifiedFieldPhysics';
import '../../src/index.css';
function Preview() {
  const [plot, setPlot] = useState<VerifiedPlotId>('north');
  return <main className="mx-auto max-w-xl space-y-4 p-4 text-emerald-950">
    <h1 className="text-xl font-semibold">Farm plots</h1>
    <FarmPlotPicker stage={5} selected={plot} onSelect={setPlot} />
  </main>;
}
createRoot(document.getElementById('root')!).render(<Preview />);
