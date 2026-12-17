/** Flattened Scryfall card as returned by our backend /api/v1/scryfall/* endpoints */
export interface ScryfallCard {
  scryfall_id: string;
  oracle_id: string | null;
  illustration_id: string | null;
  lang: string;
  layout: string | null;
  name: string;
  flavor_name: string | null;
  mana_cost: string | null;
  cmc: number | null;
  colors: string | null;           // JSON array string e.g. '["R","G"]'
  color_identity: string | null;
  color_indicator: string | null;
  type_line: string | null;
  oracle_text: string | null;
  power: string | null;
  toughness: string | null;
  loyalty: string | null;
  defense: string | null;
  produced_mana: string | null;
  keywords: string | null;         // JSON array string
  legalities: string | null;       // JSON object string
  set_code: string | null;
  set_id: string | null;
  set_name: string | null;
  set_type: string | null;
  collector_number: string | null;
  released_at: string | null;
  rarity: string | null;
  artist: string | null;
  artist_ids: string | null;
  border_color: string | null;
  frame: string | null;
  frame_effects: string | null;
  security_stamp: string | null;
  watermark: string | null;
  full_art: boolean;
  textless: boolean;
  oversized: boolean;
  image_status: string | null;
  image_uri_small: string | null;
  image_uri_normal: string | null;
  image_uri_large: string | null;
  image_uri_png: string | null;
  image_uri_art_crop: string | null;
  image_uri_border_crop: string | null;
  flavor_text: string | null;
  price_usd: string | null;
  price_usd_foil: string | null;
  price_usd_etched: string | null;
  price_eur: string | null;
  price_eur_foil: string | null;
  price_tix: string | null;
  tcgplayer_id: number | null;
  tcgplayer_etched_id: number | null;
  mtgo_id: number | null;
  mtgo_foil_id: number | null;
  arena_id: number | null;
  cardmarket_id: number | null;
  multiverse_ids: string | null;
  reserved: boolean;
  reprint: boolean;
  promo: boolean;
  digital: boolean;
  booster: boolean;
  story_spotlight: boolean;
  variation: boolean;
  variation_of: string | null;
  game_changer: boolean;
  promo_types: string | null;
  finishes: string | null;
  games: string | null;
  edhrec_rank: number | null;
  penny_rank: number | null;
  card_faces: string | null;       // JSON array string
  scryfall_uri: string | null;
  prints_search_uri: string | null;
  rulings_uri: string | null;
}

export type MtgColor = "W" | "U" | "B" | "R" | "G";

export const COLOR_SYMBOLS: Record<MtgColor, { label: string; bg: string; text: string }> = {
  W: { label: "White", bg: "bg-yellow-100", text: "text-yellow-900" },
  U: { label: "Blue",  bg: "bg-blue-500",   text: "text-white" },
  B: { label: "Black", bg: "bg-gray-800",   text: "text-white" },
  R: { label: "Red",   bg: "bg-red-600",    text: "text-white" },
  G: { label: "Green", bg: "bg-green-600",  text: "text-white" },
};
