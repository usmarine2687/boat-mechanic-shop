import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import './index.css';
import { ErrorBoundary } from './components/ErrorBoundary';
import DocumentWatchProcessor from './components/DocumentWatchProcessor';
import ScanActivity from './components/ScanActivity';
import SettingsPanels, { type SettingsTab } from './components/SettingsPanels';
import WhatsNewModal from './components/WhatsNewModal';

// Pages
import Dashboard from './pages/Dashboard';
import Customers from './pages/Customers';
import Boats from './pages/Boats';
import Engines from './pages/Engines';
import EngineStock from './pages/EngineStock';
import Parts from './pages/Parts';
import Repairs from './pages/Repairs';
import RepairForm from './pages/RepairForm';
import RepairIntakeSheet from './pages/RepairIntakeSheet';
import Financials from './pages/Financials';
import type { ShopInfo } from './types';

type AppRegion = 'drag' | 'no-drag';
type AppRegionStyle = React.CSSProperties & {
  WebkitAppRegion: AppRegion;
  appRegion: AppRegion;
};

const appRegionStyle = (appRegion: AppRegion): AppRegionStyle => ({
  WebkitAppRegion: appRegion,
  appRegion,
});

const defaultShopInfo: ShopInfo = {
  name: 'Boat Mechanic Shop',
  address: '',
  phone: '',
  email: '',
};

function App() {
  const [shopInfo, setShopInfo] = useState<ShopInfo>(defaultShopInfo);
  const [shopInfoDraft, setShopInfoDraft] = useState<ShopInfo>(defaultShopInfo);
  const [showShopInfoPrompt, setShowShopInfoPrompt] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('profile');
  const [shopInfoError, setShopInfoError] = useState<string | null>(null);

  useEffect(() => {
    const loadShopInfo = async () => {
      try {
        const appConfig = window.appConfig;
        if (!appConfig?.isShopInfoConfigured || !appConfig.getShopInfo) {
          throw new Error('Shop settings are unavailable. Reinstall or restart the application.');
        }
        const [isConfigured, savedShopInfo] = await Promise.all([
          appConfig.isShopInfoConfigured(),
          appConfig.getShopInfo(),
        ]);
        setShopInfo(savedShopInfo);
        setShopInfoDraft(savedShopInfo);
        setShowShopInfoPrompt(!isConfigured);
      } catch (error) {
        console.error('Unable to load shop information:', error);
        setShopInfoError('Unable to load shop information. Please restart the application and try again.');
        setShowShopInfoPrompt(true);
      }
    };

    loadShopInfo();
  }, []);

  const saveShopInfo = async (event: React.FormEvent) => {
    event.preventDefault();
    setShopInfoError(null);
    try {
      const saveShopInfo = window.appConfig?.setShopInfo;
      if (!saveShopInfo) {
        throw new Error('Shop settings are unavailable. Restart the application and try again.');
      }
      const savedShopInfo = await saveShopInfo(shopInfoDraft);
      setShopInfo(savedShopInfo);
      setShopInfoDraft(savedShopInfo);
      setShowShopInfoPrompt(false);
    } catch (error) {
      console.error('Unable to save shop information:', error);
      setShopInfoError(error instanceof Error ? error.message : 'Unable to save shop information.');
    }
  };

  return (
    <ErrorBoundary>
      <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <DocumentWatchProcessor />
        <div className="min-h-screen bg-[#0f0f0f] text-white">
          <header
            className="sticky top-0 z-40 border-b border-gray-800 bg-[#0b1220]/95 shadow-[0_1px_0_rgba(148,163,184,0.1)] backdrop-blur-sm"
            style={{ userSelect: 'none' }}
          >
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-1.5">
              <div
                className="flex min-w-0 flex-1 items-center gap-3"
                style={appRegionStyle('drag')}
                onDoubleClick={() => window.windowControls?.maximize?.()}
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold shadow-lg shadow-blue-500/20">B</div>
                <div className="truncate text-[10px] font-semibold uppercase tracking-[0.28em] text-slate-300">{shopInfo.name}</div>
              </div>

              <div
                className="flex items-center gap-2"
                style={{ ...appRegionStyle('no-drag'), pointerEvents: 'auto' }}
              >
                <nav className="hidden items-center gap-2 md:flex">
                  <Link to="/" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Home</Link>
                  <Link to="/financials" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Financials</Link>
                  <Link to="/customers" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Customers</Link>
                  <Link to="/boats" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Boats</Link>
                  <Link to="/engines" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Engines</Link>
                  <Link to="/engine-stock" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Engine Stock</Link>
                  <Link to="/parts" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Parts</Link>
                  <Link to="/repairs" className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-200 transition hover:border-blue-500 hover:text-white">Repairs</Link>
                </nav>

                <button
                  type="button"
                  onClick={() => {
                    setShopInfoError(null);
                    setShopInfoDraft(shopInfo);
                    setSettingsTab('profile');
                    setShowShopInfoPrompt(true);
                  }}
                  className="rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-lg text-slate-200 transition hover:border-blue-500 hover:text-white"
                  style={appRegionStyle('no-drag')}
                  aria-label="Settings"
                >
                  ⚙
                </button>

                <div className="ml-1 flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/70 p-1">
                  <button
                    type="button"
                    onClick={() => window.windowControls?.minimize?.()}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-sm text-slate-200 transition hover:bg-slate-700 hover:text-white"
                    aria-label="Minimize window"
                    style={appRegionStyle('no-drag')}
                  >
                    —
                  </button>
                  <button
                    type="button"
                    onClick={() => window.windowControls?.maximize?.()}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-sm text-slate-200 transition hover:bg-slate-700 hover:text-white"
                    aria-label="Maximize window"
                    style={appRegionStyle('no-drag')}
                  >
                    □
                  </button>
                  <button
                    type="button"
                    onClick={() => window.windowControls?.close?.()}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-lg text-slate-200 transition hover:bg-red-500/20 hover:text-red-400"
                    aria-label="Close window"
                    style={appRegionStyle('no-drag')}
                  >
                    ×
                  </button>
                </div>
              </div>
            </div>
          </header>
          <ScanActivity />

          {showShopInfoPrompt && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
              <div role="dialog" aria-modal="true" aria-label="Settings" className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-gray-700 bg-[#111827] p-5 shadow-2xl">
                <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Settings</h2>
                  <button type="button" aria-label="Close settings" onClick={() => setShowShopInfoPrompt(false)} className="text-2xl text-gray-300">×</button></div>
                <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
                  {([['profile', 'Shop Profile'], ['scanner', 'AI & Scanner'], ['billing', 'Billing & Invoices'], ['data', 'Data & Updates']] as const).map(([key, label]) =>
                    <button key={key} type="button" onClick={() => setSettingsTab(key)} aria-pressed={settingsTab === key}
                      className={`rounded-lg px-3 py-2 text-sm ${settingsTab === key ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300'}`}>{label}</button>)}
                </nav>
                {settingsTab === 'profile' ? <form onSubmit={saveShopInfo} className="space-y-3">
                <div>
                  <h2 className="text-xl font-bold text-white">Shop Information</h2>
                  <p className="mt-1 text-sm text-gray-300">These details appear on invoices and identify this shop.</p>
                </div>
                <div>
                  <label htmlFor="shop-name" className="mb-1 block text-sm font-medium text-gray-200">Shop Name</label>
                  <input
                    id="shop-name"
                    type="text"
                    autoComplete="organization"
                    required
                    value={shopInfoDraft.name}
                    onChange={event => setShopInfoDraft(previous => ({ ...previous, name: event.target.value }))}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-base text-white"
                    placeholder="Enter shop name"
                  />
                </div>
                <div>
                  <label htmlFor="shop-address" className="mb-1 block text-sm font-medium text-gray-200">Address</label>
                  <input
                    id="shop-address"
                    type="text"
                    autoComplete="street-address"
                    required
                    value={shopInfoDraft.address}
                    onChange={event => setShopInfoDraft(previous => ({ ...previous, address: event.target.value }))}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-base text-white"
                    placeholder="Street, city, state, ZIP"
                  />
                </div>
                <div>
                  <label htmlFor="shop-phone" className="mb-1 block text-sm font-medium text-gray-200">Phone Number</label>
                  <input
                    id="shop-phone"
                    type="tel"
                    autoComplete="tel"
                    required
                    value={shopInfoDraft.phone}
                    onChange={event => setShopInfoDraft(previous => ({ ...previous, phone: event.target.value }))}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-base text-white"
                    placeholder="Enter shop phone number"
                  />
                </div>
                <div>
                  <label htmlFor="shop-email" className="mb-1 block text-sm font-medium text-gray-200">Email Address</label>
                  <input
                    id="shop-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={shopInfoDraft.email}
                    onChange={event => setShopInfoDraft(previous => ({ ...previous, email: event.target.value }))}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-base text-white"
                    placeholder="Enter shop email address"
                  />
                </div>
                {shopInfoError && <p className="text-sm text-red-300" role="alert">{shopInfoError}</p>}
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShopInfoDraft(shopInfo);
                      setShowShopInfoPrompt(false);
                    }}
                    className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-gray-200 hover:border-gray-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
                  >
                    Save
                  </button>
                </div>
              </form> : <SettingsPanels key={settingsTab} tab={settingsTab} />}
              </div>
            </div>
          )}

          <WhatsNewModal />
          <main className="mx-auto max-w-7xl px-4 py-8">
            <Routes>
              <Route path="/" element={<Dashboard onOpenScannerSettings={() => { setSettingsTab('scanner'); setShowShopInfoPrompt(true); }} />} />
              <Route path="/financials" element={<Financials />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/boats" element={<Boats />} />
              <Route path="/engines" element={<Engines />} />
              <Route path="/engine-stock" element={<EngineStock />} />
              <Route path="/parts" element={<Parts />} />
              <Route path="/repairs" element={<Repairs />} />
              <Route path="/repairs/intake" element={<RepairIntakeSheet />} />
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
