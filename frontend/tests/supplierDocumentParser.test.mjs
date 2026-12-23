import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const sourceDirectory = new URL('../src/utils/', import.meta.url);
const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'boat-mechanic-parser-'));

for (const name of ['partsReceiptParser', 'tohatsuInvoiceParser', 'supplierDocumentParser', 'visionInvoice', 'payroll', 'scannerStatus', 'repairFinancials', 'watchedInvoiceQueue', 'watchedPartsQueue', 'watchedExpenseQueue', 'scanActivity']) {
  const source = await readFile(new URL(`${name}.ts`, sourceDirectory), 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText
    .replaceAll("'./partsReceiptParser'", "'./partsReceiptParser.mjs'")
    .replaceAll("'./tohatsuInvoiceParser'", "'./tohatsuInvoiceParser.mjs'");
  await writeFile(path.join(temporaryDirectory, `${name}.mjs`), transpiled);
}

const { classifySupplierDocument } = await import(
  pathToFileURL(path.join(temporaryDirectory, 'supplierDocumentParser.mjs')).href
);
const { mapVisionInvoice, withoutVisionAmounts } = await import(
  pathToFileURL(path.join(temporaryDirectory, 'visionInvoice.mjs')).href
);
const { scannerStatus } = await import(pathToFileURL(path.join(temporaryDirectory, 'scannerStatus.mjs')).href);
const invoiceQueue = await import(
  pathToFileURL(path.join(temporaryDirectory, 'watchedInvoiceQueue.mjs')).href
);
const { readWatchedDocumentProgress, setWatchedDocumentProgress } = invoiceQueue;
const partsQueue = await import(pathToFileURL(path.join(temporaryDirectory, 'watchedPartsQueue.mjs')).href);
const expenseQueue = await import(pathToFileURL(path.join(temporaryDirectory, 'watchedExpenseQueue.mjs')).href);
const scanActivity = await import(pathToFileURL(path.join(temporaryDirectory, 'scanActivity.mjs')).href);
const { repairFinancials } = await import(pathToFileURL(path.join(temporaryDirectory, 'repairFinancials.mjs')).href);
const { ambiguousPayrollNames, calculatePayroll, payrollPeriod } = await import(
  pathToFileURL(path.join(temporaryDirectory, 'payroll.mjs')).href
);

after(async () => rm(temporaryDirectory, { recursive: true, force: true }));

test('watched scan progress remains available to a newly mounted page until completion', () => {
  const previousWindow = globalThis.window;
  const previousCustomEvent = globalThis.CustomEvent;
  const events = [];
  globalThis.window = { dispatchEvent: event => events.push(event.type) };
  globalThis.CustomEvent = class { constructor(type) { this.type = type; } };
  try {
    setWatchedDocumentProgress('invoice', 'Extracting invoice locally');
    const snapshot = readWatchedDocumentProgress();
    snapshot.invoice = 'changed';
    assert.equal(readWatchedDocumentProgress().invoice, 'Extracting invoice locally');
    setWatchedDocumentProgress('invoice', null);
    assert.deepEqual(readWatchedDocumentProgress(), {});
    assert.equal(events.length, 2);
  } finally {
    globalThis.window = previousWindow;
    globalThis.CustomEvent = previousCustomEvent;
  }
});

test('manual scan reviews and edits remain available after navigating away', () => {
  const previousWindow = globalThis.window;
  const previousCustomEvent = globalThis.CustomEvent;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map();
  globalThis.window = { dispatchEvent: () => true };
  globalThis.CustomEvent = class { constructor(type, options) { this.type = type; this.detail = options?.detail; } };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  } });
  try {
    for (const [queue, enqueue, read, update, remove, field] of [
      [invoiceQueue, 'queueWatchedInvoiceReview', 'readWatchedInvoiceReviews', 'updateWatchedInvoiceReviewDraft', 'removeWatchedInvoiceReview', 'line_items'],
      [partsQueue, 'queueWatchedPartsReview', 'readWatchedPartsReviews', 'updateWatchedPartsReviewDraft', 'removeWatchedPartsReview', 'line_items'],
      [expenseQueue, 'queueWatchedExpenseReview', 'readWatchedExpenseReviews', 'updateWatchedExpenseReviewDraft', 'removeWatchedExpenseReview', 'items'],
    ]) {
      queue[enqueue]({ id: 'manual-1', fileName: 'invoice.pdf', draft: { [field]: [] } });
      queue[enqueue]({ id: 'manual-2', fileName: 'second.pdf', draft: { [field]: [] } });
      queue[update]('manual-1', { [field]: [], edited: true });
      assert.equal(queue[read]().length, 2);
      assert.equal(queue[read]()[0].draft.edited, true);
      queue[remove]('manual-1');
      assert.equal(queue[read]().length, 1);
    }
  } finally {
    globalThis.window = previousWindow;
    globalThis.CustomEvent = previousCustomEvent;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
});

test('scan activity survives page changes and retains failures until dismissed', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { dispatchEvent: () => true };
  try {
    const id = scanActivity.startScanActivity('invoice.pdf', 'Scanning');
    assert.equal(scanActivity.readScanActivity()[0].message, 'Scanning');
    scanActivity.updateScanActivity(id, 'invoice.pdf', 'Connection failed', true);
    assert.equal(scanActivity.readScanActivity()[0].error, true);
    scanActivity.removeScanActivity(id);
    assert.deepEqual(scanActivity.readScanActivity(), []);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('payroll computes four pay types and clips clocked hours at period boundaries', () => {
  const staff = [
    { id: 1, name: 'Owner', pay_type: 'owner_draw', pay_rate: 0 },
    { id: 2, name: 'Salary', pay_type: 'weekly_salary', pay_rate: 700 },
    { id: 3, name: 'Mechanic', pay_type: 'billable_hour', pay_rate: 30 },
    { id: 4, name: 'Hourly', pay_type: 'hourly_clock', pay_rate: 20 },
  ];
  const range = payrollPeriod('month', '2025-02', '2025');
  const start = range.start.getTime();
  const end = range.end.getTime();
  const entries = [
    { staff_id: 4, clock_in: new Date(start - 3600000).toISOString(), clock_out: new Date(start + 7200000).toISOString() },
    { staff_id: 4, clock_in: new Date(end - 3600000).toISOString(), clock_out: new Date(end + 7200000).toISOString() },
  ];
  const result = calculatePayroll(staff, [{ mechanic_name: 'MECHANIC', labor_hours: 5 }],
    [{ staff_id: 3, amount: 12.5 }], entries, range, end + 7200000);
  assert.deepEqual(result.map(item => item.pay), [0, 2800, 150, 60]);
  assert.equal(result[2].staffExpenses, 12.5);
  assert.equal(result[3].hours, 3);
  assert.equal(payrollPeriod('month', '2024-02', '2024').weeks, 29 / 7);
});

test('payroll detects ambiguous legacy staff names on repair tickets', () => {
  const staff = [{ name: 'Jane Smith' }, { name: ' jane smith ' }];
  assert.deepEqual(ambiguousPayrollNames(staff, [{ mechanic_name: 'JANE SMITH' }]), ['jane smith']);
  assert.deepEqual(ambiguousPayrollNames(staff, [{ mechanic_name: 'Other' }]), []);
});

test('repair income is recognized on settlement while deposits remain separate', () => {
  const deposit = { payment_date: '2026-01-05', settlement: false, recognition_labor_cents: 0,
    recognition_parts_cents: 0, recognition_engine_cents: 0, recognition_tax_cents: 0 };
  const settlement = { ...deposit, payment_date: '2026-02-05', settlement: true,
    recognition_labor_cents: 2000, recognition_parts_cents: 1000, recognition_engine_cents: 10000, recognition_tax_cents: 1300 };
  const repair = { status: 'AWAITING_PAYMENT', balance_cents: 10300, paid_cents: 4000, payments: [deposit] };
  assert.deepEqual(repairFinancials([repair], 'month', '2026-01'),
    { labor: 0, parts: 0, engines: 0, tax: 0, deposits: 4000, outstanding: 10300 });
  const paid = { ...repair, balance_cents: 0, paid_cents: 14300, payments: [deposit, settlement] };
  assert.deepEqual(repairFinancials([paid], 'month', '2026-02'),
    { labor: 2000, parts: 1000, engines: 10000, tax: 1300, deposits: 0, outstanding: 0 });
  const refund = { ...deposit, payment_date: '2026-03-05', recognition_engine_cents: -1000, recognition_tax_cents: -100 };
  const partPaid = { ...paid, balance_cents: 1100, paid_cents: 13200, payments: [deposit, settlement, refund] };
  assert.equal(repairFinancials([partPaid], 'month', '2026-03').engines, -1000);
});

test('repair financials include dated trade-in recognition adjustments', () => {
  const repair = {
    status: 'OPEN', balance_cents: 0, paid_cents: 99000,
    payments: [
      { payment_date: '2026-01-01', recognition_labor_cents: 10000, recognition_parts_cents: 0, recognition_engine_cents: 100000, recognition_tax_cents: 11000 },
      { payment_date: '2026-02-01', recognition_labor_cents: -1818, recognition_parts_cents: 0, recognition_engine_cents: -18182, recognition_tax_cents: -2000 },
    ],
    financial_adjustments: [{
      adjustment_date: '2026-02-01', recognition_labor_cents: 1818, recognition_parts_cents: 0,
      recognition_engine_cents: -1818, recognition_tax_cents: 0,
    }],
  };
  assert.deepEqual(repairFinancials([repair], 'month', '2026-02'),
    { labor: 0, parts: 0, engines: -20000, tax: -2000, deposits: 0, outstanding: 0 });
});

test('vision drafts preserve unknown and mismatched amounts for review', () => {
  const invoice = {
    vendor: 'Example', invoice_date: null, invoice_number: '123', category: null,
    subtotal: '3.00', tax: null, total: '3.00', shipping: null, handling: null, lcd: null,
    engine_make: null, work_order: null, purchase_order: null, terms: null,
    document_type: 'parts_receipt',
    line_items: [{
      part_number: 'P1', description: 'Part', qty: null, unit_price: '1.50', line_total: '3.10',
      validation: 'missing', model: null, horsepower: null, serial_numbers: [],
      employee_name: null, employee_number: null, category: null, selling_price: null,
    }],
  };
  const parsed = mapVisionInvoice(invoice);
  assert.equal(parsed.type, 'parts_receipt');
  assert.equal(parsed.draft.line_items[0].vision_amounts.qty, null);
  assert.equal(parsed.draft.line_items[0].vision_amounts.line_total, '3.10');
  assert.ok(parsed.draft.vision_missing_fields.includes('tax'));
  assert.equal('vision_amounts' in withoutVisionAmounts(parsed.draft.line_items[0]), false);
  assert.throws(() => mapVisionInvoice({ ...invoice, document_type: 'unknown' }), /could not be determined/);
});

test('vision engine and expense drafts preserve workflow-specific information', () => {
  const line = {
    part_number: 'MFS90AWETL', description: 'Tohatsu 90hp 4-Stroke WHITE', qty: '1', unit_price: '30',
    line_total: '31', validation: 'mismatch', model: 'MFS90AWETL', horsepower: '90',
    serial_numbers: ['SN123'], employee_name: 'Employee', employee_number: '12',
    category: 'Uniform Cleaning', selling_price: null,
  };
  const invoice = {
    vendor: 'Vendor', invoice_date: '2026-01-02', invoice_number: '123', category: null,
    subtotal: '30', tax: '1', total: '31', shipping: null, handling: null, lcd: null,
    engine_make: 'Make', work_order: 'W1', purchase_order: 'PO1', terms: 'Net 30',
    line_items: [line],
  };
  const engine = mapVisionInvoice({ ...invoice, document_type: 'engine_order' });
  assert.equal(engine.draft.line_items[0].model, 'MFS90AWETL');
  assert.equal(engine.draft.line_items[0].item_number, 'MFS90AWETL');
  assert.equal(engine.draft.line_items[0].horsepower, '90');
  assert.deepEqual(engine.draft.line_items[0].serial_numbers, ['SN123']);
  assert.equal(engine.draft.line_items[0].vision_amounts.validation, 'mismatch');
  const expense = mapVisionInvoice({ ...invoice, document_type: 'shop_expense' });
  assert.equal(expense.draft.items[0].employee_number, '12');
  assert.equal(expense.draft.items[0].vision_amounts.line_total, '31');
});

test('grouped uniform invoice maps staff subtotals and shop fees without duplicate lines', () => {
  const invoice = {
    vendor: 'CINTAS', invoice_date: '2026-11-04', invoice_number: '4287995204',
    category: 'Uniform Cleaning', subtotal: '54.96', tax: '5.36', total: '60.32',
    document_type: 'shop_expense',
    line_items: [{ description: 'Repeated breakdown', line_total: '4.38' }],
    employees: [
      { emp_id: '0001', employee_name: 'Employee One', subtotal: '12.50' },
      { emp_id: '0002', employee_name: 'Employee Two', subtotal: '14.14' },
      { emp_id: '0003', employee_name: 'Employee Three', subtotal: '11.37' },
    ],
    shop_expenses: [
      { description: 'EMBLEM ADVANTAGE', amount: '1.32' },
      { description: 'UNIFORM ADVANTAGE', amount: '4.38' },
      { description: 'PREP ADVANTAGE', amount: '3.65' },
      { description: 'SERVICE CHARGE', amount: '7.60' },
      { description: 'SALES TAX', amount: '5.36' },
    ],
  };
  const draft = mapVisionInvoice(invoice).draft;
  assert.equal(draft.items.length, 8);
  assert.equal(draft.items[0].employee_number, '0001');
  assert.equal(draft.items[0].employee_required, true);
  assert.equal(draft.items[7].category, 'Taxes Paid');
  assert.equal(draft.invoice_total, '60.32');
  assert.equal(Math.round(draft.items.reduce((sum, item) => sum + item.amount, 0) * 100), 6032);
  const incomplete = mapVisionInvoice({ ...invoice, employees: [{ emp_id: null, employee_name: null, subtotal: null }], shop_expenses: [] }).draft;
  assert.equal(incomplete.items[0].missing_amount, true);
  assert.equal(incomplete.items[0].employee_required, true);
});

test('vision sublet uses vendor service context and configured markup', () => {
  const invoice = {
    vendor: 'Rosch Fuel Injector Cleaning Service', invoice_date: '2026-12-01',
    invoice_number: '3521', category: null, subtotal: '192', tax: '0', total: '192',
    shipping: '0', handling: '0', lcd: null, document_type: 'outsourced_service',
    line_items: [{ part_number: 'Injector', description: 'Injector', qty: '8', unit_price: '24',
      line_total: '192', validation: 'match', selling_price: '0', category: null }],
  };
  const line = mapVisionInvoice(invoice, 35).draft.line_items[0];
  assert.equal(line.name, 'Fuel Injector Cleaning Service');
  assert.equal(line.description, 'Fuel Injector Cleaning Service');
  assert.equal(line.part_number, '');
  assert.equal(line.selling_price, 32.4);
  assert.equal(line.is_stockable, false);
  assert.equal(mapVisionInvoice(invoice, 20).draft.line_items[0].selling_price, 28.8);
  const prop = { ...invoice, vendor: 'Example Prop Repair Service',
    line_items: [{ ...invoice.line_items[0], description: 'Prop' }] };
  assert.equal(mapVisionInvoice(prop).draft.line_items[0].name, 'Prop Repair Service');
});

test('vision engine freight routes to expense without changing mixed or ordinary parts', () => {
  const freight = { part_number: 'NOTEFUEL', description: 'NOTE-FUEL SURCHARGE FOR MOTOR ORDER #677413',
    qty: '1', unit_price: '265', line_total: '265', validation: 'match', category: null };
  const invoice = { vendor: 'TOHATSU', invoice_date: '2026-12-07', invoice_number: '742464',
    category: null, subtotal: '265', tax: '0', total: '265', shipping: '0', handling: '0', lcd: '0',
    engine_make: null, purchase_order: '677413', document_type: 'parts_receipt', line_items: [freight] };
  const result = mapVisionInvoice(invoice);
  assert.equal(result.type, 'shop_expense');
  assert.equal(result.draft.items[0].category, 'Fuel');
  assert.equal(result.draft.items[0].amount, 265);
  assert.match(result.draft.items[0].notes, /677413/);
  assert.equal(mapVisionInvoice({ ...invoice, line_items: [{ ...freight, part_number: 'P1', description: 'Fuel filter' }] }).type, 'parts_receipt');
  assert.equal(mapVisionInvoice({ ...invoice, line_items: [{ ...freight, part_number: 'P1', description: 'Freight bracket' }] }).type, 'parts_receipt');
  assert.equal(mapVisionInvoice({ ...invoice, line_items: [freight, { ...freight, part_number: 'MFS90AWETL', description: 'Outboard motor' }] }).type, 'parts_receipt');
  assert.equal(mapVisionInvoice({ ...invoice, vendor: 'Other', purchase_order: null, line_items: [{ ...freight, description: 'Freight' }] }).type, 'parts_receipt');
});

test('vision prepaid totals use item costs and fees, and preserve printed list prices', () => {
  const line = { part_number: 'P1', description: 'Part', qty: '2', unit_price: '24',
    line_total: '48', validation: 'match', selling_price: '35', category: null };
  const invoice = { vendor: 'Pro Marine', invoice_date: '2026-12-01', invoice_number: '123',
    category: null, subtotal: '48', total: '0', tax: '2', shipping: '3', handling: '1', lcd: '0.5',
    tax_label: 'Sales Tax', shipping_label: 'Shipping', handling_label: 'Handling', lcd_label: 'LCD',
    document_type: 'parts_receipt', prepaid: true, line_items: [line] };
  const draft = mapVisionInvoice(invoice).draft;
  assert.equal(draft.invoice_total, 54.5);
  assert.equal(draft.vision_total_estimated, true);
  assert.equal(draft.line_items[0].selling_price, 35);
  assert.equal(mapVisionInvoice({ ...invoice, prepaid: false }).draft.invoice_total, 0);
  assert.equal(mapVisionInvoice({ ...invoice, total: '60' }).draft.invoice_total, 60);
  assert.equal(mapVisionInvoice({ ...invoice, line_items: [{ ...line, qty: null }] }).draft.vision_total_estimated, false);
  assert.equal(mapVisionInvoice({ ...invoice, line_items: [{ ...line, selling_price: null }] }).draft.line_items[0].selling_price, 32.4);
});

test('vision engine review omits explicit zero-dollar note lines but preserves unknown amounts', () => {
  const line = { part_number: 'MFS35AJETETL', description: 'Motor', qty: '1', unit_price: '5000',
    line_total: '5000', validation: 'match', model: 'MFS35AJETETL', horsepower: '35', serial_numbers: [] };
  const invoice = { vendor: 'Tohatsu', document_type: 'engine_order', total: '5000', line_items: [
    line, { ...line, part_number: 'NOTENP', line_total: '0.00' },
    { ...line, part_number: '3KY90-9010', line_total: '0.00' },
    { ...line, part_number: 'MFS9.9', line_total: null },
  ] };
  assert.deepEqual(mapVisionInvoice(invoice).draft.line_items.map(item => item.item_number), ['MFS35AJETETL', 'MFS9.9']);
});

test('freight-only engine invoices route to expenses without capturing mixed parts', () => {
  assert.equal(classifySupplierDocument('TOHATSU\nFOR MOTOR ORDER #677413\nFREIGHT CHARGE $25.00').type, 'shop_expense');
  const mixed = classifySupplierDocument('TOHATSU\nFOR MOTOR ORDER #677413\n1 ABC123 Oil filter 25.00\nNOTE-FUEL SURCHARGE 10.00');
  assert.equal(mixed.type, 'parts_receipt');
});

test('Marysville freight comes from totals instead of delivery instructions', () => {
  const draft = classifySupplierDocument([
    'MARYSVILLE', '1.00 1.00 0.00 EA SEASTAR-CCX63317 EA 78.99 46.77 46.77',
    'Control Cable 1.0000', 'Delivery Instructions: FFS 21.96',
    'FREIGHT CHARGE: 0.00', 'Amount Due: 0.00',
  ].join('\n')).draft;
  assert.equal(draft.shipping_amount, 0);
  assert.equal(draft.invoice_total, 46.77);
});

test('North East deal number and VIN/HIN are mapped to the engine order', () => {
  const draft = classifySupplierDocument([
    'North East Marine', 'Deal Number: 17724', 'Tohatsu MFS35AJETETL 5000.00',
    'VIN/HIN: 010357BF', 'Total Paid: 5000.00',
  ].join('\n')).draft;
  assert.equal(draft.invoice_number, '17724');
  assert.deepEqual(draft.line_items[0].serial_numbers, ['010357BF']);
  assert.equal(draft.line_items[0].horsepower, '35');
});

test('uses dealer cost rather than list price on a parts line', () => {
  const parsed = classifySupplierDocument([
    'MARYSVILLE',
    'Invoice No 7643730',
    'Invoice Date 08/01/2026',
    '1.00 1.00 0.00 EA SEASTAR-CCX63317 EA 78.99 46.77 46.77',
    'Control Cable Assy 3300 Tfxtreme 17Ft 1.0000',
    'Tax $0.00',
  ].join('\n'));

  assert.equal(parsed.type, 'parts_receipt');
  assert.equal(parsed.draft.line_items.length, 1);
  assert.equal(parsed.draft.line_items[0].part_number, 'SEASTAR-CCX63317');
  assert.equal(parsed.draft.line_items[0].name, 'Control Cable Assy 3300 Tfxtreme 17Ft');
  assert.equal(parsed.draft.line_items[0].quantity, 1);
  assert.equal(parsed.draft.line_items[0].unit_cost, 46.77);
  assert.equal(parsed.draft.line_items[0].selling_price, 78.99);
});

test('keeps Donovan line cost and adds handling and LCD despite a zero balance due', () => {
  const parsed = classifySupplierDocument([
    'DONOVAN MARINE',
    'ORDER NUMBER 4249448',
    '1 1 0 EA 4-5816 | 89-02719 EA 14.3900 14.39',
    '1 SOLENOID MRCR 12V 4 TERM 1.0000 19.20',
    '2 2 0 EA 183862 | 18-3862 EA 29.2200 58.44',
    '2 MRY HEAD GASKET V6 1.0000 48.79',
    '2 2 0 EA 4-5817 | 89-02718 EA 14.9900 29.98',
    '3 SOLENOID MRC 12V 4TERM 1.0000 20.00',
    'SUB-TOTAL: 102.81',
    'HANDLING : 3.00',
    'LCD: 3.08',
    'Amount Due $0.00',
  ].join('\n'));

  assert.equal(parsed.type, 'parts_receipt');
  assert.equal(parsed.draft.line_items.length, 3);
  assert.deepEqual(parsed.draft.line_items.map(item => item.unit_cost), [14.39, 29.22, 14.99]);
  assert.deepEqual(parsed.draft.line_items.map(item => item.selling_price), [19.2, 48.79, 20]);
  assert.equal(parsed.draft.handling_amount, 3);
  assert.equal(parsed.draft.lcd_amount, 3.08);
  assert.equal(parsed.draft.shipping_amount, 0);
  assert.equal(parsed.draft.tax_amount, 0);
  assert.equal(parsed.draft.invoice_total, 108.89);
});

test('allocates Cintas totals to employees and unassigned shop cost', () => {
  const parsed = classifySupplierDocument([
    'CINTAS',
    'INVOICE 0000000000',
    'INVOICE DATE 11/04/2026',
    '0001 EMPLOYEE ONE 0001 SUBTOTAL - 12.50',
    '0002 EMPLOYEE TWO 0002 SUBTOTAL - 14.14',
    '0003 EMPLOYEE THREE SUBTOTAL - 11.37 |',
    'SUBTOTAL 47.36',
    'SERVICE CHARGE 760 Y',
    'SUBTOTAL 54.96',
    'SALES TAX 5.36',
    'TOTAL USD 60.32',
    'Page 1 of 2',
    'Page 2 of 2 avoided expense $44.98',
  ].join('\n'));

  assert.equal(parsed.type, 'shop_expense');
  assert.equal(parsed.draft.items.length, 6);
  assert.equal(parsed.draft.items.find(item => item.employee_number === '0001').amount, 12.5);
  assert.equal(parsed.draft.items.find(item => item.employee_number === '0002').amount, 14.14);
  assert.equal(parsed.draft.items.find(item => item.employee_name === 'EMPLOYEE THREE').amount, 11.37);
  assert.equal(Math.round(parsed.draft.items.find(item => item.description.includes('Unassigned')).amount * 100) / 100, 9.35);
  assert.equal(parsed.draft.items.find(item => item.description.includes('Service charge')).amount, 7.6);
  assert.equal(parsed.draft.items.find(item => item.category === 'Taxes Paid').amount, 5.36);
  assert.equal(Math.round(parsed.draft.items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100, 60.32);
});

test('uses supplier table prices and avoids doubling combined shipping and handling', () => {
  const marysville = classifySupplierDocument([
    'MARYSVILLE',
    '1.00 1.00 0.00 EA SEASTAR-CCX63317 EA 78.99 46.77 46.77',
    'Delivery Instructions: FES 21.96',
  ].join('\n'));
  assert.equal(marysville.draft.line_items.length, 1);
  assert.equal(marysville.draft.line_items[0].unit_cost, 46.77);

  const cpPerformance = classifySupplierDocument([
    'CP PERFORMANCE',
    '1 0 528 2501 COVER PLATE 61.50 61.50 61.50 T',
    'UPS SHIPPING/HANDLING 19.14 T',
    'Applied Deposit: CREDIT CARD -80.64',
    'Total Due : 0.00',
  ].join('\n'));
  assert.equal(cpPerformance.draft.line_items.length, 1);
  assert.equal(cpPerformance.draft.line_items[0].unit_cost, 61.5);
  assert.equal(cpPerformance.draft.shipping_amount, 19.14);
  assert.equal(cpPerformance.draft.handling_amount, 0);
});

test('vision parts exclude combined shipping and preserve independently printed handling', () => {
  const line = {
    part_number: 'P1', description: 'Part', qty: '1', unit_price: '61.50', line_total: '61.50',
    validation: 'match', model: null, horsepower: null, serial_numbers: [],
    employee_name: null, employee_number: null, category: null, selling_price: null,
  };
  const invoice = {
    vendor: 'CP Performance', invoice_date: null, invoice_number: '2-366450', category: null,
    subtotal: '61.50', tax: '0', total: '80.64', shipping: '19.14', handling: '19.14', lcd: null,
    engine_make: null, work_order: null, purchase_order: null, terms: null,
    document_type: 'parts_receipt',
    line_items: [line, { ...line, part_number: null, description: 'UPS SHIPPING/HANDLING', line_total: '19.14' }],
  };
  const draft = mapVisionInvoice(invoice).draft;
  assert.equal(draft.line_items.length, 1);
  assert.equal(draft.shipping_amount, 19.14);
  assert.equal(draft.handling_amount, 0);
  const separate = mapVisionInvoice({ ...invoice, line_items: [...invoice.line_items,
    { ...line, part_number: null, description: 'Handling charge', line_total: '19.14' }] }).draft;
  assert.equal(separate.handling_amount, 19.14);
  const labelOnly = mapVisionInvoice({ ...invoice, line_items: [line], shipping_label: 'SHIPPING/HANDLING',
    handling_label: 'SHIPPING/HANDLING' }).draft;
  assert.equal(labelOnly.shipping_amount, 19.14);
  assert.equal(labelOnly.handling_amount, 0);
});

test('vision fees require labels for their own fields rather than mirrored amounts', () => {
  const invoice = {
    vendor: 'Donovan Marine', invoice_number: '9068029', invoice_date: null, category: null,
    subtotal: '100', total: '106.08', shipping: '3.00', handling: '3.00', lcd: '3.08', tax: '3.08',
    shipping_label: 'Handling', handling_label: 'Handling', lcd_label: 'LCD', tax_label: 'LCD',
    document_type: 'parts_receipt', line_items: [],
  };
  const draft = mapVisionInvoice(invoice).draft;
  assert.deepEqual([draft.shipping_amount, draft.handling_amount, draft.lcd_amount, draft.tax_amount], [0, 3, 3.08, 0]);
  assert.ok(draft.vision_missing_fields.includes('shipping'));
  assert.ok(draft.vision_missing_fields.includes('tax'));
  const separate = mapVisionInvoice({ ...invoice, shipping_label: 'Shipping', tax_label: 'Sales Tax' }).draft;
  assert.equal(separate.shipping_amount, 3);
  assert.equal(separate.tax_amount, 3.08);
});

test('scanner status reports diagnostics for missing folders and scan failures', () => {
  const ready = { phase: 'ready', message: 'Scanner ready', progress: null };
  const noFolder = scannerStatus(ready, { folderPath: null, watching: false, error: null }, {});
  assert.equal(noFolder.label, 'No watch folder');
  assert.match(noFolder.detail, /No watch folder selected/);
  const stopped = scannerStatus({ phase: 'error', message: 'The local scanner stopped.', progress: null }, null, {});
  assert.equal(stopped.label, 'Ollama stopped');
  const failure = scannerStatus(ready, { folderPath: 'C:\\Scans', watching: true, error: null }, { a: 'Cannot read invoice' });
  assert.equal(failure.label, 'Scan error');
  assert.match(failure.detail, /Cannot read invoice/);
});

test('recognizes a trim-pump invoice when the distributor heading is API Marine', () => {
  const parsed = classifySupplierDocument([
    'API MARINE',
    'Invoice No. 1209342',
    '1 1 v 9C-108 U of M: Each unit 247.5000 247.50',
    'Trim Pump',
    'Invoice Total 247.50',
  ].join('\n'));

  assert.equal(parsed.draft.distributor_name, 'API Marine');
  assert.equal(parsed.draft.line_items.length, 1);
  assert.equal(parsed.draft.line_items[0].part_number, '9C-108');
  assert.equal(parsed.draft.line_items[0].is_taxable, false);
  assert.equal(parsed.draft.invoice_total, 247.5);
});

test('extracts Pro Marine part lines with mixed alphanumeric and numeric item numbers', () => {
  const parsed = classifySupplierDocument([
    'Pro Marine, Inc.',
    '2.00 2.00 .00 | EA PMC36X13 38.17 26.7200 53.44',
    'Control Cable, 13FT',
    '1.00 1.00 .00 | EA 63752 29.90 18.8000 18.80',
    'Sensor, Coolant Temp',
  ].join('\n'));

  assert.equal(parsed.type, 'parts_receipt');
  assert.equal(parsed.draft.distributor_name, 'Pro Marine');
  assert.equal(parsed.draft.line_items.length, 2);
  assert.equal(parsed.draft.line_items[0].unit_cost, 26.72);
  assert.equal(parsed.draft.line_items[0].selling_price, 38.17);
  assert.equal(parsed.draft.line_items[1].part_number, '63752');
  assert.equal(parsed.draft.line_items[1].unit_cost, 18.8);
  assert.equal(parsed.draft.line_items[1].selling_price, 29.9);
});

test('classifies a Tohatsu delivery surcharge as a fuel expense', () => {
  const parsed = classifySupplierDocument([
    'TOHATSU',
    'Invoice # 742464',
    'Invoice Date 12/07/2026',
    'NOTE-FUEL surcharge for motor order 677413 $265.00',
  ].join('\n'));

  assert.equal(parsed.type, 'shop_expense');
  assert.equal(parsed.draft.items[0].category, 'Fuel');
  assert.equal(parsed.draft.items[0].amount, 265);
});

test('routes motor orders to engine stock and uses the invoice total for costs', () => {
  const parsed = classifySupplierDocument([
    'TOHATSU',
    'Invoice No 742453',
    'Invoice Date 12/07/2026',
    '1 12345 MFS35AJETETL 6504.00',
    '1 88888 MFS40-MFS60A Jet Drive Accessory 0.00',
    'Invoice Total $38,363.00',
  ].join('\n'));

  assert.equal(parsed.type, 'engine_order');
  assert.equal(parsed.draft.supplier, 'Tohatsu');
  assert.equal(parsed.draft.invoice_total, 38363);
  assert.equal(parsed.draft.line_items.length, 1);
  assert.equal(parsed.draft.line_items[0].unit_cost, 6504);
  assert.equal(parsed.draft.line_items[0].horsepower, '35');
  assert.equal(parsed.draft.line_items[0].item_number, 'MFS35AJETETL');
});

test('uses a North East Marine payment amount when the searchable invoice has no total', () => {
  const parsed = classifySupplierDocument([
    'North East Marine',
    '17724 2026 Tohatsu MFS115AETL MFS115AETL 010357BF',
    'Payment Amount:',
    '$8,848,32',
  ].join('\n'));

  assert.equal(parsed.type, 'engine_order');
  assert.equal(parsed.draft.supplier, 'North East Marine');
  assert.equal(parsed.draft.invoice_total, 8848.32);
  assert.equal(parsed.draft.line_items[0].unit_cost, 8848.32);
});

test('routes outsourced cleaning as a non-stockable, non-taxable service', () => {
  const parsed = classifySupplierDocument([
    'ROSCH FUEL INJECTOR CLEANING SERVICE',
    'Invoice No 3521',
    'Invoice Date 12/01/2026',
    'Injector cleaning service',
    'Invoice Total $192.00',
  ].join('\n'));

  assert.equal(parsed.type, 'outsourced_service');
  assert.equal(parsed.draft.line_items.length, 1);
  assert.equal(parsed.draft.line_items[0].unit_cost, 192);
  assert.equal(parsed.draft.line_items[0].is_stockable, false);
  assert.equal(parsed.draft.line_items[0].is_taxable, false);
});

test('extracts outsourced cleaning quantity and unit cost from its invoice row', () => {
  const parsed = classifySupplierDocument([
    'Rasch Fuel Injector Cleaning Service',
    'Quantity Description Rate Amount',
    '8 Injector 24.W 192.00',
  ].join('\n'));

  assert.equal(parsed.type, 'outsourced_service');
  assert.equal(parsed.draft.distributor_name, 'Rosch Fuel Cleaning');
  assert.equal(parsed.draft.line_items.length, 1);
  assert.equal(parsed.draft.line_items[0].part_number, '');
  assert.equal(parsed.draft.line_items[0].quantity, 8);
  assert.equal(parsed.draft.line_items[0].unit_cost, 24);
  assert.equal(parsed.draft.line_items[0].selling_price, 32.4);
  assert.equal(parsed.draft.line_items[0].is_stockable, false);
  assert.equal(parsed.draft.line_items[0].is_taxable, false);
});
