import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { staffAPI, timeclockAPI } from '../api';
import type { Expense, PayType, Repair, Staff, StaffInput, TimeEntry } from '../types';
import { ambiguousPayrollNames, calculatePayroll, payrollPeriod } from '../utils/payroll';

const labels: Record<PayType, string> = {
  owner_draw: 'Owner / Net Profit',
  weekly_salary: 'Weekly Salary',
  billable_hour: 'Per Billable Hour',
  hourly_clock: 'Hourly Clock-In/Out',
};
const emptyStaff: StaffInput = { name: '', emp_number: null, is_mechanic: false, pay_type: 'owner_draw', pay_rate: 0 };
const input = 'w-full rounded-lg border border-gray-600 bg-gray-900 px-2 py-2 text-white';
const button = 'rounded-lg bg-secondary px-3 py-2 font-semibold text-white disabled:opacity-50';

interface Props {
  staff: Staff[];
  onStaffChange: (staff: Staff[]) => void;
  repairs: Repair[];
  expenses: Expense[];
  period: 'month' | 'year';
  month: string;
  year: string;
  onPayrollChange: (total: number | null) => void;
}

export default function StaffPayroll({ staff, onStaffChange, repairs, expenses, period, month, year, onPayrollChange }: Props) {
  const [entries, setEntries] = useState<TimeEntry[] | null>(null);
  const [drafts, setDrafts] = useState<Record<number, StaffInput>>({});
  const [newStaff, setNewStaff] = useState<StaffInput>(emptyStaff);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const range = useMemo(() => {
    const valid = period === 'month' ? /^\d{4}-(0[1-9]|1[0-2])$/.test(month) : /^\d{4}$/.test(year);
    return valid ? payrollPeriod(period, month, year) : null;
  }, [period, month, year]);

  useEffect(() => {
    let active = true;
    timeclockAPI.list().then(response => { if (active) setEntries(response.data); }).catch(err => {
      if (active) setError(`Unable to load timeclock entries: ${err instanceof Error ? err.message : String(err)}`);
    });
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const ambiguousNames = useMemo(() => ambiguousPayrollNames(staff, repairs), [staff, repairs]);
  const summaries = useMemo(
    () => entries && range && !ambiguousNames.length ? calculatePayroll(staff, repairs, expenses, entries, range, now) : [],
    [staff, repairs, expenses, entries, range, now, ambiguousNames],
  );
  const total = entries && range && !ambiguousNames.length ? summaries.reduce((sum, item) => sum + item.pay, 0) : null;
  useEffect(() => { onPayrollChange(total); }, [onPayrollChange, total]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); } catch (err) {
      const detail: unknown = axios.isAxiosError(err) ? err.response?.data?.detail : null;
      setError(typeof detail === 'string' ? detail : err instanceof Error ? err.message : String(err));
    } finally { setBusy(false); }
  };
  const save = (draft: StaffInput, id?: number) => run(async () => {
    if (!draft.name.trim() || !Number.isFinite(draft.pay_rate) || draft.pay_rate < 0) {
      throw new Error('Enter a name and a valid non-negative rate.');
    }
    const response = id === undefined ? await staffAPI.create(draft) : await staffAPI.update(id, draft);
    onStaffChange(id === undefined ? [...staff, response.data] : staff.map(item => item.id === id ? response.data : item));
    if (id === undefined) setNewStaff(emptyStaff);
    else setDrafts(previous => { const updated = { ...previous }; delete updated[id]; return updated; });
    setMessage('Staff details saved.');
  });
  const clockStaff = staff.filter(member => member.pay_type === 'hourly_clock');
  const clockedIn = entries?.some(entry => entry.staff_id === Number(selected) && !entry.clock_out) ?? false;
  const clock = () => run(async () => {
    if (!selected || !entries) throw new Error('Select a staff member and wait for time entries to load.');
    const response = clockedIn ? await timeclockAPI.clockOut(Number(selected)) : await timeclockAPI.clockIn(Number(selected));
    setEntries(previous => [...(previous ?? []).filter(entry => entry.id !== response.data.id), response.data]);
    setNow(Date.now());
    setMessage(clockedIn ? 'Clocked out.' : 'Clocked in.');
  });

  const fields = (draft: StaffInput, update: (value: StaffInput) => void) => <>
    <label className="text-sm">Name<input className={input} value={draft.name} onChange={event => update({ ...draft, name: event.target.value })} /></label>
    <label className="text-sm">Emp #<input className={input} value={draft.emp_number ?? ''} onChange={event => update({ ...draft, emp_number: event.target.value || null })} /></label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.is_mechanic} onChange={event => update({ ...draft, is_mechanic: event.target.checked })} /> Mechanic</label>
    <label className="text-sm">Pay Type<select className={input} value={draft.pay_type} onChange={event => {
      const pay_type = event.target.value as PayType;
      update({ ...draft, pay_type, pay_rate: pay_type === 'owner_draw' ? 0 : draft.pay_rate });
    }}>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label className="text-sm">Rate<input className={input} type="number" min="0" step="0.01" disabled={draft.pay_type === 'owner_draw'} value={draft.pay_rate}
      onChange={event => update({ ...draft, pay_rate: event.target.valueAsNumber })} /></label>
  </>;

  return <div className="space-y-5">
    {clockStaff.length > 0 && <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-gray-800 bg-[#111827] p-5">
      <label className="text-sm">Timeclock<select className={input} value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">Select staff member</option>{clockStaff.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
      </select></label>
      <button type="button" className={button} disabled={busy || !selected || !entries} onClick={() => void clock()}>{clockedIn ? 'Clock Out' : 'Clock In'}</button>
      {selected && entries && <span className="text-sm text-gray-300">{clockedIn ? 'Currently clocked in' : 'Currently clocked out'}</span>}
    </section>}
    <section className="space-y-3 rounded-2xl border border-gray-800 bg-[#111827] p-5">
      <h2 className="text-2xl font-bold">Payroll &amp; Staff Summary</h2>
      <p className="text-sm text-gray-300">Current rates are applied to the selected period. Weekly salary is prorated by calendar days ÷ 7; clocked time is limited to the period.</p>
      {entries === null ? <p>Timeclock entries unavailable or loading.</p> : !range ? <p>Select a valid report period.</p> : ambiguousNames.length ? <p role="alert" className="text-red-300">Payroll unavailable: multiple staff share these repair names: {ambiguousNames.join(', ')}. Reassign the affected repair tickets and give each staff member a unique name.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr><th className="p-2">Staff</th><th className="p-2">Pay Type</th><th className="p-2">Tracked Hours</th><th className="p-2">Calculated Pay</th><th className="p-2">Uniform / Staff Expenses</th></tr></thead>
        <tbody>{summaries.map(({ member, hours, pay, staffExpenses }) => <tr key={member.id} className="border-t border-gray-700">
          <td className="p-2">{member.name}</td><td className="p-2">{labels[member.pay_type]}</td><td className="p-2">{hours.toFixed(2)}</td><td className="p-2">${pay.toFixed(2)}</td><td className="p-2">${staffExpenses.toFixed(2)}</td>
        </tr>)}</tbody>
        <tfoot><tr className="border-t border-gray-700 font-semibold"><td className="p-2">Total</td><td /><td /><td className="p-2">${total?.toFixed(2)}</td><td className="p-2">${summaries.reduce((sum, item) => sum + item.staffExpenses, 0).toFixed(2)}</td></tr></tfoot>
      </table></div>}
    </section>
    <section className="space-y-3 rounded-2xl border border-gray-800 bg-[#111827] p-5">
      <h2 className="text-2xl font-bold">Staff &amp; Pay Rates</h2>
      <form className="grid items-end gap-3 md:grid-cols-6" onSubmit={event => { event.preventDefault(); void save(newStaff); }}>
        {fields(newStaff, setNewStaff)}<button className={button} disabled={busy}>Add Staff</button>
      </form>
      {staff.map(member => {
        const draft = drafts[member.id] ?? member;
        return <div key={member.id} className="grid items-end gap-3 border-t border-gray-700 pt-3 md:grid-cols-6">
          {fields(draft, value => setDrafts(previous => ({ ...previous, [member.id]: value })))}
          <button type="button" className={button} disabled={busy || !drafts[member.id]} onClick={() => void save(draft, member.id)}>Save</button>
        </div>;
      })}
    </section>
    {message && <p role="status" className="text-green-300">{message}</p>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
  </div>;
}
