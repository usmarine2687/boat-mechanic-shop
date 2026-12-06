import React, { useEffect, useMemo, useState } from 'react';
import { mechanicAPI, repairAPI } from '../api';
import type { Mechanic, Repair } from '../types';

type ReportPeriod = 'month' | 'year';

interface RepairFinancialSummary {
  labor_revenue: number;
  parts_revenue: number;
  total_revenue: number;
}

const PAYMENT_READY_STATUSES = new Set(['AWAITING_PAYMENT', 'AWAITING_PICKUP', 'COMPLETE']);

const toNumber = (value: unknown): number => {
  const numericValue = Number(value ?? 0);
  return Number.isFinite(numericValue) ? numericValue : 0;
};

function getCurrentMonth(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface MechanicPeriodSummary {
  name: string;
  hours: number;
  ratedHours: number;
  pay: number;
  hasUnratedHours: boolean;
}

export default function Financials() {
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [newMechanicName, setNewMechanicName] = useState('');
  const [newMechanicRate, setNewMechanicRate] = useState('');
  const [rateDrafts, setRateDrafts] = useState<Record<number, string>>({});
  const [creatingMechanic, setCreatingMechanic] = useState(false);
  const [savingMechanicId, setSavingMechanicId] = useState<number | null>(null);
  const [mechanicError, setMechanicError] = useState<string | null>(null);
  const [mechanicMessage, setMechanicMessage] = useState<string | null>(null);

  useEffect(() => {
    const loadFinancialData = async () => {
      try {
        const [repairResponse, mechanicResponse] = await Promise.all([
          repairAPI.list(0, 1000),
          mechanicAPI.list(),
        ]);
        setRepairs(Array.isArray(repairResponse.data) ? repairResponse.data : []);
        setMechanics(mechanicResponse.data);
        const drafts: Record<number, string> = {};
        mechanicResponse.data.forEach(mechanic => {
          drafts[mechanic.id] = String(mechanic.pay_rate);
        });
        setRateDrafts(drafts);
      } catch (error) {
        console.error('Error loading financial data:', error);
        setLoadError(`Unable to load financial data. ${getErrorMessage(error)}`);
      } finally {
        setLoading(false);
      }
    };

    loadFinancialData();
  }, []);

  const periodRepairs = useMemo(() => repairs.filter(repair => {
    if (!repair.payment_ready_at || !PAYMENT_READY_STATUSES.has(repair.status.toUpperCase())) {
      return false;
    }

    const paymentMonth = repair.payment_ready_at.slice(0, 7);
    return period === 'month'
      ? paymentMonth === selectedMonth
      : paymentMonth.startsWith(`${selectedYear}-`);
  }), [period, repairs, selectedMonth, selectedYear]);

  const summary = useMemo<RepairFinancialSummary>(() => {
    return periodRepairs.reduce(
      (acc, repair) => {
        acc.labor_revenue += toNumber(repair.labor_subtotal);
        acc.parts_revenue += toNumber(repair.parts_subtotal);
        acc.total_revenue += toNumber(repair.total);
        return acc;
      },
      { labor_revenue: 0, parts_revenue: 0, total_revenue: 0 }
    );
  }, [periodRepairs]);

  const mechanicSummaries = useMemo(() => {
    const summaries = new Map<string, MechanicPeriodSummary>();
    periodRepairs.forEach(repair => {
      const name = repair.mechanic_name?.trim();
      if (!name) return;

      const summary = summaries.get(name) ?? {
        name,
        hours: 0,
        ratedHours: 0,
        pay: 0,
        hasUnratedHours: false,
      };
      const hours = toNumber(repair.labor_hours);
      summary.hours += hours;

      if (repair.mechanic_pay_rate == null) {
        summary.hasUnratedHours = true;
      } else {
        summary.ratedHours += hours;
        summary.pay += hours * toNumber(repair.mechanic_pay_rate);
      }

      summaries.set(name, summary);
    });

    return Array.from(summaries.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [periodRepairs]);

  const totalBillableHours = mechanicSummaries.reduce((total, summary) => total + summary.hours, 0);
  const mechanicPayTotal = mechanicSummaries.reduce((total, summary) => total + summary.pay, 0);
  const hasUnratedMechanicHours = mechanicSummaries.some(summary => summary.hasUnratedHours);

  const createMechanic = async (event: React.FormEvent) => {
    event.preventDefault();
    setMechanicError(null);
    setMechanicMessage(null);
    const payRate = Number(newMechanicRate);
    if (!newMechanicName.trim() || !Number.isFinite(payRate) || payRate < 0) {
      setMechanicError('Enter a mechanic name and a valid non-negative hourly pay rate.');
      return;
    }

    setCreatingMechanic(true);
    try {
      const response = await mechanicAPI.create({
        name: newMechanicName.trim(),
        pay_rate: payRate,
      });
      setMechanics(previous =>
        [...previous, response.data].sort((a, b) => a.name.localeCompare(b.name))
      );
      setRateDrafts(previous => ({ ...previous, [response.data.id]: String(response.data.pay_rate) }));
      setNewMechanicName('');
      setNewMechanicRate('');
      setMechanicMessage(`${response.data.name} added to mechanic pay rates.`);
    } catch (error) {
      console.error('Error creating mechanic pay rate:', error);
      setMechanicError(`Unable to add mechanic. ${getErrorMessage(error)}`);
    } finally {
      setCreatingMechanic(false);
    }
  };

  const saveMechanicRate = async (mechanic: Mechanic) => {
    setMechanicError(null);
    setMechanicMessage(null);
    const payRate = Number(rateDrafts[mechanic.id]);
    if (!Number.isFinite(payRate) || payRate < 0) {
      setMechanicError('Enter a valid non-negative hourly pay rate.');
      return;
    }

    setSavingMechanicId(mechanic.id);
    try {
      const response = await mechanicAPI.update(mechanic.id, { pay_rate: payRate });
      setMechanics(previous => previous.map(item =>
        item.id === mechanic.id ? response.data : item
      ));
      setRateDrafts(previous => ({ ...previous, [mechanic.id]: String(response.data.pay_rate) }));
      setMechanicMessage(`${mechanic.name}'s rate was updated. Existing repair rate snapshots were preserved.`);
    } catch (error) {
      console.error('Error updating mechanic pay rate:', error);
      setMechanicError(`Unable to update mechanic rate. ${getErrorMessage(error)}`);
    } finally {
      setSavingMechanicId(null);
    }
  };

  if (loading) {
    return <div className="text-white">Loading financials...</div>;
  }

  return (
    <div className="space-y-8 text-white">
      <div>
        <p className="text-sm uppercase tracking-[0.24em] text-gray-400">Operations</p>
        <h1 className="text-4xl font-bold">Financials</h1>
      </div>

      {loadError && <p className="rounded-lg bg-red-950 p-3 text-red-200" role="alert">{loadError}</p>}

      <section className="flex flex-wrap items-end gap-4 rounded-2xl border border-gray-800 bg-[#111827] p-5">
        <div>
          <label htmlFor="financial-period" className="mb-1 block text-sm font-semibold text-gray-200">
            Report period
          </label>
          <select
            id="financial-period"
            value={period}
            onChange={event => setPeriod(event.target.value as ReportPeriod)}
            className="rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
          >
            <option value="month">Month</option>
            <option value="year">Year</option>
          </select>
        </div>
        {period === 'month' ? (
          <div>
            <label htmlFor="financial-month" className="mb-1 block text-sm font-semibold text-gray-200">
              Month
            </label>
            <input
              id="financial-month"
              type="month"
              value={selectedMonth}
              onChange={event => setSelectedMonth(event.target.value)}
              className="rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="financial-year" className="mb-1 block text-sm font-semibold text-gray-200">
              Year
            </label>
            <input
              id="financial-year"
              type="number"
              min="2000"
              max="2100"
              value={selectedYear}
              onChange={event => setSelectedYear(event.target.value)}
              className="w-36 rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
            />
          </div>
        )}
        <p className="text-sm text-gray-300">
          Revenue includes tickets with an awaiting-payment date that are awaiting payment, awaiting pickup, or complete.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl bg-cyan-600 p-6 shadow-lg">
          <div className="text-xs uppercase tracking-[0.22em] text-cyan-100">Labor Revenue</div>
          <div className="mt-4 text-3xl font-bold">${summary.labor_revenue.toFixed(2)}</div>
        </div>
        <div className="rounded-xl bg-violet-600 p-6 shadow-lg">
          <div className="text-xs uppercase tracking-[0.22em] text-violet-100">Parts Revenue</div>
          <div className="mt-4 text-3xl font-bold">${summary.parts_revenue.toFixed(2)}</div>
        </div>
        <div className="rounded-xl bg-emerald-600 p-6 shadow-lg">
          <div className="text-xs uppercase tracking-[0.22em] text-emerald-100">Total Revenue</div>
          <div className="mt-4 text-3xl font-bold">${summary.total_revenue.toFixed(2)}</div>
        </div>
      </div>

      <section className="rounded-2xl border border-gray-800 bg-[#111827] p-6">
        <div className="mb-4">
          <div>
            <h2 className="text-2xl font-bold">Mechanic Pay Summary</h2>
            <p className="mt-1 text-sm text-gray-300">
              Hours and pay are totaled by mechanic for the selected period. Pay uses the rate saved on each repair; the displayed rate is a weighted average if it changed during the period.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-gray-700">
          <table className="w-full text-left text-sm">
            <thead className="bg-primary text-white">
              <tr>
                <th className="px-4 py-3">Mechanic</th>
                <th className="px-4 py-3">Hours</th>
                <th className="px-4 py-3">Average Pay Rate / Hour</th>
                <th className="px-4 py-3">Mechanic Pay</th>
              </tr>
            </thead>
            <tbody>
              {mechanicSummaries.map(summary => {
                const averagePayRate = summary.ratedHours > 0
                  ? summary.pay / summary.ratedHours
                  : null;
                return (
                  <tr key={summary.name} className="border-t border-gray-700 bg-[#111827]">
                    <td className="px-4 py-3">{summary.name}</td>
                    <td className="px-4 py-3">{summary.hours.toFixed(2)}</td>
                    <td className="px-4 py-3">
                      {averagePayRate == null ? 'Rate not set' : `$${averagePayRate.toFixed(2)}`}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      ${summary.pay.toFixed(2)}{summary.hasUnratedHours ? '*' : ''}
                    </td>
                  </tr>
                );
              })}
              {mechanicSummaries.length === 0 && (
                <tr className="border-t border-gray-700 bg-[#111827]">
                  <td colSpan={4} className="px-4 py-6 text-center text-gray-300">
                    No mechanic-assigned hours in this period.
                  </td>
                </tr>
              )}
            </tbody>
            {mechanicSummaries.length > 0 && (
              <tfoot className="border-t border-gray-700 bg-gray-900 font-semibold">
                <tr>
                  <td className="px-4 py-3">Period Total</td>
                  <td className="px-4 py-3">{totalBillableHours.toFixed(2)}</td>
                  <td className="px-4 py-3">—</td>
                  <td className="px-4 py-3">${mechanicPayTotal.toFixed(2)}{hasUnratedMechanicHours ? '*' : ''}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {hasUnratedMechanicHours && (
          <p className="mt-3 text-sm text-amber-200">
            * Pay totals exclude hours from tickets without a saved mechanic pay rate.
          </p>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-gray-800 bg-[#111827] p-6">
        <div>
          <h2 className="text-2xl font-bold">Mechanic Pay Rates</h2>
          <p className="mt-1 text-sm text-gray-300">
            Set each mechanic’s pay per billable hour. This is separate from the labor rate charged to customers.
          </p>
        </div>

        <form onSubmit={createMechanic} className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_1fr_auto]">
          <div>
            <label htmlFor="new-mechanic-name" className="mb-1 block text-sm font-semibold">Mechanic name</label>
            <input
              id="new-mechanic-name"
              type="text"
              value={newMechanicName}
              onChange={event => setNewMechanicName(event.target.value)}
              required
              className="w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label htmlFor="new-mechanic-rate" className="mb-1 block text-sm font-semibold">Pay per billable hour</label>
            <input
              id="new-mechanic-rate"
              type="number"
              min="0"
              step="0.01"
              value={newMechanicRate}
              onChange={event => setNewMechanicRate(event.target.value)}
              required
              className="w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
            />
          </div>
          <button
            type="submit"
            disabled={creatingMechanic}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creatingMechanic ? 'Adding...' : 'Add Mechanic'}
          </button>
        </form>

        {mechanics.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-gray-700">
            <table className="w-full text-left text-sm">
              <thead className="bg-primary text-white">
                <tr>
                  <th className="px-4 py-3">Mechanic</th>
                  <th className="px-4 py-3">Pay per Billable Hour</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {mechanics.map(mechanic => (
                  <tr key={mechanic.id} className="border-t border-gray-700 bg-[#111827]">
                    <td className="px-4 py-3">{mechanic.name}</td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`${mechanic.name} pay per billable hour`}
                        value={rateDrafts[mechanic.id] ?? String(mechanic.pay_rate)}
                        onChange={event => setRateDrafts(previous => ({
                          ...previous,
                          [mechanic.id]: event.target.value,
                        }))}
                        className="w-40 rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => saveMechanicRate(mechanic)}
                        disabled={savingMechanicId === mechanic.id}
                        className="rounded-lg bg-secondary px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingMechanicId === mechanic.id ? 'Saving...' : 'Save Rate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-gray-300">No mechanic rates configured yet.</p>
        )}

        {mechanicMessage && <p className="text-sm text-green-300" role="status">{mechanicMessage}</p>}
        {mechanicError && <p className="text-sm text-red-300" role="alert">{mechanicError}</p>}
      </section>
    </div>
  );
}
