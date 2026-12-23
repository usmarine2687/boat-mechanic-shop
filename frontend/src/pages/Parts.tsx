import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { distributorAPI, partAPI, repairAPI } from '../api';
import type { Distributor, Part, Repair } from '../types';
import type { PartsReceiptDraft, PartsReceiptLineDraft } from '../utils/partsReceiptParser';
import VisionLineReview, { MissingInvoiceFields } from '../components/VisionLineReview';
import { withoutVisionAmounts } from '../utils/visionInvoice';
import { queueWatchedExpenseReview } from '../utils/watchedExpenseQueue';
import { queueWatchedInvoiceReview } from '../utils/watchedInvoiceQueue';
import {
  markWatchedPartsReviewSaved,
  queueWatchedPartsReview,
  readWatchedPartsReviews,
  removeWatchedPartsReview,
  updateWatchedPartsReviewDraft,
  watchedPartsReviewEvent,
  type WatchedPartsReview,
} from '../utils/watchedPartsQueue';

const emptyPart = {
  part_number: '',
  name: '',
  description: '',
  category: '',
  unit_cost: '',
  selling_price: '',
  quantity_in_stock: '0',
  reorder_level: '5',
  is_taxable: true,
  is_stockable: true,
};

const emptyDistributor = {
  name: '',
  contact_name: '',
  phone: '',
  email: '',
  website: '',
  address: '',
  notes: '',
};

interface PartsReviewItem {
  id: string;
  fileName: string;
  watchedDocumentId?: string;
  draft: PartsReceiptDraft;
}

export default function Parts() {
  const [parts, setParts] = useState<Part[]>([]);
  const [distributors, setDistributors] = useState<Distributor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState(emptyPart);
  const [linkedParts, setLinkedParts] = useState<Part[]>([]);
  const [linkCandidate, setLinkCandidate] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [showDistributorForm, setShowDistributorForm] = useState(false);
  const [editingDistributorId, setEditingDistributorId] = useState<number | null>(null);
  const [distributorForm, setDistributorForm] = useState(emptyDistributor);
  const [receiptQueue, setReceiptQueue] = useState<PartsReviewItem[]>(() =>
    readWatchedPartsReviews()
      .filter(review => !review.saved)
      .map(review => ({ ...review, draft: review.draft }))
  );
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [receiptNotice, setReceiptNotice] = useState<string | null>(null);
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const receiptInputRef = useRef<HTMLInputElement>(null);
  const activeReceipt = receiptQueue[0];

  useEffect(() => {
    loadParts();
    loadDistributors();
    repairAPI.list(0, 100)
      .then(response => setRepairs(response.data))
      .catch(error => console.error('Error loading repairs:', error));
  }, []);

  useEffect(() => {
    const onReviewReady = (event: Event) => {
      const review = (event as CustomEvent<WatchedPartsReview>).detail;
      if (!review) return;
      setReceiptQueue(previous => previous.some(item => item.id === review.id
        || (review.watchedDocumentId !== undefined && item.watchedDocumentId === review.watchedDocumentId))
        ? previous
        : [...previous, { ...review, draft: review.draft }]
      );
    };
    window.addEventListener(watchedPartsReviewEvent, onReviewReady);
    return () => window.removeEventListener(watchedPartsReviewEvent, onReviewReady);
  }, []);

  const loadParts = async () => {
    try {
      const res = await partAPI.list();
      setParts(res.data);
    } catch (err) {
      console.error('Error loading parts:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadDistributors = async () => {
    try {
      const response = await distributorAPI.list();
      setDistributors(response.data);
    } catch (err) {
      console.error('Error loading distributors:', err);
      alert('Unable to load distributors');
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const openCreateForm = () => {
    setEditingId(null);
    setFormData(emptyPart);
    setLinkedParts([]);
    setLinkCandidate('');
    setLinkError(null);
    setShowForm(true);
  };

  const openEditForm = async (part: Part) => {
    setEditingId(part.id);
    setFormData({
      part_number: part.part_number,
      name: part.name,
      description: part.description || '',
      category: part.category || '',
      unit_cost: String(part.unit_cost),
      selling_price: String(part.selling_price),
      quantity_in_stock: String(part.quantity_in_stock),
      reorder_level: String(part.reorder_level),
      is_taxable: part.is_taxable,
      is_stockable: part.is_stockable,
    });
    setLinkedParts([]);
    setLinkCandidate('');
    setLinkError(null);
    setShowForm(true);
    try {
      const response = await partAPI.linked(part.id);
      setLinkedParts(response.data);
    } catch (err) {
      console.error('Error loading linked parts:', err);
      setLinkError('Unable to load linked parts.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        description: formData.description || null,
        category: formData.category || null,
        unit_cost: parseFloat(formData.unit_cost),
        selling_price: parseFloat(formData.selling_price),
        quantity_in_stock: parseInt(formData.quantity_in_stock, 10),
        reorder_level: parseInt(formData.reorder_level, 10),
      };
      if (editingId !== null) {
        await partAPI.update(editingId, payload);
      } else {
        await partAPI.create(payload);
      }
      setFormData(emptyPart);
      setEditingId(null);
      setShowForm(false);
      await loadParts();
    } catch (err) {
      console.error('Error saving part:', err);
      alert('Error saving part');
    }
  };

  const addLinkedPart = async () => {
    if (editingId === null || !linkCandidate) return;
    try {
      await partAPI.link(editingId, Number(linkCandidate));
      const response = await partAPI.linked(editingId);
      setLinkedParts(response.data);
      setLinkCandidate('');
      setLinkError(null);
    } catch (err) {
      console.error('Error linking parts:', err);
      setLinkError('Unable to link these parts.');
    }
  };

  const removeLinkedPart = async (partId: number) => {
    if (editingId === null) return;
    try {
      await partAPI.unlink(editingId, partId);
      setLinkedParts(previous => previous.filter(part => part.id !== partId));
    } catch (err) {
      console.error('Error unlinking parts:', err);
      setLinkError('Unable to unlink this part.');
    }
  };

  const openDistributorForm = (distributor?: Distributor) => {
    if (distributor) {
      setEditingDistributorId(distributor.id);
      setDistributorForm({
        name: distributor.name,
        contact_name: distributor.contact_name || '',
        phone: distributor.phone || '',
        email: distributor.email || '',
        website: distributor.website || '',
        address: distributor.address || '',
        notes: distributor.notes || '',
      });
    } else {
      setEditingDistributorId(null);
      setDistributorForm(emptyDistributor);
    }
    setShowDistributorForm(true);
  };

  const saveDistributor = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      if (editingDistributorId !== null) {
        await distributorAPI.update(editingDistributorId, distributorForm);
      } else {
        await distributorAPI.create(distributorForm);
      }
      setShowDistributorForm(false);
      setEditingDistributorId(null);
      setDistributorForm(emptyDistributor);
      await loadDistributors();
    } catch (err) {
      console.error('Error saving distributor:', err);
      alert('Error saving distributor');
    }
  };

  const scanReceiptFile = async (file: File) => {
    setScanningReceipt(true);
    setReceiptError(null);
    setReceiptNotice(null);
    setScanProgress(`Preparing ${file.name} for local vision extraction...`);
    try {
      const { scanSupplierInvoice } = await import('../utils/scanSupplierInvoice');
      const classified = await scanSupplierInvoice(file, setScanProgress);
      if (classified.type === 'engine_order') {
        queueWatchedInvoiceReview({
          id: `manual-engine-${Date.now()}-${Math.random()}`,
          fileName: file.name,
          draft: classified.draft,
        });
        setReceiptNotice('Recognized as an engine purchase. Open Engine Stock to review it.');
      } else if (classified.type === 'shop_expense') {
        queueWatchedExpenseReview({
          id: `manual-expense-${Date.now()}-${Math.random()}`,
          fileName: file.name,
          draft: classified.draft,
        });
        setReceiptNotice('Recognized as a shop expense. Open Financials to review it.');
      } else {
        const draft = classified.draft;
        queueWatchedPartsReview({
          id: `manual-parts-${Date.now()}-${Math.random()}`,
          fileName: file.name,
          draft,
        });
        if (draft.line_items.length === 0) {
          setReceiptError('No part lines were recognized. Review the extracted data and enter lines manually.');
        }
      }
    } catch (error) {
      setReceiptError(error instanceof Error ? error.message : String(error));
    } finally {
      setScanningReceipt(false);
      setScanProgress('');
      if (receiptInputRef.current) receiptInputRef.current.value = '';
    }
  };

  const updateActiveDraft = (update: (draft: PartsReceiptDraft) => PartsReceiptDraft) => {
    if (!activeReceipt) return;
    const updated = update(activeReceipt.draft);
    setReceiptQueue(previous => previous.map((item, index) => index === 0 ? { ...item, draft: updated } : item));
    try {
      updateWatchedPartsReviewDraft(activeReceipt.watchedDocumentId ?? activeReceipt.id, updated);
    } catch (error) {
      setReceiptError(`Unable to save review edits locally. ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const updateReceiptLine = (index: number, patch: Partial<PartsReceiptLineDraft>) => {
    updateActiveDraft(draft => ({
      ...draft,
      line_items: draft.line_items.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line),
    }));
  };

  const addReceiptLine = () => {
    updateActiveDraft(draft => ({
      ...draft,
      line_items: [...draft.line_items, {
        part_number: '',
        name: '',
        description: '',
        category: '',
        quantity: 1,
        unit_cost: 0,
        selling_price: 0,
        is_taxable: draft.document_type !== 'outsourced_service',
        is_stockable: draft.document_type !== 'outsourced_service',
        repair_id: null,
      }],
    }));
  };

  const removeReceiptLine = (index: number) => {
    updateActiveDraft(draft => ({
      ...draft,
      line_items: draft.line_items.filter((_, lineIndex) => lineIndex !== index),
    }));
  };

  const saveActiveReceipt = async () => {
    if (!activeReceipt) return;
    const draft = activeReceipt.draft;
    if (!draft.distributor_name.trim()) {
      setReceiptError('Distributor name is required.');
      return;
    }
    if (draft.line_items.length === 0) {
      setReceiptError('Add at least one part line.');
      return;
    }
    if (draft.line_items.some(line => !line.name.trim() || (draft.document_type !== 'outsourced_service' && line.is_stockable && !line.part_number.trim()))) {
      setReceiptError('Every line needs a name, and stockable parts need a part number.');
      return;
    }
    if (draft.line_items.some(line => line.vision_amounts && (line.vision_amounts.qty === null || line.vision_amounts.unit_price === null))) {
      setReceiptError('Enter the missing quantity and unit cost before importing.');
      return;
    }
    if (draft.vision_missing_fields?.some(field => ['shipping', 'handling', 'tax'].includes(field) || (field === 'lcd' && draft.document_type !== 'outsourced_service'))) {
      setReceiptError('Enter the missing charges and tax amounts, including zero when not charged.');
      return;
    }
    if (draft.line_items.some(line => (draft.document_type === 'outsourced_service' || !line.is_stockable) && line.repair_id === null)) {
      setReceiptError('Assign each outsourced service to a repair ticket before importing.');
      return;
    }
    setReceiptError(null);
    try {
      await partAPI.importReceipt({
        distributor_name: draft.distributor_name,
        invoice_number: draft.invoice_number || null,
        invoice_date: draft.invoice_date || null,
        shipping_amount: draft.shipping_amount,
        handling_amount: draft.handling_amount,
        lcd_amount: draft.lcd_amount,
        tax_amount: draft.tax_amount,
        line_items: draft.line_items.map(line => ({
          ...withoutVisionAmounts(line),
          part_number: draft.document_type === 'outsourced_service' ? '' : line.part_number.trim(),
          is_stockable: draft.document_type === 'outsourced_service' ? false : line.is_stockable,
          name: line.name.trim(),
          description: line.description || null,
          category: line.category || null,
        })),
      });
      if (activeReceipt.watchedDocumentId) {
        markWatchedPartsReviewSaved(activeReceipt.watchedDocumentId);
        try {
          if (!window.documentWatch?.acknowledgeDocument) throw new Error('The desktop document watcher is unavailable.');
          await window.documentWatch.acknowledgeDocument(activeReceipt.watchedDocumentId, true);
          removeWatchedPartsReview(activeReceipt.watchedDocumentId);
        } catch (error) {
          setReceiptError(`Receipt saved, but the watched document could not be archived or removed from the queue: ${error instanceof Error ? error.message : String(error)}`);
        }
      } else {
        removeWatchedPartsReview(activeReceipt.id);
      }
      setReceiptQueue(previous => previous.slice(1));
      await loadParts();
    } catch (error) {
      const detail: unknown = axios.isAxiosError(error) ? error.response?.data?.detail : null;
      setReceiptError(typeof detail === 'string' ? detail : error instanceof Error ? error.message : 'Unable to import parts receipt.');
    }
  };

  const discardActiveReceipt = () => {
    if (!activeReceipt) return;
    if (!window.confirm(`Discard the review draft for ${activeReceipt.fileName}?`)) return;
    if (activeReceipt.watchedDocumentId) {
      removeWatchedPartsReview(activeReceipt.watchedDocumentId);
    } else {
      removeWatchedPartsReview(activeReceipt.id);
    }
    setReceiptQueue(previous => previous.slice(1));
    setReceiptError(null);
  };

  const availableLinkedParts = parts.filter(part =>
    (part.is_stockable || !part.part_number.startsWith('SUBLET-'))
    && part.id !== editingId && !linkedParts.some(linked => linked.id === part.id)
  );
  const inventoryParts = parts.filter(part => part.is_stockable || !part.part_number.startsWith('SUBLET-'));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-4xl font-bold text-primary">Parts Inventory</h1>
        <div className="flex gap-2">
          <input
            ref={receiptInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.bmp"
            className="hidden"
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) void scanReceiptFile(file);
            }}
          />
          <button
            type="button"
            disabled={scanningReceipt}
            onClick={() => receiptInputRef.current?.click()}
            className="rounded-lg border border-blue-500 bg-blue-600 px-6 py-2 text-white hover:bg-blue-500 disabled:opacity-60"
          >
            {scanningReceipt ? 'Scanning...' : 'Upload Parts Receipt'}
          </button>
          <button
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                setEditingId(null);
              } else {
                openCreateForm();
              }
            }}
            className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90"
          >
            {showForm ? 'Cancel' : 'Add Part'}
          </button>
        </div>

        {(scanningReceipt || scanProgress) && (
          <p className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-200">
            {scanProgress || 'Scanning parts receipt...'}
          </p>
        )}
        {receiptError && (
          <p className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200" role="alert">
            {receiptError}
          </p>
        )}
        {receiptNotice && <p className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-200" role="status">{receiptNotice}</p>}

        {activeReceipt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-2xl border border-gray-700 bg-[#111827] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-white">{activeReceipt.draft.document_type === 'outsourced_service' ? 'Review Sublet Service' : 'Review Parts Receipt'}</h2>
                  <p className="mt-1 text-sm text-gray-300">
                    {activeReceipt.fileName}. Extraction suggestions vary by distributor; verify every field before import.
                  </p>
                  {activeReceipt.draft.document_type === 'outsourced_service' && (
                    <p className="mt-2 text-sm text-amber-200">
                      Outsourced service lines are non-stockable and non-taxable. Select the repair ticket and enter the customer price separately from your cost.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptQueue(previous => previous.slice(1))}
                  className="rounded-lg border border-gray-600 px-3 py-1 text-gray-200"
                >
                  Close
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                <label className="text-sm text-gray-300">
                  Distributor
                  <input
                    value={activeReceipt.draft.distributor_name}
                    onChange={event => updateActiveDraft(draft => ({ ...draft, distributor_name: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
                  />
                </label>
                <label className="text-sm text-gray-300">
                  Invoice Number
                  <input
                    value={activeReceipt.draft.invoice_number}
                    onChange={event => updateActiveDraft(draft => ({ ...draft, invoice_number: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
                  />
                </label>
                <label className="text-sm text-gray-300">
                  Invoice Date
                  <input
                    type="date"
                    value={activeReceipt.draft.invoice_date}
                    onChange={event => updateActiveDraft(draft => ({ ...draft, invoice_date: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
                  />
                </label>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
                {([
                  ['Shipping', 'shipping_amount'],
                  ['Handling', 'handling_amount'],
                  ['LCD discount loss', 'lcd_amount'],
                  ['Supplier tax paid', 'tax_amount'],
                ] as const).filter(([, field]) => field !== 'lcd_amount' || activeReceipt.draft.document_type !== 'outsourced_service').map(([label, field]) => (
                  <label key={field} className="text-sm text-gray-300">
                    {label}
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={activeReceipt.draft.vision_missing_fields?.includes(({ shipping_amount: 'shipping', handling_amount: 'handling', lcd_amount: 'lcd', tax_amount: 'tax' } as const)[field]) ? '' : activeReceipt.draft[field]}
                      onChange={event => updateActiveDraft(draft => ({ ...draft, [field]: Number(event.target.value) || 0, vision_missing_fields: event.target.value ? draft.vision_missing_fields?.filter(item => item !== ({ shipping_amount: 'shipping', handling_amount: 'handling', lcd_amount: 'lcd', tax_amount: 'tax' } as const)[field]) : [...(draft.vision_missing_fields ?? []), ({ shipping_amount: 'shipping', handling_amount: 'handling', lcd_amount: 'lcd', tax_amount: 'tax' } as const)[field]] }))}
                      className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
                    />
                  </label>
                ))}
                <div className="text-sm text-gray-300">
                  {activeReceipt.draft.vision_total_estimated ? 'Estimated invoice total (before payment)' : 'Invoice total'}
                  <div className="mt-1 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white">
                    {activeReceipt.draft.vision_missing_fields?.includes('total') ? 'Not found' : `$${(activeReceipt.draft.vision_total_estimated
                      ? activeReceipt.draft.line_items.reduce((sum, line) => sum + line.quantity * line.unit_cost, 0)
                        + activeReceipt.draft.shipping_amount + activeReceipt.draft.handling_amount + activeReceipt.draft.lcd_amount + activeReceipt.draft.tax_amount
                      : activeReceipt.draft.invoice_total).toFixed(2)}`}
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <MissingInvoiceFields fields={activeReceipt.draft.document_type === 'outsourced_service' ? activeReceipt.draft.vision_missing_fields?.filter(field => field !== 'lcd') : activeReceipt.draft.vision_missing_fields} />
                <p className="text-xs text-gray-400">
                  {activeReceipt.draft.document_type === 'outsourced_service'
                    ? `Sublet costs and supplier charges are recorded as expenses.${activeReceipt.draft.lcd_amount ? ` Extracted LCD charge: $${activeReceipt.draft.lcd_amount.toFixed(2)}.` : ''}`
                    : 'Stockable quantities update inventory. Supplier tax paid makes the customer line non-taxable. Purchase cost, shipping, handling, LCD, and tax are recorded as distributor expenses; deposits and balance due do not replace the purchase cost.'}
                </p>
                {activeReceipt.draft.vision_missing_fields && <p className="text-xs text-amber-300">Review selling prices and tax settings before importing.</p>}
                {activeReceipt.draft.line_items.map((line, index) => (
                  <div key={index} className="grid grid-cols-1 gap-2 rounded-xl border border-gray-700 p-3 md:grid-cols-12">
                    {activeReceipt.draft.document_type !== 'outsourced_service' && <label className="text-xs text-gray-300 md:col-span-2">
                      Part number
                      <input
                        value={line.part_number}
                        onChange={event => updateReceiptLine(index, { part_number: event.target.value })}
                        placeholder="e.g. 4-5816"
                        className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-sm text-white"
                      />
                    </label>}
                    <label className="text-xs text-gray-300 md:col-span-3">
                      {activeReceipt.draft.document_type === 'outsourced_service' ? 'Service description' : 'Part name / description'}
                      <input
                        value={line.name}
                        onChange={event => updateReceiptLine(index, { name: event.target.value })}
                        placeholder="Name shown in inventory"
                        className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-sm text-white"
                      />
                    </label>
                    <label className="text-xs text-gray-300">
                      Qty received
                      <input
                        type="number"
                        min="1"
                        value={line.vision_amounts ? line.vision_amounts.qty ?? '' : line.quantity}
                        onChange={event => updateReceiptLine(index, { quantity: Number(event.target.value) || 0, ...(line.vision_amounts ? { vision_amounts: { ...line.vision_amounts, qty: event.target.value || null } } : {}) })}
                        className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-sm text-white"
                      />
                    </label>
                    <label className="text-xs text-gray-300">
                      Unit cost
                      <input
                        type="number"
                        step="any"
                        value={line.vision_amounts ? line.vision_amounts.unit_price ?? '' : line.unit_cost}
                        onChange={event => {
                          const unit_cost = Number(event.target.value) || 0;
                          const markup = activeReceipt.draft.sublet_markup_percent;
                          const previousSuggested = markup === undefined ? null : Number((line.unit_cost * (1 + markup / 100)).toFixed(2));
                          updateReceiptLine(index, { unit_cost,
                            ...(markup !== undefined && line.selling_price === previousSuggested ? { selling_price: Number((unit_cost * (1 + markup / 100)).toFixed(2)) } : {}),
                            ...(line.vision_amounts ? { vision_amounts: { ...line.vision_amounts, unit_price: event.target.value || null } } : {}),
                          });
                        }}
                        className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-sm text-white"
                      />
                    </label>
                    <label className="text-xs text-gray-300">
                      Selling price
                      <input
                        type="number"
                        step="0.01"
                        value={line.selling_price}
                        onChange={event => updateReceiptLine(index, { selling_price: Number(event.target.value) || 0 })}
                        className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-sm text-white"
                      />
                    </label>
                    <label className="text-xs text-gray-300 md:col-span-3">
                      Apply to repair ticket
                      <select
                        value={line.repair_id ?? ''}
                        onChange={event => updateReceiptLine(index, { repair_id: event.target.value ? Number(event.target.value) : null })}
                        className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-sm text-white"
                      >
                        <option value="">Do not apply to repair</option>
                        {repairs.map(repair => {
                          const paid = repair.payments.some(payment => payment.settlement);
                          const completed = repair.status.toUpperCase() === 'COMPLETE';
                          return (
                            <option key={repair.id} value={repair.id} disabled={paid || completed}>
                              {repair.customer?.name || 'Unknown customer'} - Boat: {repair.boat?.make || 'Unknown make'} - Engine: {repair.engine?.make || 'Unknown make'}
                              {paid ? ' (paid - charges locked)' : completed ? ' (complete - reopen first)' : ''}
                            </option>
                          );
                        })}
                      </select>
                      <span className="mt-1 block">Completed or previously paid tickets cannot receive new charges.</span>
                    </label>
                    <label className="flex items-center gap-2 pt-4 text-sm text-gray-300">
                      <input
                        type="checkbox"
                        checked={line.is_taxable}
                        onChange={event => updateReceiptLine(index, { is_taxable: event.target.checked })}
                      />
                      Taxable
                    </label>
                    {line.vision_amounts && <VisionLineReview amounts={line.vision_amounts} onChange={vision_amounts => updateReceiptLine(index, { vision_amounts })} />}
                    {activeReceipt.draft.document_type !== 'outsourced_service' && <label className="flex items-center gap-2 pt-4 text-sm text-gray-300">
                      <input type="checkbox" checked={line.is_stockable} onChange={event => updateReceiptLine(index, { is_stockable: event.target.checked })} />
                      Stockable
                    </label>}
                    <button
                      type="button"
                      onClick={() => removeReceiptLine(index)}
                      aria-label={`Remove part line ${index + 1}`}
                      className="rounded-lg border border-red-500/40 px-3 py-2 text-red-300"
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addReceiptLine}
                  className="rounded-lg border border-gray-600 px-4 py-2 text-gray-200"
                >
                  {activeReceipt.draft.document_type === 'outsourced_service' ? 'Add Service Line' : 'Add Part Line'}
                </button>
              </div>

              <details className="mt-4 rounded-lg border border-gray-700 p-3">
                <summary className="cursor-pointer text-sm text-gray-300">Extracted data / legacy OCR text</summary>
                <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-gray-300">
                  {activeReceipt.draft.raw_text || 'No text was recognized.'}
                </pre>
              </details>

              <div className="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={discardActiveReceipt}
                  className="mr-auto rounded-lg border border-red-500/40 px-4 py-2 text-red-200"
                >
                  Discard Draft
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptQueue(previous => previous.slice(1))}
                  className="rounded-lg border border-gray-600 px-4 py-2 text-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void saveActiveReceipt()}
                  className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-500"
                >
                  {activeReceipt.draft.document_type === 'outsourced_service' ? 'Import Sublet' : 'Import Parts'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {showForm && (
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-2xl font-bold mb-4">{editingId !== null ? 'Edit Part' : 'Register New Part'}</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                name="part_number"
                placeholder="Part Number"
                value={formData.part_number}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                name="name"
                placeholder="Part Name"
                value={formData.name}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                name="category"
                placeholder="Category"
                value={formData.category}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <textarea
                name="description"
                placeholder="Description"
                value={formData.description}
                onChange={handleInputChange}
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="number"
                step="0.01"
                name="unit_cost"
                placeholder="Unit Cost"
                value={formData.unit_cost}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="number"
                step="0.01"
                name="selling_price"
                placeholder="Selling Price"
                value={formData.selling_price}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <div>
                <label htmlFor="quantity_in_stock" className="mb-1 block text-sm font-semibold">
                  Quantity in Stock
                </label>
                <input
                  type="number"
                  id="quantity_in_stock"
                  name="quantity_in_stock"
                  value={formData.quantity_in_stock}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="reorder_level" className="mb-1 block text-sm font-semibold">
                  Reorder Level
                </label>
                <input
                  type="number"
                  id="reorder_level"
                  name="reorder_level"
                  value={formData.reorder_level}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={formData.is_taxable}
                onChange={event => setFormData(previous => ({ ...previous, is_taxable: event.target.checked }))}
              />
              Taxable part
            </label>
            {editingId !== null && (
              <section className="space-y-3 rounded-lg border border-gray-200 p-4">
                <h3 className="font-semibold">Linked Parts</h3>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={linkCandidate}
                    onChange={event => setLinkCandidate(event.target.value)}
                    className="min-w-[220px] flex-1 rounded-lg border border-gray-300 px-3 py-2"
                  >
                    <option value="">Select a part to link</option>
                    {availableLinkedParts.map(part => (
                      <option key={part.id} value={part.id}>{part.part_number} - {part.name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={addLinkedPart}
                    disabled={!linkCandidate}
                    className="rounded-lg bg-secondary px-4 py-2 text-white disabled:opacity-50"
                  >
                    Link Part
                  </button>
                </div>
                {linkError && <p className="text-sm text-red-600" role="alert">{linkError}</p>}
                <ul className="space-y-2 border-t border-gray-200 pt-3">
                  {linkedParts.length === 0 ? (
                    <li className="text-sm text-gray-500">No linked parts.</li>
                  ) : linkedParts.map(part => (
                    <li key={part.id} className="flex items-center justify-between gap-3 text-sm">
                      <span>{part.part_number} - {part.name}</span>
                      <button
                        type="button"
                        onClick={() => removeLinkedPart(part.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        Unlink
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <button
              type="submit"
              className="w-full bg-primary text-white py-2 rounded-lg hover:bg-opacity-90"
            >
              {editingId !== null ? 'Save Part' : 'Register Part'}
            </button>
          </form>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-lg overflow-hidden">
        {loading ? (
          <p className="p-6 text-center text-gray-500">Loading parts...</p>
        ) : inventoryParts.length === 0 ? (
          <p className="p-6 text-center text-gray-500">No parts registered yet</p>
        ) : (
          <table className="w-full">
            <thead className="bg-primary text-white">
              <tr>
                <th className="px-6 py-3 text-left">Part Number</th>
                <th className="px-6 py-3 text-left">Name</th>
                <th className="px-6 py-3 text-left">Category</th>
                <th className="px-6 py-3 text-left">Unit Cost</th>
                <th className="px-6 py-3 text-left">Selling Price</th>
                <th className="px-6 py-3 text-left">Distributor</th>
                <th className="px-6 py-3 text-center">Taxable</th>
                <th className="px-6 py-3 text-center">Stock Level</th>
                <th className="px-6 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {inventoryParts.map(part => (
                <tr key={part.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3 font-semibold">{part.part_number}</td>
                  <td className="px-6 py-3">{part.name}</td>
                  <td className="px-6 py-3">{part.category || '-'}</td>
                  <td className="px-6 py-3">${part.unit_cost.toFixed(2)}</td>
                  <td className="px-6 py-3">${part.selling_price.toFixed(2)}</td>
                  <td className="px-6 py-3">
                    {distributors.find(distributor => distributor.id === part.distributor_id)?.name || '-'}
                  </td>
                  <td className="px-6 py-3 text-center">{part.is_taxable ? 'Yes' : 'No'}</td>
                  <td className="px-6 py-3 text-center">
                    <span className={part.quantity_in_stock < 5 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}>
                      {part.quantity_in_stock}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => openEditForm(part)}
                      className="rounded-md border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:border-blue-500 hover:text-blue-600"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <section className="space-y-4 rounded-lg bg-white p-6 shadow-lg">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-2xl font-bold">Distributors</h2>
          <button
            type="button"
            onClick={() => openDistributorForm()}
            className="rounded-lg bg-primary px-4 py-2 text-white hover:bg-opacity-90"
          >
            Add Distributor
          </button>
        </div>
        {showDistributorForm && (
          <form onSubmit={saveDistributor} className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 p-4 md:grid-cols-2">
            <input required name="name" placeholder="Distributor name" value={distributorForm.name} onChange={event => setDistributorForm(previous => ({ ...previous, name: event.target.value }))} className="rounded-lg border border-gray-300 px-3 py-2" />
            <input name="contact_name" placeholder="Contact name" value={distributorForm.contact_name} onChange={event => setDistributorForm(previous => ({ ...previous, contact_name: event.target.value }))} className="rounded-lg border border-gray-300 px-3 py-2" />
            <input type="tel" name="phone" placeholder="Phone" value={distributorForm.phone} onChange={event => setDistributorForm(previous => ({ ...previous, phone: event.target.value }))} className="rounded-lg border border-gray-300 px-3 py-2" />
            <input type="email" name="email" placeholder="Email" value={distributorForm.email} onChange={event => setDistributorForm(previous => ({ ...previous, email: event.target.value }))} className="rounded-lg border border-gray-300 px-3 py-2" />
            <input type="url" name="website" placeholder="Website" value={distributorForm.website} onChange={event => setDistributorForm(previous => ({ ...previous, website: event.target.value }))} className="rounded-lg border border-gray-300 px-3 py-2" />
            <input name="address" placeholder="Address" value={distributorForm.address} onChange={event => setDistributorForm(previous => ({ ...previous, address: event.target.value }))} className="rounded-lg border border-gray-300 px-3 py-2" />
            <textarea name="notes" placeholder="Notes" value={distributorForm.notes} onChange={event => setDistributorForm(previous => ({ ...previous, notes: event.target.value }))} rows={2} className="rounded-lg border border-gray-300 px-3 py-2 md:col-span-2" />
            <div className="flex gap-2 md:col-span-2">
              <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-white">{editingDistributorId !== null ? 'Save Distributor' : 'Add Distributor'}</button>
              <button type="button" onClick={() => setShowDistributorForm(false)} className="rounded-lg border border-gray-300 px-4 py-2">Cancel</button>
            </div>
          </form>
        )}
        {distributors.length === 0 ? (
          <p className="text-gray-500">No distributors added yet.</p>
        ) : (
          <ul className="divide-y divide-gray-200">
            {distributors.map(distributor => (
              <li key={distributor.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div>
                  <h3 className="font-semibold">{distributor.name}</h3>
                  <p className="text-sm text-gray-600">
                    {[distributor.contact_name, distributor.phone, distributor.email].filter(Boolean).join(' · ') || 'No contact details'}
                  </p>
                  {distributor.website && <p className="text-sm text-gray-600">{distributor.website}</p>}
                  {distributor.address && <p className="text-sm text-gray-600">{distributor.address}</p>}
                  {distributor.notes && <p className="text-sm text-gray-600">{distributor.notes}</p>}
                </div>
                <button type="button" onClick={() => openDistributorForm(distributor)} className="rounded-md border border-gray-300 px-3 py-1 text-sm">Edit</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
