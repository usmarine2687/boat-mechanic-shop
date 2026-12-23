import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { engineAPI, engineOrderAPI, engineStockAPI } from '../api';
import type { Engine, EngineOrder, EngineOrderCreate, EngineOrderLineCreate } from '../types';
import type { TohatsuInvoiceDraft } from '../utils/tohatsuInvoiceParser';
import VisionLineReview, { MissingInvoiceFields } from '../components/VisionLineReview';
import { withoutVisionAmounts } from '../utils/visionInvoice';
import type { WatchedDocument } from '../../electron/types';
import {
  readWatchedDocumentErrors,
  readWatchedInvoiceReviews,
  markWatchedInvoiceReviewSaved,
  removeWatchedInvoiceReview,
  requestWatchedDocumentRetry,
  setWatchedDocumentError,
  updateWatchedInvoiceReviewDraft,
  watchedDocumentErrorEvent,
  watchedInvoiceReviewEvent,
  type WatchedInvoiceReview,
} from '../utils/watchedInvoiceQueue';
import { queueWatchedPartsReview, readWatchedPartsReviews, watchedPartsReviewEvent, type WatchedPartsReview } from '../utils/watchedPartsQueue';
import {
  queueWatchedExpenseReview,
  readWatchedExpenseReviews,
  removeWatchedExpenseReview,
  watchedExpenseReviewEvent,
  type WatchedExpenseReview,
} from '../utils/watchedExpenseQueue';

const emptyLine: EngineOrderLineCreate = {
  item_number: '',
  model: '',
  description: '',
  horsepower: '',
  quantity_ordered: 1,
  unit_cost: 0,
  serial_numbers: [],
};

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const response = error.response?.data;
    if (response && typeof response === 'object' && 'detail' in response && typeof response.detail === 'string') {
      return response.detail;
    }
  }
  return error instanceof Error ? error.message : String(error);
}

function splitSerialNumbers(value: string): string[] {
  return value.split(/[\n,;]+/).map(serial => serial.trim()).filter(Boolean);
}

interface InvoiceReviewItem {
  id: string;
  fileName: string;
  watchedDocumentId?: string;
  draft: TohatsuInvoiceDraft;
}

export default function EngineStock() {
  const [engines, setEngines] = useState<Engine[]>([]);
  const [orders, setOrders] = useState<EngineOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showManualForm, setShowManualForm] = useState(false);
  const [make, setMake] = useState('Tohatsu');
  const [model, setModel] = useState('');
  const [horsepower, setHorsepower] = useState('');
  const [condition, setCondition] = useState<'' | 'New' | 'Used'>('');
  const [year, setYear] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [editingDetailsId, setEditingDetailsId] = useState<number | null>(null);
  const [details, setDetails] = useState<{ condition: '' | 'New' | 'Used'; year: string; sellingPrice: string }>({ condition: '', year: '', sellingPrice: '' });
  const [savingDetails, setSavingDetails] = useState(false);
  const [serialNumbers, setSerialNumbers] = useState('');
  const [addingStock, setAddingStock] = useState(false);
  const [receivingEngineId, setReceivingEngineId] = useState<number | null>(null);
  const [editingSerialId, setEditingSerialId] = useState<number | null>(null);
  const [serialDrafts, setSerialDrafts] = useState<Record<number, string>>({});
  const [savingSerialId, setSavingSerialId] = useState<number | null>(null);
  const [reviewQueue, setReviewQueue] = useState<InvoiceReviewItem[]>(() =>
    readWatchedInvoiceReviews()
      .filter(review => !review.saved)
      .map(review => ({
        ...review,
        draft: {
          ...review.draft,
          line_items: review.draft.line_items.length > 0 ? review.draft.line_items : [{ ...emptyLine }],
        },
      }))
  );
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [watchedDocuments, setWatchedDocuments] = useState<WatchedDocument[]>([]);
  const [watchDocumentErrors, setWatchDocumentErrors] = useState<Record<string, string>>(readWatchedDocumentErrors);
  const [watchedPartsReviewIds, setWatchedPartsReviewIds] = useState<Set<string>>(() =>
    new Set(readWatchedPartsReviews()
      .filter((review): review is WatchedPartsReview & { watchedDocumentId: string } => typeof review.watchedDocumentId === 'string')
      .map(review => review.watchedDocumentId))
  );
  const [watchedExpenseReviewIds, setWatchedExpenseReviewIds] = useState<Set<string>>(() =>
    new Set(readWatchedExpenseReviews()
      .filter((review): review is WatchedExpenseReview & { watchedDocumentId: string } => typeof review.watchedDocumentId === 'string')
      .map(review => review.watchedDocumentId))
  );
  const [watchedDocumentProgress, setWatchedDocumentProgress] = useState<Record<string, string>>({});
  const [watchDocumentRetryDisabled, setWatchDocumentRetryDisabled] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      readWatchedInvoiceReviews()
        .filter(review => review.saved)
        .map(review => [review.watchedDocumentId, true])
    )
  );
  const scanPipeline = useRef<Promise<void>>(Promise.resolve());
  const activeReview = reviewQueue[0];
  const invoiceDraft = activeReview?.draft ?? null;

  const loadStock = useCallback(async () => {
    setLoadError(null);
    try {
      const [engineResponse, orderResponse] = await Promise.all([
        engineAPI.list(0, 1000),
        engineOrderAPI.list(0, 100),
      ]);
      setEngines(engineResponse.data.filter(engine =>
        ['ordered', 'in_stock'].includes(engine.status.toLowerCase())
      ));
      setOrders(orderResponse.data);
    } catch (error) {
      console.error('Error loading engine stock:', error);
      setLoadError(`Unable to load engine stock. ${getErrorMessage(error)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStock();
  }, [loadStock]);

  const rememberWatchedDocument = useCallback((document: WatchedDocument) => {
    setWatchedDocuments(previous =>
      previous.some(item => item.id === document.id) ? previous : [...previous, document]
    );
  }, []);

  const enqueueScan = useCallback((job: () => Promise<void>) => {
    const queuedJob = scanPipeline.current.then(job, job);
    scanPipeline.current = queuedJob.catch(error => {
      console.error('Unexpected error in document scan queue:', error);
    });
    return queuedJob;
  }, []);

  const performScan = useCallback(async (file: File): Promise<void> => {
    setScanning(true);
    setScanProgress(`Preparing ${file.name} for local vision extraction...`);
    try {
      const { scanSupplierInvoice } = await import('../utils/scanSupplierInvoice');
      const classified = await scanSupplierInvoice(file, setScanProgress);
      if (classified.type === 'engine_order') {
        const parsed = classified.draft;
        setReviewQueue(previous => [...previous, {
          id: `manual-${Date.now()}-${Math.random()}`,
          fileName: file.name,
          draft: {
            ...parsed,
            line_items: parsed.line_items.length > 0 ? parsed.line_items : [{ ...emptyLine }],
          },
        }]);
        if (parsed.line_items.length === 0) {
          setActionError(`${file.name}: no engine lines were recognized. Review the extracted data and enter the engine lines manually.`);
        }
      } else if (classified.type === 'shop_expense') {
        queueWatchedExpenseReview({
          id: `manual-expense-${Date.now()}-${Math.random()}`,
          fileName: file.name,
          draft: classified.draft,
        });
        setMessage('Recognized as a shop expense. Open Financials to review it.');
      } else {
        queueWatchedPartsReview({
          id: `manual-parts-${Date.now()}-${Math.random()}`,
          fileName: file.name,
          draft: classified.draft,
        });
        setMessage('Recognized as a parts receipt or outsourced service. Open Parts to review it.');
      }
    } catch (error) {
      console.error(`Error scanning document ${file.name}:`, error);
      setActionError(`Unable to scan ${file.name}. ${getErrorMessage(error)}`);
    } finally {
      setScanning(false);
      setScanProgress('');
    }
  }, []);

  useEffect(() => {
    const documentWatch = window.documentWatch;
    if (!documentWatch) return;

    let active = true;
    const unsubscribeDocument = documentWatch.onDocumentAdded?.(rememberWatchedDocument);
    const onReviewReady = (event: Event) => {
      const review = (event as CustomEvent<WatchedInvoiceReview>).detail;
      if (!review) return;
      setReviewQueue(previous => previous.some(item =>
        item.id === review.id
        || (review.watchedDocumentId !== undefined && item.watchedDocumentId === review.watchedDocumentId)
      )
        ? previous
        : [...previous, {
          ...review,
          draft: {
            ...review.draft,
            line_items: review.draft.line_items.length > 0 ? review.draft.line_items : [{ ...emptyLine }],
          },
        }]
      );
      const watchedDocumentId = review.watchedDocumentId;
      if (watchedDocumentId) {
        setWatchDocumentErrors(previous => {
          const next = { ...previous };
          delete next[watchedDocumentId];
          return next;
        });
        setWatchDocumentRetryDisabled(previous => {
          const next = { ...previous };
          delete next[watchedDocumentId];
          return next;
        });
      }
    };
    const onPartsReviewReady = (event: Event) => {
      const review = (event as CustomEvent<WatchedPartsReview>).detail;
      const watchedDocumentId = review?.watchedDocumentId;
      if (!watchedDocumentId) return;
      setWatchedPartsReviewIds(previous => new Set(previous).add(watchedDocumentId));
      setWatchDocumentErrors(previous => {
        const next = { ...previous };
        delete next[watchedDocumentId];
        return next;
      });
    };
    const onExpenseReviewReady = (event: Event) => {
      const review = (event as CustomEvent<WatchedExpenseReview>).detail;
      const watchedDocumentId = review?.watchedDocumentId;
      if (!watchedDocumentId) return;
      setWatchedExpenseReviewIds(previous => new Set(previous).add(watchedDocumentId));
      setWatchDocumentErrors(previous => {
        const next = { ...previous };
        delete next[watchedDocumentId];
        return next;
      });
    };
    const onScanStateChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ id: string; state: string; message?: string }>).detail;
      if (!detail?.id) return;
      setWatchedDocumentProgress(previous => {
        const next = { ...previous };
        if (detail.state === 'scanning') next[detail.id] = detail.message || 'Scanning locally...';
        else delete next[detail.id];
        return next;
      });
    };
    const onDocumentError = (event: Event) => {
      const detail = (event as CustomEvent<{ id: string; message: string | null }>).detail;
      if (!detail?.id) return;
      setWatchDocumentErrors(previous => {
        const next = { ...previous };
        if (detail.message) next[detail.id] = detail.message;
        else delete next[detail.id];
        return next;
      });
      setWatchDocumentRetryDisabled(previous => {
        const next = { ...previous };
        if (detail.message) next[detail.id] = false;
        else delete next[detail.id];
        return next;
      });
    };
    window.addEventListener(watchedInvoiceReviewEvent, onReviewReady);
    window.addEventListener(watchedPartsReviewEvent, onPartsReviewReady);
    window.addEventListener(watchedExpenseReviewEvent, onExpenseReviewReady);
    window.addEventListener(watchedDocumentErrorEvent, onDocumentError);
    window.addEventListener('watched-document-scan-state', onScanStateChanged);
    setWatchDocumentErrors(readWatchedDocumentErrors());

    void documentWatch.getPendingDocuments?.()
      .then(documents => {
        if (!active) return;
        documents.forEach(rememberWatchedDocument);
      })
      .catch(error => {
        if (active) setActionError(`Unable to load pending watched documents. ${getErrorMessage(error)}`);
      });

    return () => {
      active = false;
      unsubscribeDocument?.();
      window.removeEventListener(watchedInvoiceReviewEvent, onReviewReady);
      window.removeEventListener(watchedPartsReviewEvent, onPartsReviewReady);
      window.removeEventListener(watchedExpenseReviewEvent, onExpenseReviewReady);
      window.removeEventListener(watchedDocumentErrorEvent, onDocumentError);
      window.removeEventListener('watched-document-scan-state', onScanStateChanged);
    };
  }, [rememberWatchedDocument]);

  const groupedStock = useMemo(() => {
    const groups = new Map<string, Engine[]>();
    engines.filter(engine => engine.status.toLowerCase() === 'in_stock').forEach(engine => {
      const key = [engine.make || 'Unknown make', engine.model || 'Unspecified model'].join(' ');
      groups.set(key, [...(groups.get(key) ?? []), engine]);
    });
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [engines]);

  const groupedOrderedStock = useMemo(() => {
    const groups = new Map<string, Engine[]>();
    engines.filter(engine => engine.status.toLowerCase() === 'ordered').forEach(engine => {
      const key = [engine.make || 'Unknown make', engine.model || 'Unspecified model'].join(' ');
      groups.set(key, [...(groups.get(key) ?? []), engine]);
    });
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [engines]);

  const orderInvoiceByLineId = useMemo(() => {
    const invoiceByLineId = new Map<number, string>();
    orders.forEach(order => {
      order.line_items.forEach(line => {
        invoiceByLineId.set(line.id, order.invoice_number || `Order #${order.id}`);
      });
    });
    return invoiceByLineId;
  }, [orders]);

  const orderedEngines = engines.filter(engine => engine.status.toLowerCase() === 'ordered');
  const inStockCount = engines.filter(engine => engine.status.toLowerCase() === 'in_stock').length;

  const addManualStock = async (event: React.FormEvent) => {
    event.preventDefault();
    setActionError(null);
    setMessage(null);
    const serials = splitSerialNumbers(serialNumbers);
    if (!model.trim() || serials.length === 0) {
      setActionError('Enter an engine model and at least one serial number.');
      return;
    }

    setAddingStock(true);
    try {
      await engineStockAPI.create({
        serial_numbers: serials,
        engine_type: 'OUTBOARD',
        make: make.trim() || 'Tohatsu',
        model: model.trim(),
        horsepower: horsepower.trim() || null,
        condition: condition || null,
        year: year ? Number(year) : null,
        selling_price: sellingPrice ? Number(sellingPrice) : null,
      });
      setModel('');
      setHorsepower('');
      setCondition('');
      setYear('');
      setSellingPrice('');
      setSerialNumbers('');
      setShowManualForm(false);
      setMessage(`${serials.length} engine${serials.length === 1 ? '' : 's'} added to in-stock inventory.`);
      await loadStock();
    } catch (error) {
      console.error('Error adding existing engines to stock:', error);
      setActionError(`Unable to add stock. ${getErrorMessage(error)}`);
    } finally {
      setAddingStock(false);
    }
  };

  const scanDocument = async (file: File | undefined) => {
    if (!file) return;
    setActionError(null);
    setMessage(null);
    await enqueueScan(async () => {
      await performScan(file);
    });
  };

  const updateInvoiceDraft = (field: keyof Omit<TohatsuInvoiceDraft, 'line_items' | 'raw_text'>, value: string | number) => {
    updateCurrentDraft(draft => ({
      ...draft,
      [field]: value,
      ...(field === 'invoice_total' && draft.vision_missing_fields
        ? { vision_missing_fields: draft.vision_missing_fields.filter(item => item !== 'total') }
        : {}),
    }));
  };

  const updateInvoiceLine = (index: number, patch: Partial<EngineOrderLineCreate>) => {
    updateCurrentDraft(draft => ({
      ...draft,
      line_items: draft.line_items.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line
      ),
    }));
  };

  const updateCurrentDraft = (update: (draft: TohatsuInvoiceDraft) => TohatsuInvoiceDraft) => {
    const currentReview = reviewQueue[0];
    if (!currentReview) return;
    const updatedDraft = update(currentReview.draft);
    setReviewQueue(previous => previous.map((item, index) =>
      index === 0 ? { ...item, draft: updatedDraft } : item
    ));
    if (currentReview.watchedDocumentId) {
      try {
        updateWatchedInvoiceReviewDraft(currentReview.watchedDocumentId, updatedDraft);
      } catch (error) {
        setActionError(`Unable to save edits to ${currentReview.fileName} locally. ${getErrorMessage(error)}`);
      }
    }
  };

  const discardWatchedDocument = async (document: WatchedDocument) => {
    const acknowledgeDocument = window.documentWatch?.acknowledgeDocument;
    if (!acknowledgeDocument) {
      setActionError('Unable to remove the watched document from the review queue.');
      return;
    }
    try {
      await acknowledgeDocument(document.id);
      removeWatchedInvoiceReview(document.id);
      removeWatchedExpenseReview(document.id);
      setWatchedDocumentError(document.id, null);
      setWatchedDocuments(previous => previous.filter(item => item.id !== document.id));
      setWatchDocumentErrors(previous => {
        const next = { ...previous };
        delete next[document.id];
        return next;
      });
      setWatchDocumentRetryDisabled(previous => {
        const next = { ...previous };
        delete next[document.id];
        return next;
      });
    } catch (error) {
      setActionError(`Unable to remove ${document.name} from the review queue. ${getErrorMessage(error)}`);
    }
  };

  const retryWatchedDocument = (document: WatchedDocument) => {
    setActionError(null);
    try {
      setWatchedDocumentError(document.id, null);
      setWatchDocumentErrors(previous => {
        const next = { ...previous };
        delete next[document.id];
        return next;
      });
      requestWatchedDocumentRetry(document);
    } catch (error) {
      setActionError(`Unable to retry ${document.name}. ${getErrorMessage(error)}`);
    }
  };

  const discardCurrentReview = async () => {
    if (!activeReview) return;
    const watchedDocumentId = activeReview.watchedDocumentId;
    if (watchedDocumentId) {
      const acknowledgeDocument = window.documentWatch?.acknowledgeDocument;
      if (!acknowledgeDocument) {
        setActionError('Unable to remove the watched document from the review queue.');
        return;
      }
      try {
        await acknowledgeDocument(watchedDocumentId);
        removeWatchedInvoiceReview(watchedDocumentId);
        setWatchedDocumentError(watchedDocumentId, null);
        setWatchedDocuments(previous => previous.filter(item => item.id !== watchedDocumentId));
        setWatchDocumentErrors(previous => {
          const next = { ...previous };
          delete next[watchedDocumentId];
          return next;
        });
        setWatchDocumentRetryDisabled(previous => {
          const next = { ...previous };
          delete next[watchedDocumentId];
          return next;
        });
      } catch (error) {
        setActionError(`Unable to discard ${activeReview.fileName}. ${getErrorMessage(error)}`);
        return;
      }
    } else {
      removeWatchedInvoiceReview(activeReview.id);
    }
    setReviewQueue(previous => previous.slice(1));
    setActionError(null);
  };

  const saveScannedOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!invoiceDraft || !activeReview) return;
    if (!invoiceDraft.supplier.trim()) {
      setActionError('Enter the supplier before saving.');
      return;
    }

    const lineItems = invoiceDraft.line_items
      .filter(line => line.model.trim())
      .map(line => ({
        ...withoutVisionAmounts(line),
        model: line.model.trim(),
        item_number: line.item_number?.trim() || null,
        description: line.description?.trim() || null,
        horsepower: line.horsepower?.trim() || null,
        serial_numbers: line.serial_numbers.map(serial => serial.trim()).filter(Boolean),
      }));
    if (lineItems.length === 0) {
      setActionError('Add at least one engine model before saving this order.');
      return;
    }
    if (invoiceDraft.line_items.some(line => line.vision_amounts && (line.vision_amounts.qty === null || line.vision_amounts.unit_price === null))) {
      setActionError('Enter the missing quantity and unit cost before saving.');
      return;
    }
    if (lineItems.some(line => line.serial_numbers.length > line.quantity_ordered)) {
      setActionError('A line cannot have more serial numbers than ordered units.');
      return;
    }

    const order: EngineOrderCreate = {
      supplier: invoiceDraft.supplier.trim(),
      engine_make: invoiceDraft.engine_make.trim() || null,
      invoice_number: invoiceDraft.invoice_number.trim() || null,
      invoice_date: invoiceDraft.invoice_date || null,
      work_order: invoiceDraft.work_order.trim() || null,
      purchase_order: invoiceDraft.purchase_order.trim() || null,
      terms: invoiceDraft.terms.trim() || null,
      invoice_total: invoiceDraft.vision_missing_fields?.includes('total')
        ? null
        : invoiceDraft.vision_missing_fields ? invoiceDraft.invoice_total : invoiceDraft.invoice_total > 0 ? invoiceDraft.invoice_total : null,
      line_items: lineItems,
    };

    setActionError(null);
    setMessage(null);
    setSavingOrder(true);
    try {
      const response = await engineOrderAPI.create(order);
      const engineCount = response.data.line_items.reduce((total, line) => total + line.engines.length, 0);
      setReviewQueue(previous => previous.slice(1));
      const watchedDocumentId = activeReview.watchedDocumentId;
      if (watchedDocumentId) {
        try {
          const acknowledgeDocument = window.documentWatch?.acknowledgeDocument;
          if (!acknowledgeDocument) throw new Error('The desktop document watcher is unavailable.');
          await acknowledgeDocument(watchedDocumentId, true);
          removeWatchedInvoiceReview(watchedDocumentId);
          setWatchedDocumentError(watchedDocumentId, null);
          setWatchedDocuments(previous => previous.filter(item => item.id !== watchedDocumentId));
          setWatchDocumentErrors(previous => {
            const next = { ...previous };
            delete next[watchedDocumentId];
            return next;
          });
          setWatchDocumentRetryDisabled(previous => {
            const next = { ...previous };
            delete next[watchedDocumentId];
            return next;
          });
        } catch (error) {
          const warning = `Order saved, but ${activeReview.fileName} remains in the watched-document queue. ${getErrorMessage(error)}`;
          setActionError(warning);
          try {
            markWatchedInvoiceReviewSaved(watchedDocumentId);
            setWatchedDocumentError(watchedDocumentId, warning);
          } catch (storageError) {
            console.error('Unable to persist the saved watched invoice state:', storageError);
          }
          setWatchDocumentErrors(previous => ({ ...previous, [watchedDocumentId]: warning }));
          setWatchDocumentRetryDisabled(previous => ({ ...previous, [watchedDocumentId]: true }));
        }
      } else {
        removeWatchedInvoiceReview(activeReview.id);
      }
      setMessage(`Order saved with ${engineCount} engine${engineCount === 1 ? '' : 's'} marked ordered.`);
      await loadStock();
    } catch (error) {
      console.error('Error saving scanned engine order:', error);
      setActionError(`Unable to save the order. ${getErrorMessage(error)}`);
    } finally {
      setSavingOrder(false);
    }
  };

  const receiveEngine = async (engine: Engine) => {
    setActionError(null);
    setMessage(null);
    setReceivingEngineId(engine.id);
    try {
      const response = await engineStockAPI.receive(engine.id);
      setEngines(previous => previous.map(item =>
        item.id === response.data.id ? response.data : item
      ));
      setMessage(`${engine.model || 'Engine'} ${engine.serial_number || ''} marked in stock.`);
    } catch (error) {
      console.error('Error receiving engine:', error);
      setActionError(`Unable to receive this engine. ${getErrorMessage(error)}`);
    } finally {
      setReceivingEngineId(null);
    }
  };

  const editSerial = (engine: Engine) => {
    setEditingSerialId(engine.id);
    setSerialDrafts(previous => ({ ...previous, [engine.id]: engine.serial_number || '' }));
  };

  const saveSerial = async (engine: Engine) => {
    setActionError(null);
    setMessage(null);
    setSavingSerialId(engine.id);
    try {
      const response = await engineAPI.update(engine.id, {
        serial_number: serialDrafts[engine.id]?.trim() || null,
      });
      setEngines(previous => previous.map(item =>
        item.id === response.data.id ? response.data : item
      ));
      setEditingSerialId(null);
      setMessage('Engine serial number saved.');
    } catch (error) {
      console.error('Error updating engine serial number:', error);
      setActionError(`Unable to save the serial number. ${getErrorMessage(error)}`);
    } finally {
      setSavingSerialId(null);
    }
  };

  const saleDetails = (engine: Engine) => {
    if (editingDetailsId !== engine.id) return (
      <div className="text-sm text-gray-400">
        {[engine.condition || 'Condition not recorded', engine.year || 'Year not recorded',
          engine.selling_price == null ? 'Price not recorded' : `$${engine.selling_price.toFixed(2)}`].join(' · ')}
        {' '}<button type="button" className="font-semibold text-blue-300 hover:text-blue-200" onClick={() => {
          setDetails({ condition: engine.condition || '', year: engine.year?.toString() || '', sellingPrice: engine.selling_price?.toString() ?? '' });
          setEditingDetailsId(engine.id);
        }}>Edit sale details</button>
      </div>
    );
    return <div className="mt-2 flex flex-wrap items-end gap-2">
      <label className="text-xs">Condition<select className="block rounded border border-gray-600 bg-gray-900 p-1 text-white" value={details.condition}
        onChange={event => setDetails({ ...details, condition: event.target.value as '' | 'New' | 'Used' })}>
        <option value="">Not recorded</option><option value="New">New</option><option value="Used">Used</option>
      </select></label>
      <label className="text-xs">Year<input type="number" min="1800" max="9999" className="block w-24 rounded border border-gray-600 bg-gray-900 p-1 text-white"
        value={details.year} onChange={event => setDetails({ ...details, year: event.target.value })} /></label>
      <label className="text-xs">Selling price<input type="number" min="0" step="0.01" className="block w-28 rounded border border-gray-600 bg-gray-900 p-1 text-white"
        value={details.sellingPrice} onChange={event => setDetails({ ...details, sellingPrice: event.target.value })} /></label>
      <button type="button" disabled={savingDetails} className="rounded bg-primary px-2 py-1 text-sm disabled:opacity-50" onClick={() => void (async () => {
        setActionError(null); setSavingDetails(true);
        try {
          const response = await engineAPI.update(engine.id, {
            condition: details.condition || null, year: details.year ? Number(details.year) : null,
            selling_price: details.sellingPrice ? Number(details.sellingPrice) : null,
          });
          setEngines(previous => previous.map(item => item.id === engine.id ? response.data : item));
          setEditingDetailsId(null);
          setMessage('Engine sale details saved.');
        } catch (error) {
          setActionError(`Unable to save engine details. ${getErrorMessage(error)}`);
        } finally { setSavingDetails(false); }
      })()}>Save</button>
      <button type="button" disabled={savingDetails} className="rounded border border-gray-600 px-2 py-1 text-sm" onClick={() => setEditingDetailsId(null)}>Cancel</button>
    </div>;
  };

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.24em] text-gray-400">Inventory</p>
          <h1 className="text-4xl font-bold">Engine Stock</h1>
          <p className="mt-2 max-w-3xl text-sm text-gray-300">
            Track new engines by model and serial number. Supplier documents are classified locally and reviewed in the matching workflow.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="cursor-pointer rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-opacity-90">
            {scanning ? 'Scanning...' : 'Scan Supplier Document'}
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.bmp,application/pdf,image/jpeg,image/png,image/webp,image/bmp"
              disabled={scanning}
              onChange={event => {
                void scanDocument(event.target.files?.[0]);
                event.target.value = '';
              }}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowManualForm(previous => !previous)}
            className="rounded-lg border border-gray-600 bg-gray-800 px-4 py-2 font-semibold text-white hover:border-gray-400"
          >
            {showManualForm ? 'Cancel Manual Entry' : 'Add Existing Stock'}
          </button>
        </div>
      </div>

      {watchedDocuments.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-gray-800 bg-[#111827] p-5">
              <div className="space-y-2 border-t border-gray-700 pt-3">
                <h3 className="font-semibold">Detected Documents</h3>
                {watchedDocuments.map(document => {
                  const reviewIsReady = reviewQueue.some(item => item.watchedDocumentId === document.id);
                  const partsReviewIsReady = watchedPartsReviewIds.has(document.id);
                  const expenseReviewIsReady = watchedExpenseReviewIds.has(document.id);
                  const scanError = watchDocumentErrors[document.id];
                  const scanProgressMessage = watchedDocumentProgress[document.id];
                  return (
                    <div key={document.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-900 px-3 py-2">
                      <div className="min-w-0">
                        <p className="break-all font-medium">{document.name}</p>
                        <p className={`text-sm ${scanError ? 'text-red-200' : 'text-gray-400'}`}>
                          {scanError || (reviewIsReady
                            ? 'Engine purchase ready for review'
                            : partsReviewIsReady
                              ? 'Parts receipt ready — review in Parts'
                              : expenseReviewIsReady
                                ? 'Shop expense ready — review in Financials'
                              : scanProgressMessage || 'Waiting to scan')}
                        </p>
                      </div>
                      {partsReviewIsReady && (
                        <Link to="/parts" className="rounded border border-blue-500/50 px-3 py-1 text-sm font-semibold text-blue-200 hover:bg-blue-500/10">
                          Review Parts
                        </Link>
                      )}
                      {expenseReviewIsReady && (
                        <Link to="/financials" className="rounded border border-emerald-500/50 px-3 py-1 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/10">
                          Review Expense
                        </Link>
                      )}
                      {scanError && (
                        <div className="flex gap-2">
                          {!watchDocumentRetryDisabled[document.id] && (
                            <button
                              type="button"
                              onClick={() => retryWatchedDocument(document)}
                              disabled={scanning}
                              className="rounded border border-gray-600 px-3 py-1 text-sm font-semibold disabled:opacity-50"
                            >
                              Retry
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void discardWatchedDocument(document)}
                            className="rounded border border-red-800 px-3 py-1 text-sm font-semibold text-red-200"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
        </section>
      )}

      {(loadError || actionError) && (
        <p className="rounded-lg bg-red-950 p-3 text-red-200" role="alert">{loadError || actionError}</p>
      )}
      {message && <p className="rounded-lg bg-green-950 p-3 text-green-200" role="status">{message}</p>}
      {scanning && <p className="rounded-lg bg-gray-900 p-3 text-gray-200" role="status">{scanProgress}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <div className="text-sm uppercase tracking-wider text-gray-400">Ordered</div>
          <div className="mt-2 text-3xl font-bold">{orderedEngines.length}</div>
        </div>
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <div className="text-sm uppercase tracking-wider text-gray-400">In Stock</div>
          <div className="mt-2 text-3xl font-bold">{inStockCount}</div>
        </div>
      </div>

      {showManualForm && (
        <form onSubmit={addManualStock} className="space-y-4 rounded-2xl border border-gray-800 bg-[#111827] p-5">
          <div>
            <h2 className="text-xl font-bold">Add Pre-Existing Stock</h2>
            <p className="mt-1 text-sm text-gray-300">Enter one or more serial numbers for the same make and model.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="block text-sm font-medium">
              Make
              <input value={make} onChange={event => setMake(event.target.value)} required className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">
              Model
              <input value={model} onChange={event => setModel(event.target.value)} required className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">
              Horsepower
              <input value={horsepower} onChange={event => setHorsepower(event.target.value)} placeholder="Optional" className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">Condition
              <select value={condition} onChange={event => setCondition(event.target.value as '' | 'New' | 'Used')} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white">
                <option value="">Not recorded</option><option value="New">New</option><option value="Used">Used</option>
              </select>
            </label>
            <label className="block text-sm font-medium">Year
              <input type="number" min="1800" max="9999" value={year} onChange={event => setYear(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">Selling price
              <input type="number" min="0" step="0.01" value={sellingPrice} onChange={event => setSellingPrice(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Serial numbers
            <textarea
              value={serialNumbers}
              onChange={event => setSerialNumbers(event.target.value)}
              placeholder="One serial per line"
              rows={4}
              required
              className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
            />
          </label>
          <button type="submit" disabled={addingStock} className="rounded-lg bg-primary px-4 py-2 font-semibold disabled:opacity-50">
            {addingStock ? 'Adding...' : 'Add to In-Stock'}
          </button>
        </form>
      )}

      {invoiceDraft && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Review scanned engine order">
        <form onSubmit={saveScannedOrder} className="mx-auto max-w-5xl space-y-5 rounded-2xl border border-blue-800 bg-[#111827] p-5">
          <div>
            <h2 className="text-2xl font-bold">Review Scanned Engine Order</h2>
            <p className="mt-1 text-sm text-gray-300">
              {activeReview?.fileName} · {reviewQueue.length} draft{reviewQueue.length === 1 ? '' : 's'} awaiting review
            </p>
            <p className="mt-1 text-sm text-amber-200">Extracted suggestions can be wrong. Check invoice details, quantities, costs, and serial numbers before saving.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-sm font-medium">
              Supplier / dealer
              <input value={invoiceDraft.supplier} onChange={event => updateInvoiceDraft('supplier', event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">
              Engine make
              <input value={invoiceDraft.engine_make} onChange={event => updateInvoiceDraft('engine_make', event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">
              Invoice number
              <input value={invoiceDraft.invoice_number} onChange={event => updateInvoiceDraft('invoice_number', event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">
              Invoice date
              <input type="date" value={invoiceDraft.invoice_date} onChange={event => updateInvoiceDraft('invoice_date', event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">
              Work order
              <input value={invoiceDraft.work_order} onChange={event => updateInvoiceDraft('work_order', event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">
              Purchase order
              <input value={invoiceDraft.purchase_order} onChange={event => updateInvoiceDraft('purchase_order', event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">
              Terms
              <input value={invoiceDraft.terms} onChange={event => updateInvoiceDraft('terms', event.target.value)} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
            </label>
            <label className="block text-sm font-medium">
              Invoice total
              <input
                type="number"
                min="0"
                step="0.01"
                value={invoiceDraft.vision_missing_fields
                  ? invoiceDraft.vision_missing_fields.includes('total') ? '' : invoiceDraft.invoice_total
                  : invoiceDraft.invoice_total || ''}
                onChange={event => {
                  const value = event.target.value;
                  updateCurrentDraft(draft => ({
                    ...draft,
                    invoice_total: Number(value) || 0,
                    ...(draft.vision_missing_fields ? {
                      vision_missing_fields: value
                        ? draft.vision_missing_fields.filter(item => item !== 'total')
                        : [...new Set([...draft.vision_missing_fields, 'total'])],
                    } : {}),
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
              />
            </label>
          </div>

          <div className="space-y-4">
            <MissingInvoiceFields fields={invoiceDraft.vision_missing_fields} />
            {invoiceDraft.line_items.map((line, index) => (
              <fieldset key={index} className="space-y-3 rounded-xl border border-gray-700 p-4">
                <legend className="px-2 font-semibold">Engine line {index + 1}</legend>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Model
                    <input required value={line.model} onChange={event => updateInvoiceLine(index, { model: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
                  </label>
                  <label className="block text-sm font-medium">
                    Item number
                    <input value={line.item_number || ''} onChange={event => updateInvoiceLine(index, { item_number: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
                  </label>
                  <label className="block text-sm font-medium">
                    Description
                    <input value={line.description || ''} onChange={event => updateInvoiceLine(index, { description: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
                  </label>
                  <label className="block text-sm font-medium">
                    Horsepower
                    <input value={line.horsepower || ''} onChange={event => updateInvoiceLine(index, { horsepower: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
                  </label>
                  <label className="block text-sm font-medium">
                    Quantity ordered
                    <input type="number" min="1" step="1" required value={line.vision_amounts ? line.vision_amounts.qty ?? '' : line.quantity_ordered} onChange={event => updateInvoiceLine(index, { quantity_ordered: Number(event.target.value) || 0, ...(line.vision_amounts ? { vision_amounts: { ...line.vision_amounts, qty: event.target.value || null } } : {}) })} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
                  </label>
                  <label className="block text-sm font-medium">
                    Unit cost
                    <input type="number" min="0" step="any" required value={line.vision_amounts ? line.vision_amounts.unit_price ?? '' : line.unit_cost} onChange={event => updateInvoiceLine(index, { unit_cost: Number(event.target.value) || 0, ...(line.vision_amounts ? { vision_amounts: { ...line.vision_amounts, unit_price: event.target.value || null } } : {}) })} className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white" />
                  </label>
                  <label className="block text-sm font-medium md:col-span-2">
                    Serial numbers
                    <textarea
                      value={line.serial_numbers.join('\n')}
                      onChange={event => updateInvoiceLine(index, { serial_numbers: splitSerialNumbers(event.target.value) })}
                      placeholder="One serial per line"
                      rows={3}
                      className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
                    />
                  </label>
                </div>
                {line.vision_amounts && <VisionLineReview amounts={line.vision_amounts} onChange={vision_amounts => updateInvoiceLine(index, { vision_amounts })} />}
                {invoiceDraft.line_items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => updateCurrentDraft(draft => ({
                      ...draft,
                      line_items: draft.line_items.filter((_, lineIndex) => lineIndex !== index),
                    }))}
                    className="text-sm font-semibold text-red-300 hover:text-red-200"
                  >
                    Remove line
                  </button>
                )}
              </fieldset>
            ))}
            <button
              type="button"
              onClick={() => updateCurrentDraft(draft => ({
                ...draft,
                line_items: [...draft.line_items, { ...emptyLine }],
              }))}
              className="rounded-lg border border-gray-600 px-4 py-2 text-sm font-semibold hover:border-gray-400"
            >
              Add Engine Line
            </button>
          </div>

          <details className="rounded-lg border border-gray-700 p-3">
            <summary className="cursor-pointer font-semibold">View extracted data / legacy OCR text</summary>
            <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-gray-300">{invoiceDraft.raw_text || 'No text was recognized.'}</pre>
          </details>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={savingOrder} className="rounded-lg bg-primary px-5 py-2 font-semibold disabled:opacity-50">
              {savingOrder ? 'Saving Order...' : 'Save as Ordered'}
            </button>
            <button type="button" onClick={() => void discardCurrentReview()} disabled={savingOrder} className="rounded-lg border border-gray-600 px-5 py-2 font-semibold disabled:opacity-50">
              Discard Draft
            </button>
          </div>
        </form>
        </div>
      )}

      <section className="space-y-4 rounded-2xl border border-gray-800 bg-[#111827] p-5">
        <div>
          <h2 className="text-2xl font-bold">Engines by Model</h2>
          <p className="mt-1 text-sm text-gray-300">Ordered units stay out of in-stock inventory until each is marked received.</p>
        </div>
        {loading ? (
          <p className="text-gray-300">Loading engine stock...</p>
        ) : groupedStock.length === 0 ? (
          <p className="text-gray-300">No engines are currently in stock.</p>
        ) : (
          <div className="space-y-4">
            {groupedStock.map(([groupName, groupEngines]) => (
              <div key={groupName} className="overflow-hidden rounded-xl border border-gray-700">
                <h3 className="bg-gray-900 px-4 py-3 font-semibold">{groupName} <span className="text-sm text-gray-400">({groupEngines.length})</span></h3>
                <div className="divide-y divide-gray-700">
                  {groupEngines.map(engine => (
                    <div key={engine.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
                      <div>
                        {editingSerialId === engine.id ? (
                          <div className="flex flex-wrap gap-2">
                            <input
                              aria-label={`Serial number for ${engine.model || 'engine'}`}
                              value={serialDrafts[engine.id] ?? ''}
                              onChange={event => setSerialDrafts(previous => ({ ...previous, [engine.id]: event.target.value }))}
                              className="min-w-48 rounded-lg border border-gray-600 bg-gray-900 px-3 py-1.5 text-white"
                            />
                            <button type="button" onClick={() => void saveSerial(engine)} disabled={savingSerialId === engine.id} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold disabled:opacity-50">
                              {savingSerialId === engine.id ? 'Saving...' : 'Save Serial'}
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{engine.serial_number || 'Serial not recorded'}</span>
                            <button type="button" onClick={() => editSerial(engine)} className="text-xs font-semibold text-blue-300 hover:text-blue-200">Edit serial</button>
                          </div>
                        )}
                        <div className="text-sm text-gray-400">
                          {engine.horsepower ? `${engine.horsepower} HP · ` : ''}
                          {engine.order_line_id ? `Invoice ${orderInvoiceByLineId.get(engine.order_line_id) || 'order'}` : 'Pre-existing stock'}
                        </div>
                        {saleDetails(engine)}
                      </div>
                      <span className="w-fit rounded-full bg-green-950 px-3 py-1 text-sm font-semibold text-green-200">In Stock</span>
                      <span className="text-sm text-gray-400">Available</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-gray-800 bg-[#111827] p-5">
        <div>
          <h2 className="text-2xl font-bold">On Order</h2>
          <p className="mt-1 text-sm text-gray-300">Receive units individually as they arrive, including partial shipments.</p>
        </div>
        {loading ? (
          <p className="text-gray-300">Loading orders...</p>
        ) : groupedOrderedStock.length === 0 ? (
          <p className="text-gray-300">No engines are currently marked ordered.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-gray-700">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-900">
                <tr>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Serial Number</th>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              {groupedOrderedStock.map(([groupName, groupEngines]) => (
                <tbody key={groupName}>
                  <tr className="border-t border-gray-700 bg-gray-900 font-semibold">
                    <td colSpan={4} className="px-4 py-3">{groupName} ({groupEngines.length})</td>
                  </tr>
                  {groupEngines.map(engine => (
                    <tr key={engine.id} className="border-t border-gray-700">
                      <td className="px-4 py-3">{engine.make} {engine.model}{saleDetails(engine)}</td>
                      <td className="px-4 py-3">
                        {editingSerialId === engine.id ? (
                          <input
                            aria-label={`Serial number for ${engine.model || 'engine'}`}
                            value={serialDrafts[engine.id] ?? ''}
                            onChange={event => setSerialDrafts(previous => ({ ...previous, [engine.id]: event.target.value }))}
                            className="w-full min-w-36 rounded-lg border border-gray-600 bg-gray-900 px-3 py-1.5 text-white"
                          />
                        ) : engine.serial_number || 'Not assigned'}
                      </td>
                      <td className="px-4 py-3">{engine.order_line_id ? orderInvoiceByLineId.get(engine.order_line_id) || '—' : '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {editingSerialId === engine.id ? (
                            <>
                              <button type="button" onClick={() => void saveSerial(engine)} disabled={savingSerialId === engine.id} className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-white disabled:opacity-50">
                                {savingSerialId === engine.id ? 'Saving...' : 'Save Serial'}
                              </button>
                              <button type="button" onClick={() => setEditingSerialId(null)} disabled={savingSerialId === engine.id} className="rounded-lg border border-gray-600 px-3 py-1.5 font-semibold disabled:opacity-50">Cancel</button>
                            </>
                          ) : (
                            <>
                              <button type="button" onClick={() => editSerial(engine)} className="rounded-lg border border-gray-600 px-3 py-1.5 font-semibold">Edit Serial</button>
                              <button
                                type="button"
                                onClick={() => void receiveEngine(engine)}
                                disabled={receivingEngineId === engine.id}
                                className="rounded-lg bg-secondary px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                              >
                                {receivingEngineId === engine.id ? 'Receiving...' : 'Mark Received'}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
