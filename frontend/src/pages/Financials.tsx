import React, { useEffect, useMemo, useState } from 'react';
import { distributorAPI, expenseAPI, repairAPI, staffAPI } from '../api';
import type { Distributor, Expense, Repair, Staff } from '../types';
import StaffPayroll from '../components/StaffPayroll';
import {
  markWatchedExpenseReviewSaved,
  queueWatchedExpenseReview,
  readWatchedExpenseReviews,
  removeWatchedExpenseReview,
  updateWatchedExpenseReviewDraft,
  watchedExpenseReviewEvent,
  type WatchedExpenseReview,
} from '../utils/watchedExpenseQueue';
import { queueWatchedInvoiceReview } from '../utils/watchedInvoiceQueue';
import { queueWatchedPartsReview } from '../utils/watchedPartsQueue';
import type { ScannedExpenseDraft } from '../utils/supplierDocumentParser';
import VisionLineReview, { MissingInvoiceFields } from '../components/VisionLineReview';
import { withoutVisionAmounts } from '../utils/visionInvoice';
import { repairFinancials } from '../utils/repairFinancials';

type ReportPeriod = 'month' | 'year';

const PAYMENT_READY_STATUSES = new Set(['AWAITING_PAYMENT', 'AWAITING_PICKUP', 'COMPLETE']);

const toNumber = (value: unknown): number => {
  const numericValue = Number(value ?? 0);
  return Number.isFinite(numericValue) ? numericValue : 0;
};

function getCurrentMonth(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
}

function getCurrentDate(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function loadAll<T>(fetch: (skip: number, limit: number) => Promise<{ data: T[] }>): Promise<T[]> {
  const result: T[] = [];
  const limit = 500;
  for (;;) {
    const response = await fetch(result.length, limit);
    result.push(...response.data);
    if (response.data.length < limit) return result;
  }
}

interface ExpenseReviewItem {
  id: string;
  fileName: string;
  watchedDocumentId?: string;
  draft: ScannedExpenseDraft;
}

export default function Financials() {
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [distributors, setDistributors] = useState<Distributor[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [payrollTotal, setPayrollTotal] = useState<number | null>(null);
  const [expenseDate, setExpenseDate] = useState(getCurrentDate);
  const [expenseCategory, setExpenseCategory] = useState('Other');
  const [expenseDescription, setExpenseDescription] = useState('');
  const [expenseVendor, setExpenseVendor] = useState('');
  const [expenseDistributorId, setExpenseDistributorId] = useState('');
  const [expenseEmployeeId, setExpenseEmployeeId] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseNotes, setExpenseNotes] = useState('');
  const [creatingExpense, setCreatingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [expenseMessage, setExpenseMessage] = useState<string | null>(null);
  const [expenseReviewQueue, setExpenseReviewQueue] = useState<ExpenseReviewItem[]>(() =>
    readWatchedExpenseReviews()
      .filter(review => !review.saved)
      .map(review => ({ ...review, draft: review.draft }))
  );
  const [scanningExpense, setScanningExpense] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const scanInputRef = React.useRef<HTMLInputElement>(null);
  const activeExpenseReview = expenseReviewQueue[0];

  useEffect(() => {
    const loadFinancialData = async () => {
      try {
        const [repairResponse, staffResponse, expenseResponse, distributorResponse] = await Promise.all([
          loadAll(repairAPI.list),
          staffAPI.list(),
          loadAll(expenseAPI.list),
          distributorAPI.list(),
        ]);
        setRepairs(repairResponse);
        setStaff(staffResponse.data);
        setExpenses(expenseResponse);
        setDistributors(distributorResponse.data);
      } catch (error) {
        console.error('Error loading financial data:', error);
        setLoadError(`Unable to load financial data. ${getErrorMessage(error)}`);
      } finally {
        setLoading(false);
      }
    };

    loadFinancialData();
  }, []);

  useEffect(() => {
    const onReviewReady = (event: Event) => {
      const review = (event as CustomEvent<WatchedExpenseReview>).detail;
      if (!review) return;
      setExpenseReviewQueue(previous => previous.some(item => item.id === review.id
        || (review.watchedDocumentId !== undefined && item.watchedDocumentId === review.watchedDocumentId))
        ? previous
        : [...previous, review]
      );
    };
    window.addEventListener(watchedExpenseReviewEvent, onReviewReady);
    return () => window.removeEventListener(watchedExpenseReviewEvent, onReviewReady);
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

  const periodExpenses = useMemo(() => expenses.filter(expense => (
    period === 'month'
      ? expense.expense_date.slice(0, 7) === selectedMonth
      : expense.expense_date.startsWith(`${selectedYear}-`)
  )), [expenses, period, selectedMonth, selectedYear]);

  const expenseTotal = periodExpenses.reduce((total, expense) => total + toNumber(expense.amount), 0);
  const expensesByCategory = useMemo(() => {
    const categories = new Map<string, number>();
    periodExpenses.forEach(expense => {
      categories.set(expense.category, (categories.get(expense.category) ?? 0) + toNumber(expense.amount));
    });
    return Array.from(categories.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [periodExpenses]);
  const expensesByDistributor = useMemo(() => {
    const distributors = new Map<string, number>();
    periodExpenses.forEach(expense => {
      const name = expense.distributor_name || 'Shop / unassigned';
      distributors.set(name, (distributors.get(name) ?? 0) + toNumber(expense.amount));
    });
    return Array.from(distributors.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [periodExpenses]);
  const sortedPeriodExpenses = useMemo(() => [...periodExpenses].sort((a, b) => (
    (a.distributor_name || 'Shop / unassigned').localeCompare(b.distributor_name || 'Shop / unassigned')
    || b.expense_date.localeCompare(a.expense_date)
    || b.id - a.id
  )), [periodExpenses]);

  const summary = useMemo(
    () => repairFinancials(repairs, period, period === 'month' ? selectedMonth : selectedYear),
    [repairs, period, selectedMonth, selectedYear],
  );

  const createExpense = async (event: React.FormEvent) => {
    event.preventDefault();
    setExpenseError(null);
    setExpenseMessage(null);
    const amount = Number(expenseAmount);
    if (!expenseDate || !expenseCategory || !expenseDescription.trim() || !Number.isFinite(amount) || amount <= 0) {
      setExpenseError('Enter an expense date, category, description, and a valid amount greater than zero.');
      return;
    }

    setCreatingExpense(true);
    try {
      const response = await expenseAPI.create({
        expense_date: expenseDate,
        category: expenseCategory,
        description: expenseDescription.trim(),
        vendor: expenseVendor.trim() || null,
        amount,
        notes: expenseNotes.trim() || null,
        distributor_id: expenseDistributorId ? Number(expenseDistributorId) : null,
        staff_id: expenseEmployeeId ? Number(expenseEmployeeId) : null,
      });
      setExpenses(previous => [response.data, ...previous]);
      setExpenseDate(getCurrentDate());
      setExpenseCategory('Other');
      setExpenseDescription('');
      setExpenseVendor('');
      setExpenseDistributorId('');
      setExpenseEmployeeId('');
      setExpenseAmount('');
      setExpenseNotes('');
      setExpenseMessage('Expense added to Financials.');
    } catch (error) {
      console.error('Error adding shop expense:', error);
      setExpenseError(`Unable to add expense. ${getErrorMessage(error)}`);
    } finally {
      setCreatingExpense(false);
    }
  };

  const scanExpenseDocument = async (file: File | undefined) => {
    if (!file) return;
    setScanningExpense(true);
    setExpenseError(null);
    setExpenseMessage(null);
    setScanProgress(`Preparing ${file.name} for local vision extraction...`);
    try {
      const { scanSupplierInvoice } = await import('../utils/scanSupplierInvoice');
      const classified = await scanSupplierInvoice(file, setScanProgress);
      if (classified.type === 'shop_expense') {
        queueWatchedExpenseReview({
          id: `manual-expense-${Date.now()}-${Math.random()}`,
          fileName: file.name,
          draft: classified.draft,
        });
        if (classified.draft.items.length === 0) {
          setExpenseError('No expense amounts were recognized. Review the extracted data and add the invoice charges manually.');
        }
      } else if (classified.type === 'engine_order') {
        queueWatchedInvoiceReview({
          id: `manual-engine-${Date.now()}-${Math.random()}`,
          fileName: file.name,
          draft: classified.draft,
        });
        setExpenseMessage('Recognized as an engine purchase. Open Engine Stock to review it.');
      } else {
        queueWatchedPartsReview({
          id: `manual-parts-${Date.now()}-${Math.random()}`,
          fileName: file.name,
          draft: classified.draft,
        });
        setExpenseMessage('Recognized as a parts receipt or outsourced service. Open Parts to review it.');
      }
    } catch (error) {
      setExpenseError(error instanceof Error ? error.message : String(error));
    } finally {
      setScanningExpense(false);
      setScanProgress('');
      if (scanInputRef.current) scanInputRef.current.value = '';
    }
  };

  const updateScannedExpense = (update: (draft: ScannedExpenseDraft) => ScannedExpenseDraft) => {
    if (!activeExpenseReview) return;
    const updatedDraft = update(activeExpenseReview.draft);
    setExpenseReviewQueue(previous => previous.map((item, index) =>
      index === 0 ? { ...item, draft: updatedDraft } : item
    ));
    try {
      updateWatchedExpenseReviewDraft(activeExpenseReview.watchedDocumentId ?? activeExpenseReview.id, updatedDraft);
    } catch (error) {
      setExpenseError(`Unable to save review edits locally. ${getErrorMessage(error)}`);
    }
  };

  const saveScannedExpenses = async () => {
    if (!activeExpenseReview) return;
    const draft = activeExpenseReview.draft;
    if (draft.items.length === 0 || draft.items.some(item => (
      !item.expense_date || !item.description.trim() || !item.category.trim()
      || !Number.isFinite(item.amount) || item.amount <= 0
      || (item.employee_required && !item.employee_number?.trim() && !item.employee_name?.trim())
    ))) {
      setExpenseError('Every scanned expense needs a date, category, description, positive amount, and an employee number or name for staff charges.');
      return;
    }
    if (draft.invoice_total !== undefined) {
      if (draft.invoice_total === null || draft.invoice_total.trim() === '') {
        setExpenseError('Enter the printed invoice total before importing.');
        return;
      }
      const total = Number(draft.invoice_total);
      const lineCents = draft.items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0);
      if (!Number.isFinite(total) || Math.round(total * 100) !== lineCents) {
        setExpenseError('The expense lines do not match the invoice total. Review the amounts before importing.');
        return;
      }
    }

    setExpenseError(null);
    setExpenseMessage(null);
    try {
      const response = await expenseAPI.import({
        items: draft.items.map(item => {
          const expense = withoutVisionAmounts(item);
          delete expense.employee_required;
          delete expense.missing_amount;
          return {
            ...expense,
            vendor: item.vendor || draft.vendor,
            distributor_name: item.distributor_name || null,
            employee_number: item.employee_number || null,
            employee_name: item.employee_name || null,
            notes: item.notes || (draft.invoice_number ? `Invoice ${draft.invoice_number}` : null),
          };
        }),
      });
      setExpenses(previous => [...response.data, ...previous]);
      void staffAPI.list()
        .then(result => setStaff(result.data))
        .catch(error => setExpenseError(`Expenses were saved, but staff could not be refreshed: ${getErrorMessage(error)}`));
      const watchedDocumentId = activeExpenseReview.watchedDocumentId;
      setExpenseReviewQueue(previous => previous.slice(1));
      if (watchedDocumentId) {
        try {
          const acknowledgeDocument = window.documentWatch?.acknowledgeDocument;
          if (!acknowledgeDocument) throw new Error('The desktop document watcher is unavailable.');
          await acknowledgeDocument(watchedDocumentId, true);
          removeWatchedExpenseReview(watchedDocumentId);
        } catch (error) {
          markWatchedExpenseReviewSaved(watchedDocumentId);
          console.error('Expense saved, but watched document acknowledgement failed:', error);
          setExpenseError(`Expense saved, but ${activeExpenseReview.fileName} remains in the watched-document queue. ${getErrorMessage(error)}`);
        }
      } else {
        removeWatchedExpenseReview(activeExpenseReview.id);
      }
      setExpenseMessage('Scanned expenses added to Financials.');
    } catch (error) {
      console.error('Error importing scanned expenses:', error);
      setExpenseError(`Unable to import scanned expenses. ${getErrorMessage(error)}`);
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
          Revenue is recognized when a ticket is fully paid. Deposits remain separate until then; refunds are reported in their recorded period.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="rounded-xl bg-cyan-600 p-6 shadow-lg">
          <div className="text-xs uppercase tracking-[0.22em] text-cyan-100">Labor Revenue</div>
          <div className="mt-4 text-3xl font-bold">${(summary.labor / 100).toFixed(2)}</div>
        </div>
        <div className="rounded-xl bg-violet-600 p-6 shadow-lg">
          <div className="text-xs uppercase tracking-[0.22em] text-violet-100">Parts Revenue</div>
          <div className="mt-4 text-3xl font-bold">${(summary.parts / 100).toFixed(2)}</div>
        </div>
        <div className="rounded-xl bg-blue-700 p-6 shadow-lg">
          <div className="text-xs uppercase tracking-[0.22em] text-blue-100">Engine Revenue</div>
          <div className="mt-4 text-3xl font-bold">${(summary.engines / 100).toFixed(2)}</div>
        </div>
        <div className="rounded-xl bg-emerald-600 p-6 shadow-lg">
          <div className="text-xs uppercase tracking-[0.22em] text-emerald-100">Revenue Before Tax</div>
          <div className="mt-4 text-3xl font-bold">${((summary.labor + summary.parts + summary.engines) / 100).toFixed(2)}</div>
        </div>
      </div>
      <p className="text-sm text-gray-300">Period sales tax: ${(summary.tax / 100).toFixed(2)} · Unsettled deposits: ${(summary.deposits / 100).toFixed(2)} · Outstanding balances: ${(summary.outstanding / 100).toFixed(2)}</p>

      <section className="space-y-5 rounded-2xl border border-gray-800 bg-[#111827] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold">Shop Expenses</h2>
            <p className="mt-1 text-sm text-gray-300">
              Record paid shop costs by category, distributor, and employee. Scanned invoices stay in review until you approve them.
            </p>
          </div>
          <div className="rounded-xl bg-rose-900/80 px-5 py-3">
            <div className="text-xs uppercase tracking-wider text-rose-100">Period Expenses</div>
            <div className="mt-1 text-2xl font-bold">{payrollTotal === null ? 'Unavailable' : `$${(expenseTotal + payrollTotal).toFixed(2)}`}</div>
            <div className="text-xs">Shop costs + calculated payroll; net excludes customer sales tax</div>
            <div className="mt-1 text-sm">Net profit: {payrollTotal === null ? 'Unavailable' : `$${((summary.labor + summary.parts + summary.engines) / 100 - expenseTotal - payrollTotal).toFixed(2)}`}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={scanInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.bmp"
            className="hidden"
            onChange={event => void scanExpenseDocument(event.target.files?.[0])}
          />
          <button
            type="button"
            disabled={scanningExpense}
            onClick={() => scanInputRef.current?.click()}
            className="rounded-lg border border-blue-500 bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            {scanningExpense ? 'Scanning...' : 'Scan Expense Invoice'}
          </button>
          {scanProgress && <span className="text-sm text-blue-200" role="status">{scanProgress}</span>}
        </div>

        {activeExpenseReview && (
          <section className="space-y-4 rounded-xl border border-blue-800 bg-gray-900 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold">Review Scanned Expense</h3>
                <p className="text-sm text-gray-300">{activeExpenseReview.fileName} · verify every amount before saving.</p>
              </div>
              <button type="button" onClick={() => setExpenseReviewQueue(previous => previous.slice(1))} className="rounded border border-gray-600 px-3 py-1 text-sm">
                Close
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm">Vendor
                <input value={activeExpenseReview.draft.vendor} onChange={event => updateScannedExpense(draft => ({ ...draft, vendor: event.target.value }))} className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-3 py-2" />
              </label>
              <label className="text-sm">Invoice number
                <input value={activeExpenseReview.draft.invoice_number} onChange={event => updateScannedExpense(draft => ({ ...draft, invoice_number: event.target.value }))} className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-3 py-2" />
              </label>
              <div className="self-end text-sm text-gray-300">
                Draft total: <strong>${activeExpenseReview.draft.items.reduce((sum, item) => sum + toNumber(item.amount), 0).toFixed(2)}</strong>
              </div>
            </div>
            {activeExpenseReview.draft.invoice_total !== undefined && (
              <label className="block text-sm">Printed invoice total
                <input type="number" min="0" step="0.01" value={activeExpenseReview.draft.invoice_total ?? ''}
                  onChange={event => updateScannedExpense(draft => ({ ...draft, invoice_total: event.target.value || null }))}
                  className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-3 py-2" />
              </label>
            )}
            <MissingInvoiceFields fields={activeExpenseReview.draft.vision_missing_fields} />
            {activeExpenseReview.draft.items.map((item, index) => (
              <div key={`${item.description}-${index}`} className="grid gap-2 rounded-lg border border-gray-700 p-3 md:grid-cols-6">
                <label className="text-xs text-gray-300">Date
                  <input type="date" value={item.expense_date} onChange={event => updateScannedExpense(draft => ({ ...draft, items: draft.items.map((line, lineIndex) => lineIndex === index ? { ...line, expense_date: event.target.value } : line) }))} className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-2 py-2" />
                </label>
                <label className="text-xs text-gray-300 md:col-span-2">Description
                  <input value={item.description} onChange={event => updateScannedExpense(draft => ({ ...draft, items: draft.items.map((line, lineIndex) => lineIndex === index ? { ...line, description: event.target.value } : line) }))} className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-2 py-2" />
                </label>
                <label className="text-xs text-gray-300">Category
                  <input value={item.category} onChange={event => updateScannedExpense(draft => ({ ...draft, items: draft.items.map((line, lineIndex) => lineIndex === index ? { ...line, category: event.target.value } : line) }))} className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-2 py-2" />
                </label>
                <label className="text-xs text-gray-300">Amount
                  <input type="number" min="0.01" step="0.01" value={item.missing_amount || item.vision_amounts?.line_total === null ? '' : item.amount} onChange={event => updateScannedExpense(draft => ({ ...draft, items: draft.items.map((line, lineIndex) => lineIndex === index ? { ...line, amount: Number(event.target.value) || 0, missing_amount: !event.target.value, ...(line.vision_amounts ? { vision_amounts: { ...line.vision_amounts, line_total: event.target.value || null } } : {}) } : line) }))} className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-2 py-2" />
                </label>
                <label className="text-xs text-gray-300">Distributor
                  <input value={item.distributor_name || ''} onChange={event => updateScannedExpense(draft => ({ ...draft, items: draft.items.map((line, lineIndex) => lineIndex === index ? { ...line, distributor_name: event.target.value } : line) }))} className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-2 py-2" />
                </label>
                {(item.employee_name !== undefined || item.employee_number !== undefined) && (
                  <>
                    <label className="text-xs text-gray-300">Employee number
                      <input value={item.employee_number || ''} onChange={event => updateScannedExpense(draft => ({ ...draft, items: draft.items.map((line, lineIndex) => lineIndex === index ? { ...line, employee_number: event.target.value } : line) }))} className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-2 py-2" />
                    </label>
                    <label className="text-xs text-gray-300">Employee name
                      <input value={item.employee_name || ''} onChange={event => updateScannedExpense(draft => ({ ...draft, items: draft.items.map((line, lineIndex) => lineIndex === index ? { ...line, employee_name: event.target.value } : line) }))} className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-2 py-2" />
                    </label>
                  </>
                )}
                {item.vision_amounts && (
                  <VisionLineReview
                    amounts={item.vision_amounts}
                    showInputs
                    onChange={vision_amounts => updateScannedExpense(draft => ({
                      ...draft,
                      items: draft.items.map((line, lineIndex) => lineIndex === index
                        ? { ...line, vision_amounts, amount: Number(vision_amounts.line_total ?? 0) }
                        : line),
                    }))}
                  />
                )}
                <button type="button" onClick={() => updateScannedExpense(draft => ({
                  ...draft, items: draft.items.filter((_, lineIndex) => lineIndex !== index),
                }))} className="text-left text-sm text-red-300">Remove line</button>
              </div>
            ))}
            <details className="rounded border border-gray-700 p-3">
              <summary className="cursor-pointer text-sm text-gray-300">Extracted data / legacy OCR text</summary>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs text-gray-400">{activeExpenseReview.draft.raw_text}</pre>
            </details>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => updateScannedExpense(draft => ({
                ...draft,
                items: [...draft.items, {
                  expense_date: draft.expense_date || getCurrentDate(),
                  category: 'Other',
                  description: '',
                  vendor: draft.vendor,
                  amount: 0,
                  notes: draft.invoice_number ? `Invoice ${draft.invoice_number}` : '',
                }],
              }))} className="mr-auto rounded border border-gray-600 px-3 py-2 text-sm">Add Expense Line</button>
              <button type="button" onClick={() => setExpenseReviewQueue(previous => previous.slice(1))} className="rounded border border-gray-600 px-4 py-2">Cancel</button>
              <button type="button" onClick={() => void saveScannedExpenses()} className="rounded bg-emerald-600 px-4 py-2 font-semibold">Add to Financials</button>
            </div>
          </section>
        )}

        <form onSubmit={createExpense} className="grid grid-cols-1 items-end gap-3 md:grid-cols-3">
          <label className="block text-sm font-medium">
            Date paid
            <input type="date" value={expenseDate} onChange={event => setExpenseDate(event.target.value)} required className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
          </label>
          <label className="block text-sm font-medium">
            Category
            <select value={expenseCategory} onChange={event => setExpenseCategory(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white">
              <option>Taxes Paid</option>
              <option>Shipping Paid</option>
              <option>Parts Purchase</option>
              <option>New Motors</option>
              <option>Outsourced Service</option>
              <option>Uniform Cleaning</option>
              <option>Shop Cost</option>
              <option>Rent</option>
              <option>Phone</option>
              <option>Fuel</option>
              <option>Other</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            Amount
            <input type="number" min="0.01" step="0.01" value={expenseAmount} onChange={event => setExpenseAmount(event.target.value)} required className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
          </label>
          <label className="block text-sm font-medium md:col-span-2">
            Description
            <input value={expenseDescription} onChange={event => setExpenseDescription(event.target.value)} required placeholder="What was paid?" className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
          </label>
          <label className="block text-sm font-medium">
            Vendor
            <input value={expenseVendor} onChange={event => setExpenseVendor(event.target.value)} placeholder="Optional" className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
          </label>
          <label className="block text-sm font-medium">
            Distributor
            <select value={expenseDistributorId} onChange={event => setExpenseDistributorId(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white">
              <option value="">Shop / unassigned</option>
              {distributors.map(distributor => <option key={distributor.id} value={distributor.id}>{distributor.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Employee
            <select value={expenseEmployeeId} onChange={event => setExpenseEmployeeId(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white">
              <option value="">Shop cost / unassigned</option>
              {staff.map(employee => <option key={employee.id} value={employee.id}>{employee.name}{employee.emp_number ? ` (#${employee.emp_number})` : ''}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium md:col-span-2">
            Notes
            <input value={expenseNotes} onChange={event => setExpenseNotes(event.target.value)} placeholder="Optional" className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
          </label>
          <button type="submit" disabled={creatingExpense} className="rounded-lg bg-primary px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {creatingExpense ? 'Adding...' : 'Add Expense'}
          </button>
        </form>

        {expenseMessage && <p className="text-sm text-green-300" role="status">{expenseMessage}</p>}
        {expenseError && <p className="text-sm text-red-300" role="alert">{expenseError}</p>}

        {expensesByCategory.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {expensesByCategory.map(([category, total]) => (
              <div key={category} className="rounded-lg border border-gray-700 px-3 py-2 text-sm">
                <span className="text-gray-300">{category}</span>
                <span className="ml-3 font-semibold">${total.toFixed(2)}</span>
              </div>
            ))}
          </div>
        )}

        {periodExpenses.some(expense => expense.category === 'Outsourced Service') && (
          <div className="rounded-lg border border-gray-700 p-3">
            <h3 className="text-sm font-semibold text-gray-200">Sublet Expenses</h3>
            {periodExpenses.filter(expense => expense.category === 'Outsourced Service').map(expense => (
              <div key={expense.id} className="mt-2 flex justify-between gap-3 text-sm">
                <span>{expense.expense_date} · {expense.vendor || expense.description}</span>
                <span>${toNumber(expense.amount).toFixed(2)}</span>
              </div>
            ))}
          </div>
        )}

        {expensesByDistributor.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-200">Expenses by distributor</h3>
            <div className="flex flex-wrap gap-3">
              {expensesByDistributor.map(([distributor, total]) => (
                <div key={distributor} className="rounded-lg border border-gray-700 px-3 py-2 text-sm">
                  <span className="text-gray-300">{distributor}</span>
                  <span className="ml-3 font-semibold">${total.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-gray-700">
          <table className="w-full text-left text-sm">
            <thead className="bg-primary text-white">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Distributor</th>
                <th className="px-4 py-3">Employee / shop cost</th>
                <th className="px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody>
              {sortedPeriodExpenses.map(expense => (
                <tr key={expense.id} className="border-t border-gray-700">
                  <td className="px-4 py-3">{expense.expense_date}</td>
                  <td className="px-4 py-3">{expense.category}</td>
                  <td className="px-4 py-3">{expense.description}{expense.notes ? <div className="mt-1 text-xs text-gray-400">{expense.notes}</div> : null}</td>
                  <td className="px-4 py-3">{expense.vendor || '—'}</td>
                  <td className="px-4 py-3">{expense.distributor_name || 'Shop / unassigned'}</td>
                  <td className="px-4 py-3">{expense.employee_name ? `${expense.employee_name}${expense.employee_number ? ` (#${expense.employee_number})` : ''}` : 'Shop cost'}</td>
                  <td className="px-4 py-3 font-semibold">${toNumber(expense.amount).toFixed(2)}</td>
                </tr>
              ))}
              {periodExpenses.length === 0 && (
                <tr className="border-t border-gray-700">
                  <td colSpan={7} className="px-4 py-6 text-center text-gray-300">No expenses recorded for this period.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {!loadError && <StaffPayroll staff={staff} onStaffChange={setStaff} repairs={periodRepairs} expenses={periodExpenses}
        period={period} month={selectedMonth} year={selectedYear} onPayrollChange={setPayrollTotal} />}

    </div>
  );
}
