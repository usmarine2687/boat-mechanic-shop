import { useRef, useState } from 'react';
import axios from 'axios';
import { repairAPI } from '../api';
import type { Repair } from '../types';

function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error) && typeof error.response?.data?.detail === 'string') return error.response.data.detail;
  return error instanceof Error ? error.message : String(error);
}

export default function TicketPayments({ repair, dirty, onUpdated }: {
  repair: Repair;
  dirty: boolean;
  onUpdated: (repair: Repair) => void;
}) {
  const [kind, setKind] = useState<'payment' | 'refund'>('payment');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestKey = useRef(crypto.randomUUID());
  const changed = () => { requestKey.current = crypto.randomUUID(); };

  const record = async () => {
    const match = amount.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);
    if (!match || !paymentDate) { setError('Enter a date and a positive amount with at most two decimal places.'); return; }
    const cents = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
    if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 2_000_000_000) {
      setError('Enter a valid positive amount.'); return;
    }
    setBusy(true); setError('');
    try {
      const response = await repairAPI.payment(repair.id, {
        kind, amount_cents: cents, payment_date: paymentDate, notes: notes.trim() || null,
        idempotency_key: requestKey.current,
      });
      onUpdated(response.data);
      setAmount(''); setNotes(''); changed();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  const correct = async (id: number) => {
    const reason = window.prompt('Reason for correcting this entry:');
    if (reason === null) return;
    if (!reason.trim()) { setError('A correction reason is required.'); return; }
    setBusy(true); setError('');
    try {
      const response = await repairAPI.voidPayment(repair.id, id, {
        payment_date: paymentDate, notes: reason.trim(), idempotency_key: crypto.randomUUID(),
      });
      onUpdated(response.data);
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return <section className="space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 text-white">
    <h2 className="text-xl font-bold">Payments &amp; Deposits</h2>
    <p className="text-sm text-slate-300">Status: {repair.payment_status} · Received: ${(repair.paid_cents / 100).toFixed(2)} · Balance: ${(repair.balance_cents / 100).toFixed(2)}</p>
    {dirty && <p className="text-sm text-amber-300">Save ticket changes before recording a payment. Refunds can be recorded against the saved ticket first.</p>}
    {repair.payments.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <thead><tr><th>Date</th><th>Entry</th><th>Amount</th><th>Notes</th><th /></tr></thead>
      <tbody>{repair.payments.map(entry => <tr key={entry.id} className="border-t border-slate-700">
        <td className="py-2">{entry.payment_date}</td>
        <td>{entry.reversal_of_id ? `Correction of #${entry.reversal_of_id}` : entry.kind === 'refund' ? 'Refund' : 'Payment / deposit'}</td>
        <td>{entry.kind === 'refund' ? '-' : '+'}${(entry.amount_cents / 100).toFixed(2)}</td>
        <td>{entry.notes || '—'}</td>
        <td>{!entry.reversal_of_id && !repair.payments.some(item => item.reversal_of_id === entry.id) && <button type="button" disabled={dirty || busy}
          className="text-blue-300 disabled:opacity-40" onClick={() => void correct(entry.id)}>Correct</button>}</td>
      </tr>)}</tbody>
    </table></div>}
    <div className="grid gap-3 md:grid-cols-4">
      <label className="text-sm">Type<select value={kind} onChange={event => { setKind(event.target.value as 'payment' | 'refund'); changed(); }} className="mt-1 w-full rounded border border-slate-600 bg-slate-800 p-2">
        <option value="payment">Payment / deposit</option><option value="refund">Refund</option>
      </select></label>
      <label className="text-sm">Amount<input type="number" min="0.01" step="0.01" value={amount} onChange={event => { setAmount(event.target.value); changed(); }} className="mt-1 w-full rounded border border-slate-600 bg-slate-800 p-2" /></label>
      <label className="text-sm">Date<input type="date" value={paymentDate} onChange={event => { setPaymentDate(event.target.value); changed(); }} className="mt-1 w-full rounded border border-slate-600 bg-slate-800 p-2" /></label>
      <label className="text-sm">Notes<input value={notes} onChange={event => { setNotes(event.target.value); changed(); }} className="mt-1 w-full rounded border border-slate-600 bg-slate-800 p-2" /></label>
    </div>
    <button type="button" disabled={(dirty && kind !== 'refund') || busy} onClick={() => void record()} className="rounded-lg bg-primary px-4 py-2 font-semibold disabled:opacity-40">
      {busy ? 'Saving...' : kind === 'refund' ? 'Record Refund' : 'Record Payment'}
    </button>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
  </section>;
}
