import type { Deck } from "../types/api";

/** Preset deck colors (same order the backend uses for decks that had none). */
export const DECK_COLORS = [
  "#e94560", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7",
  "#14b8a6", "#ec4899", "#f97316", "#84cc16", "#6366f1",
];

/** First preset no deck uses yet, so a new deck stands out from the others. */
export function nextDeckColor(decks: Pick<Deck, "color">[]): string {
  const used = new Set(decks.map((d) => d.color?.toLowerCase()));
  return DECK_COLORS.find((c) => !used.has(c)) ?? DECK_COLORS[decks.length % DECK_COLORS.length];
}
