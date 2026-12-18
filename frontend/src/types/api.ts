import type { ScryfallCard } from "./scryfall";

/** An owned card row from our local database */
export interface OwnedCard extends ScryfallCard {
  id: number;
  foil: boolean;
  condition: "NM" | "LP" | "MP" | "HP" | "DMG";
  quantity: number;
  location_type: "storage" | "deck";
  location_name: string;
  notes: string | null;
  added_at: string | null;
  updated_at: string | null;
}

export interface OwnedCardCreate extends ScryfallCard {
  foil: boolean;
  condition: string;
  quantity: number;
  location_type: string;
  location_name: string;
  notes?: string;
}

export interface OwnedCardUpdate {
  foil?: boolean;
  condition?: string;
  quantity?: number;
  location_type?: string;
  location_name?: string;
  notes?: string;
}

export interface CollectionResponse {
  total: number;
  skip: number;
  limit: number;
  data: OwnedCard[];
}

export interface StorageLocation {
  id: number;
  name: string;
  location_type: string;
  description: string | null;
  created_at: string | null;
}

export interface Deck {
  id: number;
  name: string;
  format: string | null;
  description: string | null;
  /** Hex color, e.g. "#e94560". Borders of cards stored in the deck use it. */
  color: string;
  created_at: string | null;
  updated_at: string | null;
}
