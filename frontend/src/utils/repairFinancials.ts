import type { Repair } from '../types';

export function repairFinancials(repairs: Repair[], period: 'month' | 'year', selected: string) {
  const result = { labor: 0, parts: 0, engines: 0, tax: 0, deposits: 0, outstanding: 0 };
  for (const repair of repairs) {
    if (repair.status.toUpperCase() !== 'CANCELLED') {
      result.outstanding += repair.balance_cents;
      const recognized = repair.payments.reduce((sum, entry) => sum + entry.recognition_labor_cents
        + entry.recognition_parts_cents + entry.recognition_engine_cents + entry.recognition_tax_cents, 0)
        + (repair.financial_adjustments || []).reduce((sum, entry) => sum + entry.recognition_labor_cents
          + entry.recognition_parts_cents + entry.recognition_engine_cents + entry.recognition_tax_cents, 0);
      result.deposits += Math.max(0, repair.paid_cents - recognized);
    }
    for (const entry of repair.payments) {
      const inPeriod = period === 'month' ? entry.payment_date.slice(0, 7) === selected : entry.payment_date.slice(0, 4) === selected;
      if (!inPeriod) continue;
      result.labor += entry.recognition_labor_cents;
      result.parts += entry.recognition_parts_cents;
      result.engines += entry.recognition_engine_cents;
      result.tax += entry.recognition_tax_cents;
    }
    for (const entry of repair.financial_adjustments || []) {
      const inPeriod = period === 'month' ? entry.adjustment_date.slice(0, 7) === selected : entry.adjustment_date.slice(0, 4) === selected;
      if (!inPeriod) continue;
      result.labor += entry.recognition_labor_cents;
      result.parts += entry.recognition_parts_cents;
      result.engines += entry.recognition_engine_cents;
      result.tax += entry.recognition_tax_cents;
    }
  }
  return result;
}
