import { useEffect, useState } from "react";
import { getDeckMemberships, getDecks, type DeckMemberships } from "../api/local";
import type { Deck, OwnedCard } from "../types/api";
import { COLLECTION_CHANGED, DECKS_CHANGED } from "../events";

export interface DeckInfo {
  decks: Deck[];
  byId: Map<number, Deck>;
  byName: Map<string, Deck>;
  memberships: DeckMemberships;
}

const EMPTY: DeckInfo = { decks: [], byId: new Map(), byName: new Map(), memberships: {} };

// One shared copy for every card on screen, reloaded when decks or cards change
let current: DeckInfo = EMPTY;
let inflight: Promise<void> | null = null;
let stale = true;
const listeners = new Set<(info: DeckInfo) => void>();

function reload() {
  if (inflight) {
    stale = true; // reload again once this one lands
    return;
  }
  stale = false;
  inflight = Promise.all([getDecks(), getDeckMemberships()])
    .then(([decks, memberships]) => {
      current = {
        decks,
        byId: new Map(decks.map((d) => [d.id, d])),
        byName: new Map(decks.map((d) => [d.name, d])),
        memberships,
      };
      listeners.forEach((l) => l(current));
    })
    .catch(() => {})
    .finally(() => {
      inflight = null;
      if (stale) reload();
    });
}

window.addEventListener(DECKS_CHANGED, reload);
window.addEventListener(COLLECTION_CHANGED, reload);

/** Decks with their colors, and which deck lists each card (by oracle_id) is on. */
export function useDeckInfo(): DeckInfo {
  const [info, setInfo] = useState(current);
  useEffect(() => {
    listeners.add(setInfo);
    if (stale && !inflight) reload();
    else setInfo(current);
    return () => {
      listeners.delete(setInfo);
    };
  }, []);
  return info;
}

const DECK_PREFIX = "Deck: ";

export interface CardDecks {
  /** The deck this copy is stored in, if any. */
  currentDeck: Deck | undefined;
  /** Other decks whose list has this printing, by name. */
  listedDecks: Deck[];
  /** currentDeck first, then listedDecks. */
  allDecks: Deck[];
  /** Copies of this printing owned anywhere. */
  ownedCopies: number;
  /** >0: more decks use this printing than copies owned. */
  shortBy: number;
}

/** Where a card's copy is stored and every deck list its printing is on. */
export function cardDecks(info: DeckInfo, card: OwnedCard): CardDecks {
  const currentDeck = card.location_name.startsWith(DECK_PREFIX)
    ? info.byName.get(card.location_name.slice(DECK_PREFIX.length))
    : undefined;
  // Deck lists are per printing, so another art of this card can belong to other decks
  const membership = info.memberships[card.scryfall_id];
  const listedDecks = (membership?.deck_ids ?? [])
    .map((id) => info.byId.get(id))
    .filter((d): d is Deck => !!d && d.id !== currentDeck?.id)
    .sort((a, b) => a.name.localeCompare(b.name));
  const allDecks = currentDeck ? [currentDeck, ...listedDecks] : listedDecks;
  const ownedCopies = membership?.owned ?? card.quantity;
  return { currentDeck, listedDecks, allDecks, ownedCopies, shortBy: allDecks.length - ownedCopies };
}
