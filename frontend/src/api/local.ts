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

export function createDeck(name: string, color: string, format?: string, description?: string): Promise<Deck> {
  return req("/decks/", { method: "POST", body: JSON.stringify({ name, color, format, description }) });
}

export function updateDeck(
  id: number,
  update: {
    name?: string;
    color?: string;
    format?: string | null;
    description?: string | null;
    /** null clears the commander */
    commander_scryfall_id?: string | null;
  }
): Promise<Deck> {
  return req(`/decks/${id}`, { method: "PATCH", body: JSON.stringify(update) });
}

/** A card deck_id uses that is stored in holder_deck_id. */
export interface DeckLink {
  deck_id: number;
  holder_deck_id: number;
  scryfall_id: string;
  name: string | null;
}

export function getDeckLinks(): Promise<DeckLink[]> {
  return req("/decks/links");
}

/** For every printing on at least one deck list, keyed by scryfall_id. */
export type DeckMemberships = Record<string, { deck_ids: number[]; owned: number }>;

export function getDeckMemberships(): Promise<DeckMemberships> {
  return req("/decks/memberships");
}

/** Put a printing on a deck's list without moving any copy. */
export function addToDeckList(deckId: number, scryfallId: string, oracleId?: string | null, name?: string): Promise<void> {
  return req(`/decks/${deckId}/cards`, {
    method: "POST",
    body: JSON.stringify({ scryfall_id: scryfallId, oracle_id: oracleId, name }),
  });
}

/** Take a card out of a deck: a copy stored there goes to Unsorted storage, never deleted. */
export function removeCardFromDeck(deckId: number, cardId: number): Promise<{ moved_to: string | null }> {
  return req(`/decks/${deckId}/remove-card/${cardId}`, { method: "POST" });
}

export function removeFromDeckList(deckId: number, scryfallId: string): Promise<void> {
  return req(`/decks/${deckId}/cards/${encodeURIComponent(scryfallId)}`, { method: "DELETE" });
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

/** A card in the imported list that you already own outside the target deck. */
export interface AlreadyOwned {
  oracle_id: string;
  name: string;
  image: string | null;
  qty_in_list: number;
  /** Printings (arts) you own outside the deck; the one the list asks for comes first. */
  owned_printings: OwnedPrinting[];
}

export interface OwnedPrinting {
  scryfall_id: string;
  set: string;
  set_name: string | null;
  collector_number: string | null;
  image: string | null;
  /** Same printing as the imported list line. */
  same_as_list: boolean;
  locations: { location_name: string; quantity: number }[];
}

/** "new", or the scryfall_id of the owned printing to share. */
export type CopyChoice = "new" | { shared: string };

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
  already_owned: AlreadyOwned[];
  imported: boolean;
  entries_created?: number;
  copies_added?: number;
  shared_cards?: number;
}

export function importDeck(
  text: string,
  deckName: string,
  dryRun: boolean,
  color?: string,
  copyChoices: Record<string, CopyChoice> = {}
): Promise<ImportResult> {
  const entries = Object.entries(copyChoices);
  return req("/import/deck", {
    method: "POST",
    body: JSON.stringify({
      text,
      deck_name: deckName,
      dry_run: dryRun,
      color,
      new_copy_oracle_ids: entries.filter(([, c]) => c === "new").map(([id]) => id),
      shared_copies: Object.fromEntries(
        entries.flatMap(([id, c]) => (c === "new" ? [] : [[id, c.shared]]))
      ),
    }),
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
