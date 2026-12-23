import type { EngineOrderLineCreate } from '../types';

export interface TohatsuInvoiceDraft {
  supplier: string;
  engine_make: string;
  invoice_number: string;
  invoice_date: string;
  work_order: string;
  purchase_order: string;
  terms: string;
  invoice_total: number;
  line_items: EngineOrderLineCreate[];
  raw_text: string;
  vision_missing_fields?: string[];
}

function firstMatch(lines: string[], pattern: RegExp): string {
  for (const line of lines) {
    const match = line.match(pattern);
    if (match?.[1]?.trim()) return match[1].trim();
  }
  return '';
}

function parseDate(value: string): string {
  const match = value.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (!match) return '';

  const month = Number(match[1]);
  const day = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += year < 70 ? 2000 : 1900;
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseAmount(value: string): number {
  const cleaned = value.replace(/[$\s]/g, '');
  if (!cleaned.includes('.') && /,\d{2}$/.test(cleaned)) {
    return Number(cleaned.replace(/,(?=\d{2}$)/, '.').replace(/,/g, ''));
  }
  return Number(cleaned.replace(/,/g, ''));
}

function extractSerials(value: string): string[] {
  return (value.match(/\b[A-Z0-9][A-Z0-9-]{3,}\b/gi) ?? [])
    .filter(serial => !/^(?:shipped|serial|nos?)$/i.test(serial));
}

export function parseTohatsuInvoiceText(rawText: string): TohatsuInvoiceDraft {
  const lines = rawText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const supplier = lines.find(line => /\bNORTH\s+EAST\s+MARINE\b/i.test(line))?.match(/\bNORTH\s+EAST\s+MARINE\b/i)?.[0]
    || (/\bTOHATSU\b/i.test(rawText) ? 'Tohatsu' : '');
  const engineMake = /\bTOHATSU\b|\bMFS[A-Z0-9.-]{2,}\b/i.test(rawText) ? 'Tohatsu' : supplier;
  const invoiceDateText = firstMatch(lines, /^\s*(?:invoice\s*)?date\s*[:#-]?\s*(.+)$/i);
  const paymentAmountLabelIndex = lines.findIndex(line => /^\s*payment\s+amount\s*:?\s*$/i.test(line));
  const linkedPaymentAmount = paymentAmountLabelIndex >= 0
    ? lines.slice(paymentAmountLabelIndex + 1, paymentAmountLabelIndex + 3)
      .map(line => line.match(/^\s*\$?([\d,]+(?:[.,]\d{2})?)\s*$/)?.[1] || '')
      .find(Boolean) || ''
    : '';
  const totalText = firstMatch(
    lines,
    /^\s*(?:invoice\s*)?total(?:\s+due)?\s*[:#-]?\s*\$?\s*([\d,]+(?:\.\d{2})?)/i,
  ) || firstMatch(
    lines,
    /^\s*(?:total\s+paid|payment\s+amount)\s*[:#-]?\s*\$?\s*([\d,]+(?:[.,]\d{2})?)/i,
  ) || linkedPaymentAmount || firstMatch(
    lines,
    /^\s*(?:balance\s+due|amount\s+due)\s*[:#-]?\s*\$?\s*([\d,]+(?:\.\d{2})?)/i,
  );
  const lineItems: EngineOrderLineCreate[] = [];

  for (const line of lines) {
    const serialMarker = line.match(/(?:serial\s*(?:nos?\.?|numbers?)|s\/n|vin\s*\/\s*hin)(?:\s+shipped)?\s*[:#-]?\s*(.*)$/i);
    if (serialMarker) {
      const serials = extractSerials(serialMarker[1]);
      const latestLine = lineItems[lineItems.length - 1];
      if (latestLine) latestLine.serial_numbers.push(...serials);
      continue;
    }

    const modelMatch = line.match(/\bMFS[A-Z0-9.-]{2,}\b/i);
    if (!modelMatch) continue;

    const quantityMatch = line.match(/^\s*(\d{1,3})\s+/);
    const amountMatches = Array.from(
      line.matchAll(/(?:USD\s*)?\$?\s*(\d{1,3}(?:,\d{3})+|\d+)\.\d{2}\b/gi),
      match => match[0],
    );
    const amount = amountMatches.length > 0 ? parseAmount(amountMatches[0]) : 0;

    lineItems.push({
      item_number: modelMatch[0].toUpperCase(),
      model: modelMatch[0].toUpperCase(),
      description: line,
      horsepower: modelMatch[0].match(/^MFS(\d+(?:\.\d+)?)/i)?.[1] ?? null,
      quantity_ordered: quantityMatch ? Number(quantityMatch[1]) : 1,
      unit_cost: Number.isFinite(amount) ? amount : 0,
      serial_numbers: [],
    });
  }

  const invoiceTotal = totalText ? parseAmount(totalText) : 0;
  if (lineItems.length === 1 && lineItems[0].unit_cost === 0 && invoiceTotal > 0) {
    lineItems[0].unit_cost = invoiceTotal;
  } else {
    for (let index = lineItems.length - 1; index >= 0; index -= 1) {
      if (lineItems[index].unit_cost <= 0) lineItems.splice(index, 1);
    }
  }

  return {
    supplier: supplier || 'Tohatsu',
    engine_make: engineMake || 'Tohatsu',
    invoice_number: firstMatch(
      lines,
      /^\s*(?:invoice(?!\s*date)(?:\s*(?:no\.?|number|#))?|inv\.?(?![a-z])\s*(?:no\.?|#)?)\s*[:#-]?\s*(.+)$/i,
    ) || firstMatch(lines, /^\s*deal\s*(?:no\.?|number|#)\s*[:#-]?\s*(\S+)/i),
    invoice_date: parseDate(invoiceDateText),
    work_order: firstMatch(lines, /^\s*(?:w\.?\s*\/?\s*o\.?|work\s*order)(?:\s*(?:no\.?|#))?\s*[:#-]?\s*(.+)$/i),
    purchase_order: firstMatch(lines, /^\s*(?:p\.?\s*\/?\s*o\.?|purchase\s*order)(?:\s*(?:no\.?|#))?\s*[:#-]?\s*(.+)$/i),
    terms: firstMatch(lines, /^\s*terms?\s*[:#-]?\s*(.+)$/i),
    invoice_total: invoiceTotal,
    line_items: lineItems,
    raw_text: rawText,
  };
}
