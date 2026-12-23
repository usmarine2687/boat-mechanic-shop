import type { VisionLineAmounts } from './visionInvoice';

export interface PartsReceiptLineDraft {
  part_number: string;
  name: string;
  description: string;
  category: string;
  quantity: number;
  unit_cost: number;
  selling_price: number;
  is_taxable: boolean;
  is_stockable: boolean;
  repair_id: number | null;
  vision_amounts?: VisionLineAmounts;
}

export type PartsReceiptKind = 'parts' | 'outsourced_service';

export interface PartsReceiptDraft {
  document_type: PartsReceiptKind;
  distributor_name: string;
  invoice_number: string;
  invoice_date: string;
  shipping_amount: number;
  handling_amount: number;
  lcd_amount: number;
  tax_amount: number;
  invoice_total: number;
  line_items: PartsReceiptLineDraft[];
  raw_text: string;
  vision_missing_fields?: string[];
  vision_total_estimated?: boolean;
  sublet_markup_percent?: number;
}

function firstMatch(lines: string[], patterns: RegExp[]): string {
  for (const line of lines) {
    for (const pattern of patterns) {
      const match = line.match(pattern);
      if (match?.[1]?.trim()) return match[1].trim();
    }
  }
  return '';
}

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

function parseAmount(value: string): number {
  return Number(value.replace(/[$,\s]/g, '')) || 0;
}

function amountAfterLabel(lines: string[], label: RegExp): number {
  for (const line of lines) {
    if (!label.test(line)) continue;
    const amounts = Array.from(line.matchAll(/\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})/g));
    if (amounts.length > 0) return parseAmount(amounts[amounts.length - 1][1]);
  }
  return 0;
}

export function isShippingFee(description: string): boolean {
  return /^(?:(?:ups|fedex|usps)\s+)?(?:shipping|handling|freight)(?:\s*(?:\/|&|and)\s*(?:shipping|handling|freight))?(?:\s+(?:charge|fee))?$/i.test(description.trim());
}

function parseDonovanOrderLines(lines: string[]): PartsReceiptLineDraft[] | null {
  const headerIndex = lines.findIndex((line, index) =>
    /\bDESCRIPTION\b/i.test(line)
    && /\bDMI\s*#/i.test(line)
    && /\bPRICE\b/i.test(line)
    && lines.slice(index, index + 4).some(headerLine => /\bORDERED\b/i.test(headerLine))
    && lines.slice(index, index + 4).some(headerLine => /\bSHIPPED\b/i.test(headerLine))
  );
  if (headerIndex < 0) return null;

  const lineItems: PartsReceiptLineDraft[] = [];
  let pendingLine = '';
  const rowPattern = /^(.*?)\s+([A-Z0-9][A-Z0-9./_-]{2,})\s+\$?((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})\s+(\d+)\s+(\d+)\s+\$?((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})\s*$/i;

  for (const line of lines.slice(headerIndex + 1)) {
    if (/^(?:sub\s*total|handling\s+charge|grand\s+total|loss\s+of\s+cash\s+discount)\b/i.test(line)) break;
    pendingLine = `${pendingLine} ${line}`.trim();
    const match = pendingLine.match(rowPattern);
    if (!match) continue;

    const description = match[1].replace(/\s+/g, ' ').trim();
    const quantity = Number(match[5]);
    const unitCost = parseAmount(match[3]);
    if (description && quantity > 0 && !/\bdiscount\b/i.test(description)) {
      lineItems.push({
        part_number: match[2],
        name: description,
        description,
        category: '',
        quantity,
        unit_cost: unitCost,
        selling_price: Number((unitCost * 1.35).toFixed(2)),
        is_taxable: true,
        is_stockable: true,
        repair_id: null,
      });
    }
    pendingLine = '';
  }

  return lineItems;
}

function parseProMarineLines(lines: string[]): PartsReceiptLineDraft[] | null {
  const rows: PartsReceiptLineDraft[] = [];
  const itemRow = /^\s*\d+(?:\.\d+)?\s+(\d+(?:\.\d+)?)\s+[\d.]+\s*\|\s*EA\s+([A-Z0-9-]+)\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2,4})\s+([\d,]+\.\d{2})\s*$/i;
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(itemRow);
    if (!match || Number(match[1]) <= 0) continue;
    const description = lines[index + 1] || match[2];
    rows.push({
      part_number: match[2], name: description, description, category: '',
      quantity: Number(match[1]), unit_cost: parseAmount(match[4]),
      selling_price: parseAmount(match[3]), is_taxable: true, is_stockable: true, repair_id: null,
    });
  }
  return rows.length ? rows : null;
}

function parseMarysvilleInvoiceLines(lines: string[]): PartsReceiptLineDraft[] | null {
  const rows: PartsReceiptLineDraft[] = [];
  const itemRow = /^\s*\d+(?:\.\d+)?\s+(\d+(?:\.\d+)?)\s+\d+(?:\.\d+)?\s+EA\s+([A-Z0-9][A-Z0-9-]*)\s+EA\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2})\s+[\d,]+\.\d{2}\s*$/i;

  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(itemRow);
    if (!match) continue;

    const quantity = Number(match[1]);
    if (quantity <= 0) continue;

    const description = (lines[index + 1] ?? '')
      .replace(/\s+\d+\.\d{4}\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim() || match[2];
    const unitCost = parseAmount(match[4]);
    rows.push({
      part_number: match[2],
      name: description,
      description,
      category: '',
      quantity,
      unit_cost: unitCost,
      selling_price: parseAmount(match[3]),
      is_taxable: true,
      is_stockable: true,
      repair_id: null,
    });
  }

  return rows.length > 0 ? rows : null;
}

function parseDonovanInvoiceLines(lines: string[]): PartsReceiptLineDraft[] | null {
  const rows: PartsReceiptLineDraft[] = [];
  const itemRow = /^\s*(\d+)\s+\d+\s+\d+\s+EA\s+([A-Z0-9-]+)\s*\|\s*([A-Z0-9-]+)\s+EA\s+([\d,]+\.\d{2,4})\s+([\d,]+\.\d{2})\s*$/i;
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(itemRow);
    if (!match) continue;

    const descriptionLine = lines[index + 1] ?? '';
    const descriptionMatch = descriptionLine.match(
      /^\s*\d+\s+(.+?)\s+\d+\.\d{2,4}\s+([\d,]+\.\d{2})\s*$/i,
    );
    const description = descriptionMatch?.[1]?.trim() || match[2];
    const quantity = Number(match[1]);
    const unitCost = parseAmount(match[4]);
    rows.push({
      part_number: match[2],
      name: description,
      description,
      category: '',
      quantity,
      unit_cost: unitCost,
      selling_price: descriptionMatch ? parseAmount(descriptionMatch[2]) : Number((unitCost * 1.35).toFixed(2)),
      is_taxable: true,
      is_stockable: true,
      repair_id: null,
    });
  }
  return rows.length > 0 ? rows : null;
}

function parseCpPerformanceLines(lines: string[]): PartsReceiptLineDraft[] | null {
  const rows: PartsReceiptLineDraft[] = [];
  for (const line of lines) {
    const descriptionIndex = line.search(/\b[A-Z][A-Z0-9 -]{2,}\b(?=\s+\d[\d,]*\.\d{2})/);
    if (descriptionIndex < 0 || !/\bCOVER\s+PLATE\b/i.test(line)) continue;
    const prefix = line.slice(0, descriptionIndex).trim().split(/\s+/);
    const quantity = Number(prefix[0]) || 1;
    const partNumber = prefix.slice(1).join(' ').trim();
    const description = line.slice(descriptionIndex).replace(/\s+\d[\d,]*\.\d{2}.*$/, '').trim();
    const amounts = Array.from(line.matchAll(/\$?\s*([\d,]+\.\d{2})/g), match => parseAmount(match[1]));
    if (!partNumber || amounts.length === 0) continue;
    const unitCost = amounts[amounts.length - 1] / quantity;
    rows.push({
      part_number: partNumber,
      name: description,
      description,
      category: '',
      quantity,
      unit_cost: unitCost,
      selling_price: Number((unitCost * 1.35).toFixed(2)),
      is_taxable: true,
      is_stockable: true,
      repair_id: null,
    });
  }
  return rows.length > 0 ? rows : null;
}

export function parsePartsReceiptText(rawText: string): PartsReceiptDraft {
  const lines = rawText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const invoiceNumber = firstMatch(lines, [
    /^\s*(?:invoice|inv\.?)\s*(?:no\.?|number|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-_]*)/i,
    /^\s*order\s*#\s*[:#-]?\s*([A-Z0-9][A-Z0-9-_]*)/i,
    /^\s*order\s*(?:no\.?|number)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-_]*)/i,
    /^\s*receipt\s*(?:no\.?|number|#)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9-_]*)/i,
  ]);
  const invoiceDateText = firstMatch(lines, [
    /^\s*(?:invoice\s*)?date\s*[:#-]?\s*(.+)$/i,
    /^\s*date\s*[:#-]?\s*(.+)$/i,
  ]);

  const structuredLineItems = (/\bMARYSVILLE\b/i.test(rawText) ? parseMarysvilleInvoiceLines(lines) : null)
    ?? (/\bPRO\s+MARINE\b/i.test(rawText) ? parseProMarineLines(lines) : null)
    ?? parseDonovanOrderLines(lines)
    ?? parseDonovanInvoiceLines(lines)
    ?? parseCpPerformanceLines(lines);
  const lineItems: PartsReceiptLineDraft[] = structuredLineItems ?? [];
  const isOutsourcedService = /\b(?:ROSCH|OUT[\s-]?OF[\s-]?SHOP|INJECTOR\s+CLEANING|FUEL\s+CLEANING\s+SERVICE)\b/i.test(rawText);
  const isSeiTrimPump = /\bTRIM\s+PUMP\b/i.test(rawText);
  if (isSeiTrimPump && !structuredLineItems) {
    const invoiceTotal = amountAfterLabel(lines, /\b(?:invoice\s+total|total\s+paid)\b/i);
    if (invoiceTotal > 0) {
      const partNumber = /\b(?:9C[-\s]*1[\s-]*08|oct\s*0?8)\b/i.test(rawText)
        ? '9C-108'
        : `REVIEW-${invoiceNumber || 'SEI'}`;
      const description = lines.find(line => /\bTRIM\s+PUMP\b/i.test(line)) || 'Trim pump';
      lineItems.push({
        part_number: partNumber,
        name: description,
        description,
        category: '',
        quantity: 1,
        unit_cost: invoiceTotal,
        selling_price: Number((invoiceTotal * 1.35).toFixed(2)),
        is_taxable: false,
        is_stockable: true,
        repair_id: null,
      });
    }
  }

  if (!structuredLineItems && lineItems.length === 0) {
    for (const line of lines) {
      if (!/\$?\d+[,.]\d{2}\b/.test(line)) continue;
      if (/\b(?:subtotal|sales tax|tax|shipping|freight|handling|delivery instructions|lcd|loss of cash discount|discount|total|balance due|invoice|receipt|date)\b/i.test(line)) continue;

      const amountMatches = Array.from(line.matchAll(/\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)[.]\d{2})/g));
      if (amountMatches.length === 0) continue;
      const identifiesListPrice = /\b(?:list price|suggested retail|msrp|retail)\b/i.test(line);
      const identifiesDealerCost = /\b(?:dealer|net|your cost|our cost|price paid)\b/i.test(line);
      if (identifiesListPrice && amountMatches.length === 1 && !identifiesDealerCost) continue;

      const quantityMatch = line.match(/^\s*(\d{1,4})(?:\.\d+)?\s+/);
      const quantity = quantityMatch ? Number(quantityMatch[1]) : 1;
      const unitCost = parseAmount(amountMatches[amountMatches.length - 1][1]) / quantity;
      const partNumberMatch = Array.from(line.matchAll(
        /(?:^|\s)([A-Z0-9][A-Z0-9./_-]{2,}[A-Z0-9])(?=\s)/gi,
      )).find(match =>
        (/[A-Z]/i.test(match[1]) && /\d/.test(match[1]))
        || /^\d{4,}$/.test(match[1])
      );
      if (!partNumberMatch) continue;

      const partNumber = partNumberMatch[1].trim();
      if (/^\d+\.[A-Z]{1,2}$/i.test(partNumber)) continue;
      if (!/\d/.test(partNumber)) continue;
      const withoutPartNumber = line.replace(partNumber, '').replace(amountMatches[amountMatches.length - 1][0], '').trim();
      const name = withoutPartNumber
        .replace(/^\d{1,4}(?:\.\d+)?\s*/, '')
        .replace(/^[|:,\s-]+/, '')
        .replace(/[|,\s]+$/, '')
        .slice(0, 160) || partNumber;

      lineItems.push({
        part_number: partNumber,
        name,
        description: line,
        category: isOutsourcedService ? 'Outsourced Service' : '',
        quantity,
        unit_cost: unitCost,
        selling_price: Number((unitCost * 1.35).toFixed(2)),
        is_taxable: false,
        is_stockable: !isOutsourcedService,
        repair_id: null,
      });
    }
  }

  if (isOutsourcedService && lineItems.length === 0) {
    const serviceLine = lines.find(line =>
      /\b(?:injector|cleaning|service|repair)\b/i.test(line)
      && /\d+[,.]\d{2}\b/.test(line)
    );
    const serviceAmounts = serviceLine
      ? Array.from(serviceLine.matchAll(/([\d,]+\.\d{2})/g), match => parseAmount(match[1]))
      : [];
    const serviceAmount = serviceAmounts[serviceAmounts.length - 1]
      || amountAfterLabel(lines, /\b(?:invoice\s+total|grand\s+total|total\s+due|amount\s+due|total)\b/i);
    if (serviceAmount > 0) {
      const description = serviceLine || lines.find(line => /\b(?:cleaning|service|repair)\b/i.test(line)) || 'Out-of-shop service';
      const quantity = serviceLine ? Number(serviceLine.match(/^\s*(\d{1,4})\s+/)?.[1]) || 1 : 1;
      lineItems.push({
        part_number: '',
        name: description.slice(0, 160),
        description,
        category: 'Outsourced Service',
        quantity,
        unit_cost: serviceAmount / quantity,
        selling_price: Number((serviceAmount / quantity * 1.35).toFixed(2)),
        is_taxable: false,
        is_stockable: false,
        repair_id: null,
      });
    }
  }

  let distributorName = firstMatch(lines, [
    /^\s*from\s*[:#-]?\s*(.+)$/i,
    /^\s*(?:sold\s+by|vendor|distributor)\s*[:#-]?\s*(.+)$/i,
  ]);
  if (!distributorName) {
    const knownVendors = [
      { pattern: /\bDONOVAN\s+MARINE\b|\bNASHVILLE\b/i, name: 'Donovan Marine' },
      { pattern: /\bCP\s+PERFORMANCE\b/i, name: 'CP Performance' },
      { pattern: /\bPRO\s+MARINE\b/i, name: 'Pro Marine' },
      { pattern: /\bMARYSVILLE\b/i, name: 'Marysville' },
      { pattern: /\bAPI\s*MARINE\b/i, name: 'API Marine' },
      { pattern: /\bSEI\b|\bSTERNDRIVE\s+ENGINEERING\b/i, name: 'SEI' },
      { pattern: /\bR[AO]SCH\b|\bROSCH\b/i, name: 'Rosch Fuel Cleaning' },
    ];
    for (const vendor of knownVendors) {
      if (lines.some(line => vendor.pattern.test(line)) || vendor.pattern.test(rawText)) {
        distributorName = vendor.name;
        break;
      }
    }
    if (!distributorName) {
      distributorName = lines.find(line =>
        /\b(?:marine|parts|supply|distribution|distributor|industrial|outdoors)\b/i.test(line)
        && line.length >= 4
      )?.replace(/^[^A-Za-z0-9]+/, '').slice(0, 100) || '';
    }
  }

  const shippingAmount = amountAfterLabel(lines.filter(line => !/\bdelivery\s+instructions\b/i.test(line)), /\b(?:shipping|freight)\b/i);
  const handlingAmount = amountAfterLabel(lines.filter(line => !/\b(?:shipping|freight)\b/i.test(line)), /\bhandling\b/i);
  const lcdAmount = amountAfterLabel(lines, /\b(?:lcd|loss\s+of\s+cash\s+discount)\b/i);
  const taxAmount = amountAfterLabel(lines, /\b(?:sales\s+tax|tax)\b/i);
  const reportedInvoiceTotal = amountAfterLabel(lines, /\b(?:invoice\s+total|grand\s+total|total\s+usd)\b/i);
  const amountDue = amountAfterLabel(lines, /\bamount\s+due\b/i);
  const partsLines = lineItems.filter(line => !isShippingFee(line.name) && !isShippingFee(line.part_number));
  const lineTotal = partsLines.reduce((sum, line) => sum + line.quantity * line.unit_cost, 0);
  const invoiceTotal = reportedInvoiceTotal || amountDue || lineTotal + shippingAmount + handlingAmount + lcdAmount + taxAmount;
  const supplierTaxPaid = taxAmount > 0
    || /\b(?:tax\s+paid|taxable\s+invoice)\b/i.test(rawText)
    || /\b(?:tax|taxable)\s*[:=]?\s*y\b/i.test(rawText)
    || (isSeiTrimPump && lines.some(line =>
      /^\s*\d+\s+(?:\d+\]?\s*[[({]?\s*)?[YV]\b/i.test(line)
    ));
  lineItems.forEach(line => {
    line.is_taxable = isOutsourcedService || supplierTaxPaid ? false : true;
  });

  return {
    document_type: isOutsourcedService ? 'outsourced_service' : 'parts',
    distributor_name: distributorName,
    invoice_number: invoiceNumber,
    invoice_date: parseDate(invoiceDateText),
    shipping_amount: shippingAmount,
    handling_amount: handlingAmount,
    lcd_amount: lcdAmount,
    tax_amount: taxAmount,
    invoice_total: invoiceTotal,
    line_items: partsLines,
    raw_text: rawText,
  };
}
