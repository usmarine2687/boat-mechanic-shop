import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { repairAPI } from '../api';
import type { AppUpdateState } from '../types';

interface RepairStats {
  active_repairs: number;
  awaiting_repairs: number;
  awaiting_payment: number;
  completed_this_year: number;
}

const ACTIVE_STATUSES = new Set(['OPEN', 'IN_PROGRESS']);
const AWAITING_STATUSES = new Set(['AWAITING_PARTS', 'AWAITING_WELDER', 'AWAITING_CUSTOMER']);
const PAYMENT_STATUSES = new Set(['AWAITING_PAYMENT']);

export default function Dashboard() {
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
    completed_this_year: 0,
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
        const currentYear = new Date().getFullYear();
        const activeRepairs = repairs.filter(repair => ACTIVE_STATUSES.has(repair.status)).length;
        const awaitingRepairs = repairs.filter(repair => AWAITING_STATUSES.has(repair.status)).length;
        const awaitingPayment = repairs.filter(repair => PAYMENT_STATUSES.has(repair.status)).length;
        const completedThisYear = repairs.filter(repair => {
          if (!repair.completed_at) return false;
          return new Date(repair.completed_at).getFullYear() === currentYear;
        }).length;

        setStats({
          active_repairs: activeRepairs,
          awaiting_repairs: awaitingRepairs,
          awaiting_payment: awaitingPayment,
          completed_this_year: completedThisYear,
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
      title: 'Completed This Year',
      value: stats.completed_this_year,
      color: 'bg-emerald-600',
      detail: 'Completed repairs',
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.24em] text-gray-400">Overview</p>
          <h1 className="text-4xl font-bold text-white">Dashboard</h1>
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
    </div>
  );
}
