import React, { useEffect, useMemo, useState } from 'react';
import { repairAPI } from '../api';

interface RepairFinancialSummary {
  labor_revenue: number;
  parts_revenue: number;
  total_revenue: number;
}

const toNumber = (value: unknown): number => {
  const numericValue = Number(value ?? 0);
  return Number.isFinite(numericValue) ? numericValue : 0;
};

export default function Financials() {
  const [repairs, setRepairs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    repairAPI.list(0, 1000)
      .then((res) => setRepairs(Array.isArray(res.data) ? res.data : []))
      .catch((err) => console.error('Error loading financials:', err))
      .finally(() => setLoading(false));
  }, []);

  const summary = useMemo<RepairFinancialSummary>(() => {
    return repairs.reduce(
      (acc, repair) => {
        acc.labor_revenue += toNumber(repair?.labor_subtotal);
        acc.parts_revenue += toNumber(repair?.parts_subtotal);
        acc.total_revenue += toNumber(repair?.total);
        return acc;
      },
      { labor_revenue: 0, parts_revenue: 0, total_revenue: 0 }
    );
  }, [repairs]);

  if (loading) {
    return <div className="text-white">Loading financials...</div>;
  }

  return (
    <div className="space-y-8 text-white">
      <div>
        <p className="text-sm uppercase tracking-[0.24em] text-gray-400">Operations</p>
        <h1 className="text-4xl font-bold">Financials</h1>
      </div>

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

      <div className="rounded-2xl border border-gray-800 bg-[#111827] p-6">
        <h2 className="mb-4 text-2xl font-bold">Repair Revenue Detail</h2>
        <div className="overflow-hidden rounded-lg border border-gray-700">
          <table className="w-full text-left text-sm">
            <thead className="bg-primary text-white">
              <tr>
                <th className="px-4 py-3">Job</th>
                <th className="px-4 py-3">Mechanic</th>
                <th className="px-4 py-3">Labor</th>
                <th className="px-4 py-3">Parts</th>
                <th className="px-4 py-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {repairs.map((repair) => (
                <tr key={repair.id} className="border-t border-gray-700 bg-[#111827]">
                  <td className="px-4 py-3">{repair.job_number}</td>
                  <td className="px-4 py-3">{repair.mechanic_name || 'Unassigned'}</td>
                  <td className="px-4 py-3">${toNumber(repair?.labor_subtotal).toFixed(2)}</td>
                  <td className="px-4 py-3">${toNumber(repair?.parts_subtotal).toFixed(2)}</td>
                  <td className="px-4 py-3 font-semibold">${toNumber(repair?.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
