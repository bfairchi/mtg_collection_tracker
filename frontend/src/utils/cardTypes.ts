import type { OwnedCard } from "../types/api";

/**
 * Deck sections in display order. A card goes in the first section whose type
 * its front face has, so an Artifact Creature is a Creature and an Artifact
 * Land is a Land.
 */
export const SECTION_ORDER = [
  "Creature",
  "Planeswalker",
  "Battle",
  "Instant",
  "Sorcery",
  "Artifact",
  "Enchantment",
  "Land",
] as const;

const SECTION_TITLES: Record<string, string> = {
  Commander: "Commander",
  Creature: "Creatures",
  Planeswalker: "Planeswalkers",
  Battle: "Battles",
  Instant: "Instants",
  Sorcery: "Sorceries",
  Artifact: "Artifacts",
  Enchantment: "Enchantments",
  Land: "Lands",
  Other: "Other",
};

/** Priority for picking a card's section, separate from display order. */
const TYPE_PRIORITY = ["Creature", "Planeswalker", "Battle", "Land", "Instant", "Sorcery", "Artifact", "Enchantment"];

/** Type line of the card, or of its front face for reversible cards that have none of their own. */
function typeLine(card: Pick<OwnedCard, "type_line" | "card_faces">): string {
  if (card.type_line) return card.type_line;
  try {
    const faces: { type_line?: string }[] = card.card_faces ? JSON.parse(card.card_faces) : [];
    return faces[0]?.type_line ?? "";
  } catch {
    return "";
  }
}

export function primaryType(card: Pick<OwnedCard, "type_line" | "card_faces">): string {
  // Double-faced and split cards: "Creature — Human // Land" uses the front face
  const front = typeLine(card).split("//")[0];
  const types = front.split("—")[0];
  return TYPE_PRIORITY.find((t) => new RegExp(`\\b${t}\\b`).test(types)) ?? "Other";
}

export interface CardSection {
  key: string;
  title: string;
  cards: OwnedCard[];
  /** Copies in the section, counting quantity. */
  count: number;
}

/** Group a deck's cards into sections; the commander printing gets its own section first. */
export function sectionCards(cards: OwnedCard[], commanderScryfallId?: string | null): CardSection[] {
  const groups = new Map<string, OwnedCard[]>();
  for (const card of cards) {
    const key = commanderScryfallId && card.scryfall_id === commanderScryfallId ? "Commander" : primaryType(card);
    groups.set(key, [...(groups.get(key) ?? []), card]);
  }
  return ["Commander", ...SECTION_ORDER, "Other"]
    .filter((key) => groups.has(key))
    .map((key) => {
      const sectionCards = groups.get(key)!;
      return {
        key,
        title: SECTION_TITLES[key],
        cards: sectionCards,
        count: sectionCards.reduce((n, c) => n + (c.quantity ?? 1), 0),
      };
    });
}
