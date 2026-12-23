import { useEffect, useState } from 'react';
import type { AiScannerState } from '../../electron/types';

export default function LocalAiScannerSetup() {
  const [state, setState] = useState<AiScannerState>({ phase: 'checking', message: 'Checking the local AI scanner...', progress: null });
  const [setupError, setSetupError] = useState<string | null>(null);

  useEffect(() => {
    const scanner = window.aiScanner;
    if (!scanner) {
      setState({ phase: 'unsupported', message: 'Automatic AI scanner setup is available in the Windows desktop app.', progress: null });
      return;
    }
    let active = true;
    let receivedUpdate = false;
    const unsubscribe = scanner.onStateChanged(update => {
      receivedUpdate = true;
      if (active) setState(update);
    });
    scanner.getState()
      .then(update => { if (active && !receivedUpdate) setState(update); })
      .catch(error => { if (active) setSetupError(error instanceof Error ? error.message : String(error)); });
    return () => { active = false; unsubscribe(); };
  }, []);

  const busy = ['checking', 'starting', 'downloading_runtime', 'installing_runtime', 'downloading_model'].includes(state.phase);
  const canSetup = state.phase === 'missing' || state.phase === 'error' || state.phase === 'ready';

  return (
    <section className="space-y-3 rounded-2xl border border-gray-800 bg-[#111827] p-5">
      <h2 className="text-xl font-bold">Local AI Scanner</h2>
      <p className="text-sm text-gray-300">
        One-time setup downloads the scanner runtime and vision model (about 8 GB). An internet connection and sufficient disk space are required. Invoice processing stays on this computer.
      </p>
      <p className={`text-sm ${state.phase === 'error' ? 'text-red-200' : 'text-gray-300'}`} role="status">{state.message}</p>
      {setupError && <p className="text-sm text-red-200" role="alert">{setupError}</p>}
      {busy && state.progress !== null && (
        <div>
          <progress className="w-full" max={100} value={state.progress} aria-label="Local AI scanner setup progress" />
          <p className="text-sm text-gray-300">{state.progress}%</p>
        </div>
      )}
      {busy && state.progress === null && <progress className="w-full" aria-label="Local AI scanner setup in progress" />}
        <button
          type="button"
          disabled={!canSetup}
          onClick={() => {
            if (state.phase === 'ready' && !window.confirm('Restarting the scanner will interrupt any active scans. Continue?')) return;
            setSetupError(null);
            window.aiScanner?.setup().catch(error => setSetupError(error instanceof Error ? error.message : String(error)));
          }}
          className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-opacity-90 disabled:opacity-50"
        >
          {state.phase === 'ready' ? 'Restart / Check Ollama Scanner' : 'Start / Repair Ollama Scanner'}
        </button>
    </section>
  );
}
