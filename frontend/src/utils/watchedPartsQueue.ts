import type { WatchedDocument } from '../../electron/types';
import type { PartsReceiptDraft } from './partsReceiptParser';

export interface WatchedPartsReview {
  id: string;
  fileName: string;
  watchedDocumentId?: string;
  draft: PartsReceiptDraft;
  saved?: boolean;
}

export const watchedPartsReviewEvent = 'watched-parts-review-ready';
export const watchedPartsDocumentErrorEvent = 'watched-parts-document-scan-error';
export const retryWatchedPartsDocumentEvent = 'retry-watched-parts-document';

const reviewQueueKey = 'boat-mechanic-shop.watched-parts-reviews';
const documentErrorsKey = 'boat-mechanic-shop.watched-parts-document-errors';

export function readWatchedPartsReviews(): WatchedPartsReview[] {
  try {
    const stored = localStorage.getItem(reviewQueueKey);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter((item): item is WatchedPartsReview =>
      Boolean(item)
      && typeof item === 'object'
      && typeof item.id === 'string'
      && typeof item.fileName === 'string'
      && (item.watchedDocumentId === undefined || typeof item.watchedDocumentId === 'string')
      && typeof item.draft === 'object'
      && item.draft !== null
      && Array.isArray(item.draft.line_items)
    ) : [];
  } catch (error) {
    console.error('Unable to read watched parts review queue:', error);
    return [];
  }
}

export function queueWatchedPartsReview(review: WatchedPartsReview) {
  const queue = readWatchedPartsReviews();
  if (review.watchedDocumentId && queue.some(item => item.watchedDocumentId === review.watchedDocumentId)) return;
  localStorage.setItem(reviewQueueKey, JSON.stringify([...queue, review]));
  window.dispatchEvent(new CustomEvent<WatchedPartsReview>(watchedPartsReviewEvent, { detail: review }));
}

export function removeWatchedPartsReview(watchedDocumentId: string) {
  localStorage.setItem(
    reviewQueueKey,
    JSON.stringify(readWatchedPartsReviews().filter(item =>
      item.watchedDocumentId !== watchedDocumentId && item.id !== watchedDocumentId
    )),
  );
}

export function markWatchedPartsReviewSaved(watchedDocumentId: string) {
  const queue = readWatchedPartsReviews().map(item =>
    item.watchedDocumentId === watchedDocumentId ? { ...item, saved: true } : item
  );
  localStorage.setItem(reviewQueueKey, JSON.stringify(queue));
}

export function updateWatchedPartsReviewDraft(watchedDocumentId: string, draft: PartsReceiptDraft) {
  const queue = readWatchedPartsReviews().map(item =>
    item.watchedDocumentId === watchedDocumentId || item.id === watchedDocumentId ? { ...item, draft } : item
  );
  localStorage.setItem(reviewQueueKey, JSON.stringify(queue));
}

export function setWatchedPartsDocumentError(id: string, message: string | null) {
  const stored = localStorage.getItem(documentErrorsKey);
  let errors: Record<string, string> = {};
  try {
    const parsed = stored ? JSON.parse(stored) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      errors = Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
    }
  } catch {
    errors = {};
  }
  if (message) errors[id] = message;
  else delete errors[id];
  localStorage.setItem(documentErrorsKey, JSON.stringify(errors));
  window.dispatchEvent(new CustomEvent<{ id: string; message: string | null }>(watchedPartsDocumentErrorEvent, {
    detail: { id, message },
  }));
}

export function readWatchedPartsDocumentErrors(): Record<string, string> {
  try {
    const parsed = JSON.parse(localStorage.getItem(documentErrorsKey) || '{}') as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : {};
  } catch {
    return {};
  }
}

export function requestWatchedPartsDocumentRetry(document: WatchedDocument) {
  window.dispatchEvent(new CustomEvent<WatchedDocument>(retryWatchedPartsDocumentEvent, { detail: document }));
}
