import type { ClassifiedSupplierDocument } from './supplierDocumentParser';
import { isShippingFee } from './partsReceiptParser';

export interface VisionLineAmounts {
  qty: string | null;
  unit_price: string | null;
  line_total: string | null;
  validation: 'match' | 'mismatch' | 'missing';
}

export function withoutVisionAmounts<T extends { vision_amounts?: VisionLineAmounts }>(line: T): Omit<T, 'vision_amounts'> {
  const result = { ...line };
  delete result.vision_amounts;
  return result;
}

interface VisionLine extends VisionLineAmounts {
  part_number: string | null;
  description: string | null;
  model: string | null;
  horsepower: string | null;
  serial_numbers: string[];
  employee_name: string | null;
  employee_number: string | null;
  category: string | null;
  selling_price: string | null;
}

export interface VisionInvoice {
  vendor: string | null;
  invoice_date: string | null;
  invoice_number: string | null;
  category: string | null;
  subtotal: string | null;
  tax: string | null;
  total: string | null;
  shipping: string | null;
  handling: string | null;
  lcd: string | null;
  shipping_label?: string | null;
  handling_label?: string | null;
  lcd_label?: string | null;
  tax_label?: string | null;
  engine_make: string | null;
  work_order: string | null;
  purchase_order: string | null;
  terms: string | null;
  prepaid?: boolean;
  document_type: 'parts_receipt' | 'outsourced_service' | 'engine_order' | 'shop_expense' | 'unknown';
  line_items: VisionLine[];
  employees?: { emp_id: string | null; employee_name: string | null; subtotal: string | null }[];
  shop_expenses?: { description: string | null; amount: string | null }[];
}

function amounts(line: VisionLine): VisionLineAmounts {
  return { qty: line.qty, unit_price: line.unit_price, line_total: line.line_total, validation: line.validation };
}

function serviceDescription(invoice: VisionInvoice, line: VisionLine): string {
  const description = line.description ?? '';
  if (/^(?:injector|prop(?:eller)?|machine|welding|service|repair)$/i.test(description.trim())) {
    const context = invoice.vendor?.match(/\b(?:(?:fuel\s+)?injector\s+cleaning|prop(?:eller)?\s+repair|machine\s+shop|welding)(?:\s+service)?\b/i)?.[0];
    if (context && (/^(?:service|repair)$/i.test(description.trim()) || context.toLowerCase().includes(description.trim().toLowerCase()))) return context;
  }
  return description;
}

export function mapVisionInvoice(invoice: VisionInvoice, subletMarkupPercent = 35): ClassifiedSupplierDocument {
  const missing = (['vendor', 'invoice_date', 'invoice_number', 'category', 'subtotal', 'tax', 'total'] as const)
    .filter(field => invoice[field] === null);
  const raw = JSON.stringify(invoice, null, 2);
  const isEngineFreight = invoice.document_type !== 'outsourced_service'
    && !invoice.employees?.length && !invoice.shop_expenses?.length
    && (/\btohatsu\b/i.test(invoice.vendor ?? '') || !!invoice.engine_make
      || /\bmotor\s+order\b/i.test([invoice.purchase_order, ...invoice.line_items.map(line => line.description)].join(' ')))
    && invoice.line_items.length > 0
    && invoice.line_items.every(line => {
      const code = (line.part_number ?? '').trim();
      const description = (line.description ?? '').trim();
      return /^(?:note[\s-]*fuel|freight|shipping)(?:[\s-]*(?:surcharge|charge|fee))?$/i.test(code)
        || /^(?:note[\s-]*fuel(?:\s+surcharge)?|fuel\s+surcharge|freight(?:\s+(?:charge|fee))?|shipping(?:\s+(?:charge|fee))?|delivery\s+surcharge)(?:\s+(?:for|on)\b.*)?$/i.test(description);
    });
  if (isEngineFreight) {
    return {
      type: 'shop_expense',
      draft: {
        document_type: 'shop_expense', vendor: invoice.vendor ?? '', invoice_number: invoice.invoice_number ?? '',
        expense_date: invoice.invoice_date ?? '', raw_text: raw, invoice_total: invoice.total,
        vision_missing_fields: missing,
        items: invoice.line_items.map(line => ({
          expense_date: invoice.invoice_date ?? '', vendor: invoice.vendor ?? '',
          distributor_name: invoice.vendor ?? '', category: /fuel/i.test(`${line.part_number} ${line.description}`) ? 'Fuel' : 'Shipping Paid',
          description: line.description || line.part_number || '', amount: Number(line.line_total ?? 0),
          notes: [invoice.invoice_number && `Invoice ${invoice.invoice_number}`, invoice.purchase_order && `Motor order ${invoice.purchase_order}`].filter(Boolean).join('; '),
          vision_amounts: amounts(line),
        })),
      },
    };
  }
  if (invoice.document_type === 'unknown') {
    throw new Error('The invoice type could not be determined. Please review the document and retry.');
  }
  if (invoice.document_type === 'engine_order') {
    return {
      type: 'engine_order',
      draft: {
        supplier: invoice.vendor ?? '',
        engine_make: invoice.engine_make ?? '',
        invoice_number: invoice.invoice_number ?? '',
        invoice_date: invoice.invoice_date ?? '',
        work_order: invoice.work_order ?? '',
        purchase_order: invoice.purchase_order ?? '',
        terms: invoice.terms ?? '',
        invoice_total: Number(invoice.total ?? 0),
        vision_missing_fields: missing,
        raw_text: raw,
        line_items: invoice.line_items.filter(line => line.line_total === null || Number(line.line_total) !== 0).map(line => ({
          item_number: line.part_number,
          model: line.model ?? '',
          description: line.description,
          horsepower: line.horsepower,
          quantity_ordered: Number(line.qty ?? 0),
          unit_cost: Number(line.unit_price ?? 0),
          serial_numbers: line.serial_numbers,
          vision_amounts: amounts(line),
        })),
      },
    };
  }
  if (invoice.document_type === 'shop_expense') {
    const employees = invoice.employees ?? [];
    const shopExpenses = invoice.shop_expenses ?? [];
    const grouped = employees.length > 0 || shopExpenses.length > 0;
    const common = {
      expense_date: invoice.invoice_date ?? '',
      vendor: invoice.vendor ?? '',
      notes: invoice.invoice_number ? `Invoice ${invoice.invoice_number}` : '',
      distributor_name: invoice.vendor ?? '',
    };
    return {
      type: 'shop_expense',
      draft: {
        document_type: 'shop_expense',
        vendor: invoice.vendor ?? '',
        invoice_number: invoice.invoice_number ?? '',
        expense_date: invoice.invoice_date ?? '',
        vision_missing_fields: missing,
        ...(grouped ? { invoice_total: invoice.total } : {}),
        raw_text: raw,
        items: grouped ? [
          ...employees.map(employee => ({
            ...common,
            category: 'Uniform Cleaning',
            description: employee.employee_name ? `Uniform cleaning - ${employee.employee_name}` : 'Uniform cleaning',
            amount: Number(employee.subtotal ?? 0),
            missing_amount: employee.subtotal === null,
            employee_required: true,
            employee_number: employee.emp_id ?? '',
            employee_name: employee.employee_name ?? '',
          })),
          ...shopExpenses.map(expense => ({
            ...common,
            category: /tax/i.test(expense.description ?? '') ? 'Taxes Paid' : 'Shop Cost',
            description: expense.description ?? '',
            amount: Number(expense.amount ?? 0),
            missing_amount: expense.amount === null,
          })),
        ] : invoice.line_items.map(line => ({
          expense_date: invoice.invoice_date ?? '',
          category: line.category ?? invoice.category ?? '',
          description: line.description ?? '',
          vendor: invoice.vendor ?? '',
          amount: Number(line.line_total ?? 0),
          notes: invoice.invoice_number ? `Invoice ${invoice.invoice_number}` : '',
          distributor_name: invoice.vendor ?? '',
          employee_number: line.employee_number ?? undefined,
          employee_name: line.employee_name ?? undefined,
          vision_amounts: amounts(line),
        })),
      },
    };
  }
  const outsourced = invoice.document_type === 'outsourced_service';
  const feeLines = invoice.line_items.filter(line => isShippingFee(line.description ?? '') || isShippingFee(line.part_number ?? ''));
  const partLines = outsourced ? invoice.line_items : invoice.line_items.filter(line => !feeLines.includes(line));
  const combinedFee = feeLines.find(line => /\bshipping\b/i.test(`${line.part_number ?? ''} ${line.description ?? ''}`)
    && /\bhandling\b/i.test(`${line.part_number ?? ''} ${line.description ?? ''}`));
  const feeMissing: string[] = [];
  const fee = (field: 'shipping' | 'handling' | 'lcd' | 'tax', label: string | null | undefined, pattern: RegExp) => {
    const value = invoice[field];
    if (value === null || (Number(value) !== 0 && !pattern.test(label ?? ''))) {
      feeMissing.push(field);
      return 0;
    }
    return Number(value);
  };
  const combinedLabel = /\bshipping\b.*\bhandling\b|\bhandling\b.*\bshipping\b/i;
  const shipping = fee('shipping', invoice.shipping_label, /\b(?:shipping|freight)\b/i);
  const handling = fee('handling', invoice.handling_label, /\bhandling\b/i);
  const lcd = fee('lcd', invoice.lcd_label, /\b(?:lcd|loss\s+of\s+cash\s+discount)\b/i);
  const tax = fee('tax', invoice.tax_label, /\b(?:sales\s+tax|tax)\b/i);
  let shippingAmount = shipping;
  let handlingAmount = handling;
  const clearMissing = (field: string) => {
    const index = feeMissing.indexOf(field);
    if (index >= 0) feeMissing.splice(index, 1);
  };
  const separateHandling = feeLines.find(line => line !== combinedFee
    && /\bhandling\b/i.test(`${line.part_number ?? ''} ${line.description ?? ''}`)
    && !/\bshipping\b|\bfreight\b/i.test(`${line.part_number ?? ''} ${line.description ?? ''}`));
  if (separateHandling?.line_total !== null && separateHandling?.line_total !== undefined) {
    handlingAmount = Number(separateHandling.line_total);
    clearMissing('handling');
  }
  if (combinedFee?.line_total !== null && combinedFee?.line_total !== undefined) {
    shippingAmount = Number(combinedFee.line_total);
    clearMissing('shipping');
  } else if (combinedLabel.test(invoice.handling_label ?? '') && !shippingAmount) {
    shippingAmount = handling;
    clearMissing('shipping');
  }
  if (combinedFee || combinedLabel.test(invoice.shipping_label ?? '') || combinedLabel.test(invoice.handling_label ?? '')) {
    if (!separateHandling && (!invoice.handling_label || combinedLabel.test(invoice.handling_label))) {
      handlingAmount = 0;
      clearMissing('handling');
    }
  }
  const estimatedTotal = !!invoice.prepaid && (invoice.total === null || Number(invoice.total) === 0)
    && partLines.length > 0
    && partLines.every(line => line.qty !== null && line.unit_price !== null);
  const total = estimatedTotal
    ? Number((partLines.reduce((sum, line) => sum + Number(line.qty) * Number(line.unit_price), 0)
      + shippingAmount + handlingAmount + lcd + tax).toFixed(2))
    : Number(invoice.total ?? 0);
  return {
    type: invoice.document_type,
    draft: {
      document_type: outsourced ? 'outsourced_service' : 'parts',
      distributor_name: invoice.vendor ?? '',
      invoice_number: invoice.invoice_number ?? '',
      invoice_date: invoice.invoice_date ?? '',
      shipping_amount: shippingAmount,
      handling_amount: handlingAmount,
      lcd_amount: lcd,
      tax_amount: tax,
      invoice_total: total,
      vision_total_estimated: estimatedTotal,
      ...(outsourced ? { sublet_markup_percent: subletMarkupPercent } : {}),
      vision_missing_fields: [...new Set([...missing.filter(field => field !== 'total' || !estimatedTotal), ...feeMissing])],
      raw_text: raw,
      line_items: partLines.map(line => ({
        part_number: outsourced ? '' : line.part_number ?? '',
        name: outsourced ? serviceDescription(invoice, line) : line.description ?? '',
        description: outsourced ? serviceDescription(invoice, line) : line.description ?? '',
        category: line.category ?? invoice.category ?? '',
        quantity: Number(line.qty ?? 0),
        unit_cost: Number(line.unit_price ?? 0),
        selling_price: outsourced ? Number((Number(line.unit_price ?? 0) * (1 + subletMarkupPercent / 100)).toFixed(2))
          : line.selling_price != null ? Number(line.selling_price) : Number((Number(line.unit_price ?? 0) * 1.35).toFixed(2)),
        is_taxable: !outsourced && !feeMissing.includes('tax') && tax === 0,
        is_stockable: !outsourced,
        repair_id: null,
        vision_amounts: amounts(line),
      })),
    },
  };
}
