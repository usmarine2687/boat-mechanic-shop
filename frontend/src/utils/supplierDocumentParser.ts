import { parsePartsReceiptText } from './partsReceiptParser';
import { parseTohatsuInvoiceText } from './tohatsuInvoiceParser';
import type { VisionLineAmounts } from './visionInvoice';

export type SupplierDocumentType = 'engine_order' | 'parts_receipt' | 'outsourced_service' | 'shop_expense';

export interface ScannedExpenseItem {
  expense_date: string;
  category: string;
  description: string;
  vendor: string;
  amount: number;
  notes: string;
  distributor_name?: string;
  employee_number?: string;
  employee_name?: string;
  employee_required?: boolean;
  missing_amount?: boolean;
  vision_amounts?: VisionLineAmounts;
}

export interface ScannedExpenseDraft {
  document_type: 'shop_expense';
  vendor: string;
  invoice_number: string;
  expense_date: string;
  items: ScannedExpenseItem[];
  raw_text: string;
  vision_missing_fields?: string[];
  invoice_total?: string | null;
}

export type ClassifiedSupplierDocument =
  | { type: 'engine_order'; draft: ReturnType<typeof parseTohatsuInvoiceText> }
  | { type: 'parts_receipt' | 'outsourced_service'; draft: ReturnType<typeof parsePartsReceiptText> }
  | { type: 'shop_expense'; draft: ScannedExpenseDraft };

function parseDate(value: string): string {
  const match = value.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (!match) return '';
  let year = Number(match[3]);
  if (year < 100) year += year < 70 ? 2000 : 1900;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function amount(value: string): number {
  const normalized = value.replace(/[oO]/g, '0').replace(/[lL](?=\d)/g, '1').replace(/'/g, '');
  const cleaned = normalized.replace(/[^\d,.]/g, '');
  const decimalized = cleaned.includes('.')
    ? cleaned.replace(/,/g, '')
    : cleaned.replace(',', '.');
  return Number(decimalized) || 0;
}

function findInvoiceValue(lines: string[], pattern: RegExp): string {
  for (const line of lines) {
    const match = line.match(pattern);
    if (match?.[1]?.trim()) return match[1].trim();
  }
  return '';
}

function cintasLabeledAmount(lines: string[], label: RegExp): number {
  for (const line of lines) {
    const labelMatch = line.match(label);
    if (!labelMatch || labelMatch.index === undefined) continue;
    const match = line.slice(labelMatch.index + labelMatch[0].length)
      .match(/([\dOo,]+(?:\.[\dOo]{1,2})?)/);
    if (!match) continue;
    const value = amount(match[1]);
    return match[1].includes('.') ? value : value / 100;
  }
  return 0;
}

function parseSupplierExpenseText(rawText: string): ScannedExpenseDraft {
  const lines = rawText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const invoiceNumber = findInvoiceValue(lines, /\b(?:invoice|inv\.?)\s*(?:no\.?|number|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-_]*)/i)
    || findInvoiceValue(lines, /\bINVOICE\s+(\d{5,})\b/i);
  const dateText = findInvoiceValue(lines, /\b(?:invoice\s*)?date\s*[:#-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i);
  const garbledCintasDate = rawText.match(/(\d{2})(\d{2})t(\d{4})/i);
  const expenseDate = parseDate(dateText)
    || (garbledCintasDate ? parseDate(`${garbledCintasDate[1]}/${garbledCintasDate[2]}/${garbledCintasDate[3]}`) : '')
    || new Date().toISOString().slice(0, 10);
  const vendor = /\bCINTAS\b/i.test(rawText) ? 'Cintas'
    : /\bTOHATSU\b/i.test(rawText) ? 'Tohatsu' : parsePartsReceiptText(rawText).distributor_name;
  const items: ScannedExpenseItem[] = [];

  if (vendor === 'Cintas') {
    const firstPageText = rawText.split(/\bPage\s+2\s+of\s+\d+\b/i)[0] || rawText;
    const pageLines = firstPageText.split(/\r?\n/).map(line => line.replace(/[|]+$/, '').trim()).filter(Boolean);
    const employeePattern = /^((?:[0-9O]{3,}\s+)?[A-Z][A-Z.'-]+(?:\s+[A-Z][A-Z.'-]+){1,2})\s+(?:([0-9O]{3,})\s+)?SUB[TJ]OTAL\W*([\dOolL,.'?]+)$/i;
    let employeeTotal = 0;
    for (const line of pageLines) {
      const match = line.match(employeePattern);
      if (!match) continue;
      const employeeName = match[1].replace(/^[0-9O]{3,}\s+/, '').trim().replace(/\s+/g, ' ');
      const employeeNumber = (match[2] || match[1].match(/^([0-9O]{3,})\s+/)?.[1])?.replace(/O/gi, '0');
      const employeeAmount = amount(match[3]);
      if (employeeAmount <= 0) continue;
      employeeTotal += employeeAmount;
      items.push({
        expense_date: expenseDate,
        category: 'Uniform Cleaning',
        description: `Uniform cleaning - ${employeeName}`,
        vendor,
        amount: employeeAmount,
        notes: invoiceNumber ? `Invoice ${invoiceNumber}` : '',
        ...(employeeNumber ? { employee_number: employeeNumber } : {}),
        employee_name: employeeName,
      });
    }

    const subtotalLines = pageLines.filter(line => /^SUB[TJ]OTAL\b/i.test(line));
    const uniformSubtotal = cintasLabeledAmount(subtotalLines.slice(0, 1), /^SUB[TJ]OTAL\b/i);
    const postFeeSubtotal = cintasLabeledAmount(subtotalLines.slice(1), /^SUB[TJ]OTAL\b/i);
    const serviceCharge = cintasLabeledAmount(pageLines, /^SERVICE\s+CHARGE\b/i);
    const invoiceTotal = cintasLabeledAmount(pageLines, /^TOTAL\s+USD\b/i)
      || cintasLabeledAmount(pageLines, /^TOTAL\b/i);
    const taxAmount = cintasLabeledAmount(pageLines, /^SALES\s+TAX\b/i)
      || Math.max(0, invoiceTotal - postFeeSubtotal);
    const unassignedUniformCost = Math.max(0, uniformSubtotal - employeeTotal);
    for (const [category, description, value] of [
      ['Shop Cost', 'Unassigned uniform charges - Cintas', unassignedUniformCost],
      ['Shop Cost', 'Service charge - Cintas', serviceCharge],
      ['Taxes Paid', 'Sales tax - Cintas', taxAmount],
    ] as const) {
      if (value <= 0) continue;
      items.push({
        expense_date: expenseDate,
        category,
        description,
        vendor,
        amount: value,
        notes: invoiceNumber ? `Invoice ${invoiceNumber}${invoiceTotal ? `; invoice total $${invoiceTotal.toFixed(2)}` : ''}` : '',
      });
    }
  } else {
    const surchargeLine = lines.find(line => /\b(?:fuel\s+surcharge|note[- ]fuel|notefuel|freight(?:\s+(?:charge|fee))?|shipping\s+charge)\b/i.test(line));
    const matchedAmounts = surchargeLine
      ? Array.from(surchargeLine.matchAll(/\$?\s*([\d,]+\.\d{2})/g))
      : [];
    const fallbackAmount = findInvoiceValue(lines, /^\s*(?:invoice\s+total|total\s+due|amount\s+due)\s*[:$-]?\s*([\d,]+\.\d{2})/i);
    const value = matchedAmounts.length > 0
      ? amount(matchedAmounts[matchedAmounts.length - 1][1])
      : amount(fallbackAmount);
    if (value > 0) {
      items.push({
        expense_date: expenseDate,
        category: /\bfuel\b/i.test(surchargeLine || rawText) ? 'Fuel' : 'Shipping Paid',
        description: surchargeLine?.replace(/\s+/g, ' ').slice(0, 160) || 'Supplier delivery surcharge',
        vendor,
        amount: value,
        notes: invoiceNumber ? `Invoice ${invoiceNumber}` : '',
        distributor_name: vendor,
      });
    }
  }

  return {
    document_type: 'shop_expense',
    vendor,
    invoice_number: invoiceNumber,
    expense_date: expenseDate,
    items,
    raw_text: rawText,
  };
}

export function classifySupplierDocument(rawText: string): ClassifiedSupplierDocument {
  if (/\bCINTAS\b|\bUNIFORM\s+ADVANTAGE\b/i.test(rawText)) {
    return { type: 'shop_expense', draft: parseSupplierExpenseText(rawText) };
  }
  const parsedParts = parsePartsReceiptText(rawText);
  const hasEngineContext = /\b(?:TOHATSU|MOTOR\s+ORDER|ENGINE\s+ORDER)\b/i.test(rawText);
  const hasSurcharge = /\b(?:FUEL\s+SURCHARGE|NOTE[- ]?FUEL|FREIGHT(?:\s+(?:CHARGE|FEE))?|SHIPPING\s+CHARGE)\b/i.test(rawText);
  const hasProduct = parsedParts.line_items.some(line => !/\b(?:NOTE[- ]?FUEL|FUEL\s+SURCHARGE|FREIGHT|SHIPPING)\b/i.test(`${line.part_number} ${line.name}`));
  if (hasEngineContext && hasSurcharge && !hasProduct) {
    return { type: 'shop_expense', draft: parseSupplierExpenseText(rawText) };
  }
  if (/\b(?:ROSCH|OUT[\s-]?OF[\s-]?SHOP|INJECTOR\s+CLEANING|FUEL\s+CLEANING\s+SERVICE)\b/i.test(rawText)) {
    return { type: 'outsourced_service', draft: parsedParts };
  }
  if (/\bMFS[A-Z0-9.-]{2,}\b/i.test(rawText) && /\b(?:TOHATSU|ENGINE|MOTOR|NORTH\s+EAST\s+MARINE)\b/i.test(rawText)) {
    return { type: 'engine_order', draft: parseTohatsuInvoiceText(rawText) };
  }
  return { type: 'parts_receipt', draft: parsedParts };
}
