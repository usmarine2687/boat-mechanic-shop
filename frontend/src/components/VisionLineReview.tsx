import { useEffect, useState } from 'react';
import { invoiceVisionAPI } from '../api';
import type { VisionLineAmounts } from '../utils/visionInvoice';

interface Props {
  amounts: VisionLineAmounts;
  onChange: (amounts: VisionLineAmounts) => void;
  showInputs?: boolean;
}

export default function VisionLineReview({ amounts, onChange, showInputs = false }: Props) {
  const { qty, unit_price, line_total } = amounts;
  const key = JSON.stringify([qty, unit_price, line_total]);
  const [result, setResult] = useState({ key, status: 'checking' });
  const status = result.key === key ? result.status : 'checking';

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      invoiceVisionAPI.validate([{ qty, unit_price, line_total, validation: 'missing' }])
        .then(response => { if (active) setResult({ key, status: response.data[0] }); })
        .catch(() => { if (active) setResult({ key, status: 'error' }); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [key, qty, unit_price, line_total]);

  const field = (key: 'qty' | 'unit_price' | 'line_total', label: string) => (
    <label className="block text-xs text-gray-300">
      {label}
      <input
        type="number"
        step="any"
        value={amounts[key] ?? ''}
        onChange={event => onChange({ ...amounts, [key]: event.target.value || null })}
        className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
      />
    </label>
  );
  return (
    <div className="space-y-2 md:col-span-full">
      <div className="grid gap-2 md:grid-cols-3">
        {showInputs && field('qty', 'Invoice quantity')}
        {showInputs && field('unit_price', 'Invoice unit price')}
        {field('line_total', 'Printed line total')}
      </div>
      {status === 'checking' && <p className="text-sm text-gray-400">Checking invoice amounts...</p>}
      {status === 'missing' && <p className="text-sm text-amber-300">Invoice quantity, unit price, or line total is missing. Review this line.</p>}
      {status === 'mismatch' && <p className="text-sm text-amber-300">Quantity × unit price does not exactly match the printed line total. Review this line.</p>}
      {status === 'error' && <p className="text-sm text-red-300">Unable to validate this line. Check that the backend is running.</p>}
    </div>
  );
}

export function MissingInvoiceFields({ fields }: { fields?: string[] }) {
  if (!fields?.length) return null;
  return <p className="text-sm text-amber-300">Not found on the invoice: {fields.join(', ')}. Review these values before importing.</p>;
}
