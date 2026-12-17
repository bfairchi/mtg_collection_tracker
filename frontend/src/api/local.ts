import type {
  OwnedCard,
  OwnedCardCreate,
  OwnedCardUpdate,
  CollectionResponse,
  StorageLocation,
  Deck,
} from "../types/api";

const BASE = "/api/v1";

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? "Request failed");
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// --- Cards ---

export function searchOwned(q: string): Promise<OwnedCard[]> {
  return req(`/cards/search?q=${encodeURIComponent(q)}`);
}

export function getCollection(params: Record<string, string | number | boolean | undefined>): Promise<CollectionResponse> {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  return req(`/cards/collection${qs ? `?${qs}` : ""}`);
}

export function addCard(card: OwnedCardCreate): Promise<OwnedCard> {
  return req("/cards/", { method: "POST", body: JSON.stringify(card) });
}

export function updateCard(id: number, update: OwnedCardUpdate): Promise<OwnedCard> {
  return req(`/cards/${id}`, { method: "PATCH", body: JSON.stringify(update) });
}

export function deleteCard(id: number): Promise<void> {
  return req(`/cards/${id}`, { method: "DELETE" });
}

// --- Locations ---

export function getLocations(): Promise<StorageLocation[]> {
  return req("/locations/");
}

export function createLocation(name: string, location_type: string, description?: string): Promise<StorageLocation> {
  return req("/locations/", { method: "POST", body: JSON.stringify({ name, location_type, description }) });
}

export function getCardsInLocation(locationName: string): Promise<OwnedCard[]> {
  return req(`/locations/${encodeURIComponent(locationName)}/cards`);
}

// --- Decks ---

export function getDecks(): Promise<Deck[]> {
  return req("/decks/");
}

export function createDeck(name: string, format?: string, description?: string): Promise<Deck> {
  return req("/decks/", { method: "POST", body: JSON.stringify({ name, format, description }) });
}

export function getCardsInDeck(deckName: string): Promise<OwnedCard[]> {
  return req(`/decks/${encodeURIComponent(deckName)}/cards`);
}

export function deleteDeck(id: number): Promise<void> {
  return req(`/decks/${id}`, { method: "DELETE" });
}

// --- Import ---

export interface ImportLine {
  line_no: number;
  raw: string;
  qty: number;
  foil: boolean;
  status: "ok" | "fallback" | "not_found";
  message: string;
  match: { name: string; set: string; set_name: string; collector_number: string; image: string | null } | null;
}

export interface ImportResult {
  deck_name: string;
  deck_exists: boolean;
  existing_entries: number;
  existing_cards: number;
  total_cards: number;
  ok: number;
  fallback: number;
  not_found: number;
  skipped_sideboard: number;
  unreadable: { line_no: number; line: string; message: string }[];
  lines: ImportLine[];
  imported: boolean;
  entries_created?: number;
}

export function importDeck(text: string, deckName: string, dryRun: boolean): Promise<ImportResult> {
  return req("/import/deck", {
    method: "POST",
    body: JSON.stringify({ text, deck_name: deckName, dry_run: dryRun }),
  });
}

// --- Value ---

export interface CollectionValue {
  total_usd: number;
  card_count: number;
  unpriced_count: number;
}

export function getCollectionValue(): Promise<CollectionValue> {
  return req("/cards/value");
}

export interface MoveResult {
  source: OwnedCard | null;
  destination: OwnedCard;
  destination_created: boolean;
}

export function moveCard(
  id: number,
  target: { location_type: string; location_name: string },
  quantity: number
): Promise<MoveResult> {
  return req(`/cards/${id}/move`, { method: "POST", body: JSON.stringify({ ...target, quantity }) });
}
