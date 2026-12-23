import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { repairAPI } from '../api';
import type { AppUpdateState } from '../types';
import type { AiScannerState, DocumentWatchStatus } from '../../electron/types';
import { readWatchedDocumentErrors, watchedDocumentErrorEvent } from '../utils/watchedInvoiceQueue';
import { scannerStatus } from '../utils/scannerStatus';
import { readWatchedInvoiceReviews, watchedInvoiceReviewEvent } from '../utils/watchedInvoiceQueue';
import { readWatchedPartsReviews, watchedPartsReviewEvent } from '../utils/watchedPartsQueue';
import { readWatchedExpenseReviews, watchedExpenseReviewEvent } from '../utils/watchedExpenseQueue';

const readReviewableDocuments = () => [
  ...readWatchedInvoiceReviews().filter(review => !review.saved).map(review => ({ id: review.id, fileName: review.fileName, kind: 'Engine order', to: '/engine-stock' })),
  ...readWatchedPartsReviews().filter(review => !review.saved).map(review => ({ id: review.watchedDocumentId ?? review.id, fileName: review.fileName, kind: 'Parts receipt', to: '/parts' })),
  ...readWatchedExpenseReviews().filter(review => !review.saved).map(review => ({ id: review.watchedDocumentId ?? review.id, fileName: review.fileName, kind: 'Shop expense', to: '/financials' })),
];

interface RepairStats {
  active_repairs: number;
  awaiting_repairs: number;
  awaiting_payment: number;
  completed_repairs: number;
}

const ACTIVE_STATUSES = new Set(['OPEN', 'IN_PROGRESS']);
const AWAITING_STATUSES = new Set(['AWAITING_PARTS', 'AWAITING_WELDER', 'AWAITING_CUSTOMER']);
const PAYMENT_STATUSES = new Set(['AWAITING_PAYMENT']);

export default function Dashboard({ onOpenScannerSettings }: { onOpenScannerSettings: () => void }) {
  const [scanner, setScanner] = useState<AiScannerState | null>(null);
  const [watch, setWatch] = useState<DocumentWatchStatus | null>(null);
  const [scanErrors, setScanErrors] = useState(readWatchedDocumentErrors);
  useEffect(() => {
    let active = true;
    let scannerUpdated = false;
    let watchUpdated = false;
    const stopScanner = window.aiScanner?.onStateChanged(value => { scannerUpdated = true; if (active) setScanner(value); });
    const stopWatch = window.documentWatch?.onStatusChanged?.(value => { watchUpdated = true; if (active) setWatch(value); });
    void window.aiScanner?.getState().then(value => { if (active && !scannerUpdated) setScanner(value); }).catch(console.error);
    void window.documentWatch?.getStatus?.().then(value => { if (active && !watchUpdated) setWatch(value); }).catch(console.error);
    const updateErrors = () => setScanErrors(readWatchedDocumentErrors());
    window.addEventListener(watchedDocumentErrorEvent, updateErrors);
    return () => { active = false; stopScanner?.(); stopWatch?.(); window.removeEventListener(watchedDocumentErrorEvent, updateErrors); };
  }, []);
  const scannerState = scannerStatus(scanner, watch, scanErrors);
  const [reviewDocuments, setReviewDocuments] = useState(readReviewableDocuments);
  const [showReviews, setShowReviews] = useState(false);
  useEffect(() => {
    const refresh = () => setReviewDocuments(readReviewableDocuments());
    const events = [watchedInvoiceReviewEvent, watchedPartsReviewEvent, watchedExpenseReviewEvent];
    events.forEach(name => window.addEventListener(name, refresh));
    return () => events.forEach(name => window.removeEventListener(name, refresh));
  }, []);
  const [updateState, setUpdateState] = useState<AppUpdateState>({
    availableVersion: null,
    downloading: false,
    downloadProgress: 0,
    error: null,
  });
  const [stats, setStats] = useState<RepairStats>({
    active_repairs: 0,
    awaiting_repairs: 0,
    awaiting_payment: 0,
    completed_repairs: 0,
  });

  useEffect(() => {
    const appUpdates = window.appUpdates;
    if (!appUpdates?.getState || !appUpdates.onStateChanged) return;

    let receivedUpdateEvent = false;
    const unsubscribe = appUpdates.onStateChanged((state) => {
      receivedUpdateEvent = true;
      setUpdateState(state);
    });

    appUpdates.getState()
      .then((state) => {
        if (!receivedUpdateEvent) setUpdateState(state);
      })
      .catch((err) => console.error('Error loading update status:', err));

    return unsubscribe;
  }, []);

  useEffect(() => {
    repairAPI.list(0, 1000)
      .then((res) => {
        const repairs = Array.isArray(res.data) ? res.data : [];
        const activeRepairs = repairs.filter(repair => ACTIVE_STATUSES.has(repair.status)).length;
        const awaitingRepairs = repairs.filter(repair => AWAITING_STATUSES.has(repair.status)).length;
        const awaitingPayment = repairs.filter(repair => PAYMENT_STATUSES.has(repair.status)).length;
        const completedRepairs = repairs.filter(repair => repair.status === 'COMPLETE').length;

        setStats({
          active_repairs: activeRepairs,
          awaiting_repairs: awaitingRepairs,
          awaiting_payment: awaitingPayment,
          completed_repairs: completedRepairs,
        });
      })
      .catch((err) => console.error('Error loading repairs:', err));
  }, []);

  const statCards = [
    {
      title: 'Total Repairs',
      value: stats.active_repairs,
      color: 'bg-blue-600',
      detail: 'Open & In Progress',
    },
    {
      title: 'Awaiting',
      value: stats.awaiting_repairs,
      color: 'bg-amber-600',
      detail: 'Parts / Customer / Welder',
    },
    {
      title: 'Awaiting Payment',
      value: stats.awaiting_payment,
      color: 'bg-fuchsia-600',
      detail: 'Unpaid tickets',
    },
    {
      title: 'Completed Repairs',
      value: stats.completed_repairs,
      color: 'bg-emerald-600',
      detail: 'Completed tickets',
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.24em] text-gray-400">Overview</p>
          <h1 className="text-4xl font-bold text-white">Dashboard</h1>
        </div>
        <div className="flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
        {reviewDocuments.length > 0 && (
          <button type="button" onClick={() => setShowReviews(true)} className="rounded-full border border-blue-500/50 bg-blue-500/10 px-3 py-1.5 text-sm font-semibold text-blue-200 hover:bg-blue-500/20">
            Review Documents ({reviewDocuments.length})
          </button>
        )}
        <button type="button" onClick={onOpenScannerSettings} title={scannerState.detail} className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm" aria-label={`Open AI and Scanner settings: ${scannerState.label}`}>
          <span className={`h-2.5 w-2.5 rounded-full ${scannerState.color === 'green' ? 'bg-green-400 shadow-[0_0_8px_#4ade80]' : scannerState.color === 'red' ? 'bg-red-400 shadow-[0_0_8px_#f87171]' : 'bg-yellow-400 shadow-[0_0_8px_#facc15]'}`} />
          {scannerState.label}
        </button>
        </div>
        {updateState.availableVersion && (
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              disabled={updateState.downloading}
              onClick={() => {
                window.appUpdates?.downloadAndInstall?.().catch((err) => {
                  console.error('Error downloading application update:', err);
                });
              }}
              className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-wait disabled:opacity-70"
            >
              {updateState.downloading
                ? `Downloading update... ${updateState.downloadProgress}%`
                : `Update available (v${updateState.availableVersion})`}
            </button>
            {updateState.error && (
              <p className="max-w-sm text-right text-sm text-red-300">
                Update failed: {updateState.error}. Click to retry.
              </p>
            )}
          </div>
        )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card, idx) => (
          <div key={idx} className={`${card.color} rounded-xl p-5 shadow-lg shadow-black/30`}>
            <div className="text-xs font-semibold uppercase tracking-[0.22em] text-gray-200/80">{card.title}</div>
            <div className="mt-4 text-3xl font-bold text-white">{card.value}</div>
            <div className="mt-2 text-sm text-gray-200/90">{card.detail}</div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-gray-800 bg-[#111827] p-6 shadow-lg shadow-black/20">
        <h2 className="mb-4 text-2xl font-bold text-white">Quick Actions</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Link to="/customers" className="block rounded-xl border border-blue-500/30 bg-blue-500/10 p-4 text-center transition hover:bg-blue-500/20">
            <p className="text-lg font-semibold text-white">Customers</p>
          </Link>
          <Link to="/boats" className="block rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center transition hover:bg-emerald-500/20">
            <p className="text-lg font-semibold text-white">Boats</p>
          </Link>
          <Link to="/repairs/new" className="block rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 text-center transition hover:bg-violet-500/20">
            <p className="text-lg font-semibold text-white">Create New Repair</p>
          </Link>
        </div>
      </div>

      {showReviews && reviewDocuments.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Documents to review">
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-gray-700 bg-[#111827] p-6 text-white">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold">Documents to Review</h2>
              <button type="button" onClick={() => setShowReviews(false)} className="rounded border border-gray-600 px-3 py-1 text-sm">Close</button>
            </div>
            <ul className="space-y-2">
              {reviewDocuments.map(document => (
                <li key={`${document.kind}-${document.id}`} className="flex items-center justify-between gap-3 rounded-lg bg-gray-900 px-3 py-2">
                  <div className="min-w-0">
                    <p className="break-all font-medium">{document.fileName}</p>
                    <p className="text-sm text-gray-400">{document.kind}</p>
                  </div>
                  <Link to={document.to} className="shrink-0 rounded border border-blue-500/50 px-3 py-1 text-sm font-semibold text-blue-200 hover:bg-blue-500/10">Review</Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
