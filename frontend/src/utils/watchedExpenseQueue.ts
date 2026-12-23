import type { WatchedDocument } from '../../electron/types';
import type { ScannedExpenseDraft } from './supplierDocumentParser';

export interface WatchedExpenseReview {
  id: string;
  fileName: string;
  watchedDocumentId?: string;
  draft: ScannedExpenseDraft;
  saved?: boolean;
}

export const watchedExpenseReviewEvent = 'watched-expense-review-ready';

const reviewQueueKey = 'boat-mechanic-shop.watched-expense-reviews';

export function readWatchedExpenseReviews(): WatchedExpenseReview[] {
  try {
    const stored = localStorage.getItem(reviewQueueKey);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error('Stored watched expense reviews have an invalid format.');
    return parsed.filter((item): item is WatchedExpenseReview =>
      Boolean(item)
      && typeof item === 'object'
      && typeof item.id === 'string'
      && typeof item.fileName === 'string'
      && (item.watchedDocumentId === undefined || typeof item.watchedDocumentId === 'string')
      && typeof item.draft === 'object'
      && item.draft !== null
      && Array.isArray(item.draft.items)
      && (item.saved === undefined || typeof item.saved === 'boolean')
    );
  } catch (error) {
    console.error('Unable to read watched expense review queue:', error);
    return [];
  }
}

export function queueWatchedExpenseReview(review: WatchedExpenseReview) {
  const queue = readWatchedExpenseReviews();
  if (review.watchedDocumentId && queue.some(item => item.watchedDocumentId === review.watchedDocumentId)) return;
  localStorage.setItem(reviewQueueKey, JSON.stringify([...queue, review]));
  window.dispatchEvent(new CustomEvent<WatchedExpenseReview>(watchedExpenseReviewEvent, { detail: review }));
}

export function removeWatchedExpenseReview(watchedDocumentId: string) {
  localStorage.setItem(
    reviewQueueKey,
    JSON.stringify(readWatchedExpenseReviews().filter(item =>
      item.watchedDocumentId !== watchedDocumentId && item.id !== watchedDocumentId
    )),
  );
}

export function markWatchedExpenseReviewSaved(watchedDocumentId: string) {
  const queue = readWatchedExpenseReviews().map(item =>
    item.watchedDocumentId === watchedDocumentId ? { ...item, saved: true } : item
  );
  localStorage.setItem(reviewQueueKey, JSON.stringify(queue));
}

export function updateWatchedExpenseReviewDraft(watchedDocumentId: string, draft: ScannedExpenseDraft) {
  const queue = readWatchedExpenseReviews().map(item =>
    item.watchedDocumentId === watchedDocumentId || item.id === watchedDocumentId ? { ...item, draft } : item
  );
  localStorage.setItem(reviewQueueKey, JSON.stringify(queue));
}

export function requestWatchedExpenseDocumentRetry(document: WatchedDocument) {
  window.dispatchEvent(new CustomEvent<WatchedDocument>('retry-watched-document', { detail: document }));
}
