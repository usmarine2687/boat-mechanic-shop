import type { WatchedDocument } from '../../electron/types';
import type { TohatsuInvoiceDraft } from './tohatsuInvoiceParser';

export interface WatchedInvoiceReview {
  id: string;
  fileName: string;
  watchedDocumentId?: string;
  draft: TohatsuInvoiceDraft;
  saved?: boolean;
}

export const watchedInvoiceReviewEvent = 'watched-invoice-review-ready';
export const watchedDocumentErrorEvent = 'watched-document-scan-error';
export const retryWatchedDocumentEvent = 'retry-watched-document';
export const watchedDocumentScanStateEvent = 'watched-document-scan-state';

const activeScans: Record<string, string> = {};

export function readWatchedDocumentProgress(): Record<string, string> {
  return { ...activeScans };
}

export function setWatchedDocumentProgress(id: string, message: string | null) {
  if (message) activeScans[id] = message;
  else delete activeScans[id];
  window.dispatchEvent(new CustomEvent(watchedDocumentScanStateEvent));
}

const reviewQueueKey = 'boat-mechanic-shop.watched-invoice-reviews';
const documentErrorsKey = 'boat-mechanic-shop.watched-document-errors';

export function readWatchedInvoiceReviews(): WatchedInvoiceReview[] {
  try {
    const stored = localStorage.getItem(reviewQueueKey);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error('Stored watched invoice reviews have an invalid format.');
    return parsed.filter((item): item is WatchedInvoiceReview =>
      Boolean(item)
      && typeof item === 'object'
      && typeof item.id === 'string'
      && typeof item.fileName === 'string'
      && (item.watchedDocumentId === undefined || typeof item.watchedDocumentId === 'string')
      && typeof item.draft === 'object'
      && item.draft !== null
      && Array.isArray(item.draft.line_items)
      && (item.saved === undefined || typeof item.saved === 'boolean')
    );
  } catch (error) {
    console.error('Unable to read watched invoice review queue:', error);
    return [];
  }
}

export function queueWatchedInvoiceReview(review: WatchedInvoiceReview) {
  const queue = readWatchedInvoiceReviews();
  if (review.watchedDocumentId && queue.some(item => item.watchedDocumentId === review.watchedDocumentId)) return;
  localStorage.setItem(reviewQueueKey, JSON.stringify([...queue, review]));
  window.dispatchEvent(new CustomEvent<WatchedInvoiceReview>(watchedInvoiceReviewEvent, { detail: review }));
}

export function removeWatchedInvoiceReview(watchedDocumentId: string) {
  const queue = readWatchedInvoiceReviews().filter(item =>
    item.watchedDocumentId !== watchedDocumentId && item.id !== watchedDocumentId
  );
  localStorage.setItem(reviewQueueKey, JSON.stringify(queue));
}

export function markWatchedInvoiceReviewSaved(watchedDocumentId: string) {
  const queue = readWatchedInvoiceReviews().map(item =>
    item.watchedDocumentId === watchedDocumentId ? { ...item, saved: true } : item
  );
  localStorage.setItem(reviewQueueKey, JSON.stringify(queue));
}

export function updateWatchedInvoiceReviewDraft(watchedDocumentId: string, draft: TohatsuInvoiceDraft) {
  const queue = readWatchedInvoiceReviews().map(item =>
    item.watchedDocumentId === watchedDocumentId || item.id === watchedDocumentId ? { ...item, draft } : item
  );
  localStorage.setItem(reviewQueueKey, JSON.stringify(queue));
}

export function readWatchedDocumentErrors(): Record<string, string> {
  try {
    const stored = localStorage.getItem(documentErrorsKey);
    if (!stored) return {};
    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Stored watched document errors have an invalid format.');
    }
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    );
  } catch (error) {
    console.error('Unable to read watched document errors:', error);
    return {};
  }
}

export function setWatchedDocumentError(id: string, message: string | null) {
  const errors = readWatchedDocumentErrors();
  if (message) errors[id] = message;
  else delete errors[id];
  localStorage.setItem(documentErrorsKey, JSON.stringify(errors));
  window.dispatchEvent(new CustomEvent<{ id: string; message: string | null }>(watchedDocumentErrorEvent, {
    detail: { id, message },
  }));
}

export function requestWatchedDocumentRetry(document: WatchedDocument) {
  window.dispatchEvent(new CustomEvent<WatchedDocument>(retryWatchedDocumentEvent, { detail: document }));
}
