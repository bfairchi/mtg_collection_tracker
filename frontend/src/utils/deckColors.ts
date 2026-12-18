import type { Deck } from "../types/api";

/** Preset deck colors (same order the backend uses for decks that had none). */
export const DECK_COLORS = [
  "#e94560", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7",
  "#14b8a6", "#ec4899", "#f97316", "#84cc16", "#6366f1",
];

/** First preset no deck uses yet; once all are taken, a random unused color. */
export function nextDeckColor(decks: Pick<Deck, "color">[]): string {
  const used = new Set(decks.map((d) => d.color?.toLowerCase()));
  const preset = DECK_COLORS.find((c) => !used.has(c));
  if (preset) return preset;
  let c: string;
  do {
    c = `#${Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, "0")}`;
  } while (used.has(c));
  return c;
}

/** True when another deck already has this color (each deck's color is unique). */
export function colorTaken(color: string, usedColors: string[]): boolean {
  return usedColors.some((c) => c.toLowerCase() === color.toLowerCase());
}
