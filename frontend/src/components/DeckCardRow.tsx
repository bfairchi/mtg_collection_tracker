import type { Deck, OwnedCard } from "../types/api";
import { cardDecks, useDeckInfo } from "../hooks/useDeckInfo";

interface Props {
  card: OwnedCard;
  /** The deck being viewed: location is shown only when the copy is stored somewhere else. */
  deck: Deck;
  onOpen: () => void;
}

/**
 * One-line card row for a deck's expanded view:
 * quantity, name, mana cost, deck color dots, Shared tag, and location when elsewhere.
 * The left stripe shows the deck colors the card belongs to.
 */
export default function DeckCardRow({ card, deck, onOpen }: Props) {
  const info = useDeckInfo();
  const { allDecks, ownedCopies, shortBy } = cardDecks(info, card);
  const elsewhere = card.location_name !== `Deck: ${deck.name}`;
  const colors = allDecks.map((d) => d.color);
  const stripe =
    colors.length > 1
      ? `linear-gradient(180deg, ${colors.map((c, i) => `${c} ${(i * 100) / colors.length}% ${((i + 1) * 100) / colors.length}%`).join(", ")})`
      : colors[0] ?? "rgba(201, 168, 76, 0.6)"; // gold: not in any deck

  return (
    <button
      type="button"
      onClick={onOpen}
      title={`${card.name}${allDecks.length ? ` · in ${allDecks.map((d) => d.name).join(", ")}` : ""}`}
      className={`w-full text-left flex items-center gap-2 pl-2.5 pr-2 py-1 rounded relative overflow-hidden text-[13px] leading-5 hover:bg-white/10 transition-colors ${
        elsewhere ? "bg-yellow-400/5" : "bg-white/[0.03]"
      }`}
    >
      <span aria-hidden className="absolute left-0 inset-y-0 w-[3px]" style={{ background: stripe }} />
      <span className="w-6 shrink-0 text-right tabular-nums text-mtg-muted">{card.quantity}</span>
      <span className="truncate text-mtg-text min-w-0">{card.name}</span>
      {card.foil && <span className="text-[10px] text-mtg-gold shrink-0">Foil</span>}
      {allDecks.length > 1 && (
        <span className="flex items-center gap-0.5 shrink-0" aria-label={`In decks: ${allDecks.map((d) => d.name).join(", ")}`}>
          {allDecks.map((d) => (
            <span key={d.id} className="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }} />
          ))}
        </span>
      )}
      {shortBy > 0 && (
        <span
          className="text-[10px] bg-yellow-500/20 text-yellow-300 px-1 rounded shrink-0"
          title={`Used in ${allDecks.length} decks but you own ${ownedCopies}`}
        >
          Shared {allDecks.length}/{ownedCopies}
        </span>
      )}
      {elsewhere && (
        <span className="text-[11px] text-yellow-300/90 truncate shrink min-w-0" title={`Stored in ${card.location_name}`}>
          → {card.location_name.replace(/^Deck: /, "")}
        </span>
      )}
      <span className="ml-auto shrink-0 font-mono text-[11px] text-mtg-muted">{card.mana_cost}</span>
    </button>
  );
}
