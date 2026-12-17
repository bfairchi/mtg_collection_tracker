/** Fired whenever owned cards are added, removed or changed (e.g. to refresh the value tracker). */
export const COLLECTION_CHANGED = "collection-changed";
/** Fired after a bulk import, so list pages reload from scratch. */
export const COLLECTION_IMPORTED = "collection-imported";

export function notifyCollectionChanged() {
  window.dispatchEvent(new Event(COLLECTION_CHANGED));
}

export function notifyCollectionImported() {
  window.dispatchEvent(new Event(COLLECTION_IMPORTED));
  notifyCollectionChanged();
}
