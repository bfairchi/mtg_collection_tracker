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
  /** Copies stored in the deck, by quantity (shared copies count only where they're stored). */
  card_count: number;
  /** All cards associated with the deck: stored in it plus listed cards stored elsewhere. */
  total_count: number;
  /** Commander decks: the chosen commander printing, its name and art crop URL. */
  commander_scryfall_id: string | null;
  commander_name: string | null;
  commander_image: string | null;

  created_at: string | null;
  updated_at: string | null;
}
