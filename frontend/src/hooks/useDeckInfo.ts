import { useEffect, useState } from "react";
import { getDeckMemberships, getDecks, type DeckMemberships } from "../api/local";
import type { Deck } from "../types/api";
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
