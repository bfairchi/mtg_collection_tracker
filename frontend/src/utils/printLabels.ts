import type { ScryfallCard } from "../types/scryfall";

/** Short labels that tell apart printings sharing the same artwork. */
export function printLabels(card: ScryfallCard): string[] {
  const parse = (v: string | null): string[] => {
    try {
      return v ? JSON.parse(v) : [];
    } catch {
      return [];
    }
  };
  const effects = parse(card.frame_effects);
  const promoTypes = parse(card.promo_types);
  const labels: string[] = [];
  if (effects.includes("extendedart")) labels.push("Extended art");
  if (card.border_color === "borderless") labels.push("Borderless");
  if (effects.includes("showcase")) labels.push("Showcase");
  if (card.full_art) labels.push("Full art");
  if (effects.includes("etched")) labels.push("Etched");
  if (promoTypes.includes("prerelease")) labels.push("Prerelease");
  else if (promoTypes.includes("promopack")) labels.push("Promo pack");
  else if (card.promo) labels.push("Promo");
  return labels;
}
