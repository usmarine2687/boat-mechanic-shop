import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import './index.css';
import { ErrorBoundary } from './components/ErrorBoundary';

// Pages
import Dashboard from './pages/Dashboard';
import Customers from './pages/Customers';
import Boats from './pages/Boats';
import Engines from './pages/Engines';
import Parts from './pages/Parts';
import Repairs from './pages/Repairs';
import RepairForm from './pages/RepairForm';
import Financials from './pages/Financials';

function App() {
  const [businessName, setBusinessName] = useState('Boat Mechanic Shop');
  const [businessNameDraft, setBusinessNameDraft] = useState('Boat Mechanic Shop');
  const [showBusinessNamePrompt, setShowBusinessNamePrompt] = useState(false);

  useEffect(() => {
    const loadBusinessName = async () => {
      const isConfigured = await (window as any).appConfig?.isBusinessNameConfigured?.() ?? false;
      const nextName = await (window as any).appConfig?.getBusinessName?.() ?? 'Boat Mechanic Shop';
      const normalized = String(nextName || 'Boat Mechanic Shop').trim() || 'Boat Mechanic Shop';
      setBusinessName(normalized);
      setBusinessNameDraft(normalized);
      setShowBusinessNamePrompt(!isConfigured);
    };

    loadBusinessName();
  }, []);

  const saveBusinessName = async () => {
    const nextName = businessNameDraft.trim() || 'Boat Mechanic Shop';
    const savedName = await (window as any).appConfig?.setBusinessName?.(nextName) ?? nextName;
    setBusinessName(savedName);
    setBusinessNameDraft(savedName);
    setShowBusinessNamePrompt(false);
  };

  return (
    <ErrorBoundary>
      <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <div className="min-h-screen bg-[#0f0f0f] text-white">
          <header
            className="sticky top-0 z-40 border-b border-gray-800 bg-[#0b1220]/95 shadow-[0_1px_0_rgba(148,163,184,0.1)] backdrop-blur-sm"
            style={{ userSelect: 'none' }}
          >
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-1.5">
              <div
                className="flex min-w-0 flex-1 items-center gap-3"
                style={{ ['WebkitAppRegion' as any]: 'drag', ['appRegion' as any]: 'drag' }}
                onDoubleClick={() => (window as any).windowControls?.maximize?.()}
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold shadow-lg shadow-blue-500/20">B</div>
                <div className="truncate text-[10px] font-semibold uppercase tracking-[0.28em] text-slate-300">{businessName}</div>
              </div>

              <div
                className="flex items-center gap-2"
                style={{ ['WebkitAppRegion' as any]: 'no-drag', ['appRegion' as any]: 'no-drag', pointerEvents: 'auto' }}
              >
                <nav className="hidden items-center gap-2 md:flex">
                  <Link to="/" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Home</Link>
                  <Link to="/financials" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Financials</Link>
                  <Link to="/customers" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Customers</Link>
                  <Link to="/repairs" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Repairs</Link>
                </nav>

                <button
                  type="button"
                  onClick={() => setShowBusinessNamePrompt(true)}
                  className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white"
                  style={{ ['WebkitAppRegion' as any]: 'no-drag', ['appRegion' as any]: 'no-drag' }}
                >
                  Name
                </button>

                <div className="ml-1 flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/70 p-1">
                  <button
                    type="button"
                    onClick={() => (window as any).windowControls?.minimize?.()}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-sm text-slate-200 transition hover:bg-slate-700 hover:text-white"
                    aria-label="Minimize window"
                    style={{ ['WebkitAppRegion' as any]: 'no-drag', ['appRegion' as any]: 'no-drag' }}
                  >
                    —
                  </button>
                  <button
                    type="button"
                    onClick={() => (window as any).windowControls?.maximize?.()}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-sm text-slate-200 transition hover:bg-slate-700 hover:text-white"
                    aria-label="Maximize window"
                    style={{ ['WebkitAppRegion' as any]: 'no-drag', ['appRegion' as any]: 'no-drag' }}
                  >
                    □
                  </button>
                  <button
                    type="button"
                    onClick={() => (window as any).windowControls?.close?.()}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-lg text-slate-200 transition hover:bg-red-500/20 hover:text-red-400"
                    aria-label="Close window"
                    style={{ ['WebkitAppRegion' as any]: 'no-drag', ['appRegion' as any]: 'no-drag' }}
                  >
                    ×
                  </button>
                </div>
              </div>
            </div>
          </header>

          {showBusinessNamePrompt && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
              <div className="w-full max-w-md rounded-2xl border border-gray-700 bg-[#111827] p-5 shadow-2xl">
                <h2 className="mb-3 text-xl font-bold text-white">Business Name</h2>
                <p className="mb-4 text-sm text-gray-300">Set the name shown in the app and on the splash screen.</p>
                <input
                  type="text"
                  value={businessNameDraft}
                  onChange={(event) => setBusinessNameDraft(event.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-base text-white"
                  placeholder="Enter business name"
                />
                <div className="mt-5 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setBusinessNameDraft(businessName);
                      setShowBusinessNamePrompt(false);
                    }}
                    className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-gray-200 hover:border-gray-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveBusinessName}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          )}

          <main className="mx-auto max-w-7xl px-4 py-8">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/financials" element={<Financials />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/boats" element={<Boats />} />
              <Route path="/engines" element={<Engines />} />
              <Route path="/parts" element={<Parts />} />
              <Route path="/repairs" element={<Repairs />} />
              <Route path="/repairs/new" element={<RepairForm />} />
              <Route path="/repairs/:id" element={<RepairForm />} />
            </Routes>
          </main>
        </div>
      </Router>
    </ErrorBoundary>
  );
}

export default App;
