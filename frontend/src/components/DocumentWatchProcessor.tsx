import { useEffect, useRef } from 'react';
import { queueWatchedInvoiceReview, readWatchedInvoiceReviews, retryWatchedDocumentEvent, setWatchedDocumentError } from '../utils/watchedInvoiceQueue';
import { queueWatchedPartsReview, readWatchedPartsReviews, setWatchedPartsDocumentError } from '../utils/watchedPartsQueue';
import { queueWatchedExpenseReview, readWatchedExpenseReviews } from '../utils/watchedExpenseQueue';
import type { WatchedDocument } from '../../electron/types';

export default function DocumentWatchProcessor() {
  const processingIds = useRef(new Set<string>());
  const queuedIds = useRef(new Set<string>());
  const scanPipeline = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const documentWatch = window.documentWatch;
    if (!documentWatch) return;

    let active = true;
    const pendingDocuments = new Map<string, WatchedDocument>();

    const scanDocument = async (document: WatchedDocument) => {
      if (processingIds.current.has(document.id)) return;
      const existingReview = readWatchedInvoiceReviews()
        .find(review => review.watchedDocumentId === document.id);
      const existingPartsReview = readWatchedPartsReviews()
        .find(review => review.watchedDocumentId === document.id);
      const existingExpenseReview = readWatchedExpenseReviews()
        .find(review => review.watchedDocumentId === document.id);
      if (existingReview) {
        if (!existingReview.saved) setWatchedDocumentError(document.id, null);
        return;
      }
      if (existingPartsReview) {
        if (!existingPartsReview.saved) setWatchedPartsDocumentError(document.id, null);
        return;
      }
      if (existingExpenseReview) {
        if (!existingExpenseReview.saved) setWatchedDocumentError(document.id, null);
        return;
      }

      processingIds.current.add(document.id);
      window.dispatchEvent(new CustomEvent('watched-document-scan-state', {
        detail: { id: document.id, state: 'scanning', message: 'Preparing document for local vision extraction...' },
      }));
      try {
        const readDocument = window.documentWatch?.readDocument;
        if (!readDocument) throw new Error('The desktop document reader is unavailable.');
        const content = await readDocument(document.id);
        const fileBuffer = new ArrayBuffer(content.bytes.byteLength);
        new Uint8Array(fileBuffer).set(content.bytes);
        const file = new File([fileBuffer], content.name, { type: content.mimeType });
        const { scanSupplierInvoice } = await import('../utils/scanSupplierInvoice');
        const classified = await scanSupplierInvoice(file, message => {
          window.dispatchEvent(new CustomEvent('watched-document-scan-state', {
            detail: { id: document.id, state: 'scanning', message },
          }));
        });
        if (!active) return;

        if (classified.type === 'engine_order') {
          queueWatchedInvoiceReview({
            id: `watched-${document.id}`,
            fileName: document.name,
            watchedDocumentId: document.id,
            draft: classified.draft,
          });
          setWatchedDocumentError(document.id, null);
        } else if (classified.type === 'shop_expense') {
          queueWatchedExpenseReview({
            id: `watched-expense-${document.id}`,
            fileName: document.name,
            watchedDocumentId: document.id,
            draft: classified.draft,
          });
          setWatchedDocumentError(document.id, null);
        } else {
          queueWatchedPartsReview({
            id: `watched-parts-${document.id}`,
            fileName: document.name,
            watchedDocumentId: document.id,
            draft: classified.draft,
          });
          setWatchedPartsDocumentError(document.id, null);
          setWatchedDocumentError(document.id, null);
        }
        window.dispatchEvent(new CustomEvent('watched-document-scan-state', {
          detail: { id: document.id, state: 'complete' },
        }));
      } catch (error) {
        const message = `Unable to scan ${document.name}. ${error instanceof Error ? error.message : String(error)}`;
        console.error(message, error);
        if (active) {
          try {
            setWatchedDocumentError(document.id, message);
            setWatchedPartsDocumentError(document.id, message);
          } catch (storageError) {
            console.error('Unable to save the watched document error:', storageError);
            window.dispatchEvent(new CustomEvent('watched-document-scan-error', {
              detail: { id: document.id, message },
            }));
          }
        }
      } finally {
        processingIds.current.delete(document.id);
        window.dispatchEvent(new CustomEvent('watched-document-scan-state', {
          detail: { id: document.id, state: 'complete' },
        }));
      }
    };

    const enqueueDocument = (document: WatchedDocument) => {
      pendingDocuments.set(document.id, document);
      if (queuedIds.current.has(document.id)) return;
      queuedIds.current.add(document.id);
      const task = scanPipeline.current.then(() => scanDocument(document));
      scanPipeline.current = task.catch(error => {
        console.error(`Unexpected error processing watched document ${document.name}:`, error);
      }).finally(() => {
        queuedIds.current.delete(document.id);
      });
    };

    const onDocumentAdded = (document: WatchedDocument) => enqueueDocument(document);
    const onRetry = (event: Event) => {
      const document = (event as CustomEvent<WatchedDocument>).detail;
      if (document?.id) enqueueDocument(pendingDocuments.get(document.id) ?? document);
    };

    const unsubscribe = documentWatch.onDocumentAdded?.(onDocumentAdded);
    const unsubscribeScanner = window.aiScanner?.onStateChanged(state => {
      if (state.phase !== 'ready') return;
      void scanPipeline.current.then(() => {
        if (active) pendingDocuments.forEach(enqueueDocument);
      });
    });
    window.addEventListener(retryWatchedDocumentEvent, onRetry);
    void documentWatch.getPendingDocuments?.()
      .then(documents => {
        if (active) documents.forEach(enqueueDocument);
      })
      .catch(error => console.error('Unable to load documents waiting for scanning:', error));

    return () => {
      active = false;
      unsubscribe?.();
      unsubscribeScanner?.();
      window.removeEventListener(retryWatchedDocumentEvent, onRetry);
    };
  }, []);

  return null;
}
