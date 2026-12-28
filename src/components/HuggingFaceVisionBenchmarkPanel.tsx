import React, { lazy, Suspense } from 'react';

const ModelSandbox = lazy(() => import('./HuggingFaceModelSandbox').then(module => ({ default:module.HuggingFaceModelSandbox })));

/** The Weed Vision entry point uses the same real inference workflow as Engineering Lab. */
export function HuggingFaceVisionBenchmarkPanel() {
  return <section className="space-y-3">
    <h2 className="text-lg font-semibold text-[#174D36]">Vision model evaluation</h2>
    <p className="text-sm text-slate-600">Evaluate a hosted model on images you provide. Use labeled samples and review the limits before applying results to field work.</p>
    <Suspense fallback={<p role="status">Loading model evaluation…</p>}><ModelSandbox /></Suspense>
  </section>;
}
