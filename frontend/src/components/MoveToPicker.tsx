import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { createDeck, getDecks, getLocations } from "../api/local";
import type { Deck, StorageLocation } from "../types/api";
import QuantityInput, { parseQuantity } from "./QuantityInput";
import DeckColorPicker from "./DeckColorPicker";
import { notifyDecksChanged } from "../events";
import { nextDeckColor } from "../utils/deckColors";

const DECK_PREFIX = "Deck: ";

export interface MoveTarget {
  location_type: "storage" | "deck";
  location_name: string;
}

interface Option extends MoveTarget {
  label: string;
  hint?: string;
  color?: string;
}

interface Props {
  currentLocationName: string;
  /** Copies in this entry; above 1 a "how many" field is shown. */
  maxQuantity?: number;
  disabled?: boolean;
  onSelect: (target: MoveTarget, quantity: number) => Promise<void> | void;
}

/**
 * Searchable dropdown limited to existing storage locations and decks,
 * with a "New deck" action that creates the deck and moves the card into it.
 */
export default function MoveToPicker({ currentLocationName, maxQuantity = 1, disabled, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newDeckMode, setNewDeckMode] = useState(false);
  const [newDeckName, setNewDeckName] = useState("");
  const [newDeckColor, setNewDeckColor] = useState<string | null>(null);
  const [moveQty, setMoveQty] = useState(String(maxQuantity));
  const askQty = maxQuantity > 1;

  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const newDeckRef = useRef<HTMLInputElement>(null);
  const qtyWrapRef = useRef<HTMLDivElement>(null);

  // Load options each time the dropdown opens so new locations/decks show up
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    Promise.all([getLocations(), getDecks()])
      .then(([locs, dks]) => {
        setLocations(locs);
        setDecks(dks);
      })
      .catch(() => toast.error("Could not load locations and decks"))
      .finally(() => setLoading(false));
    setMoveQty(String(maxQuantity));
    // Start in the quantity field when there's a choice to make, else in search
    setTimeout(() => {
      const qtyInput = qtyWrapRef.current?.querySelector("input");
      (askQty && qtyInput ? qtyInput : searchRef.current)?.focus();
    }, 0);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (newDeckMode) newDeckRef.current?.focus();
  }, [newDeckMode]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setNewDeckMode(false);
    setNewDeckName("");
    setNewDeckColor(null);
  };

  const { storageOptions, deckOptions } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (o: Option) =>
      o.location_name !== currentLocationName && (!q || o.label.toLowerCase().includes(q));
    return {
      storageOptions: locations
        .map<Option>((l) => ({
          location_type: "storage",
          location_name: l.name,
          label: l.name,
          hint: l.location_type,
        }))
        .filter(match),
      deckOptions: decks
        .map<Option>((d) => ({
          location_type: "deck",
          location_name: `${DECK_PREFIX}${d.name}`,
          label: d.name,
          hint: d.format ?? undefined,
          color: d.color,
        }))
        .filter(match),
    };
  }, [locations, decks, query, currentLocationName]);

  /** Validated number of copies to move, or null after showing an error. */
  const countToMove = (): number | null => {
    if (!askQty) return maxQuantity;
    const n = parseQuantity(moveQty);
    if (n === null) {
      toast.error("Enter a quantity");
      return null;
    }
    if (n > maxQuantity) {
      toast.error(`Only ${maxQuantity} copies to move`);
      return null;
    }
    return n;
  };

  const choose = async (target: MoveTarget) => {
    const count = countToMove();
    if (count === null) return;
    setBusy(true);
    try {
      await onSelect(target, count);
      close();
    } finally {
      setBusy(false);
    }
  };

  const startNewDeck = () => {
    setNewDeckName(query.trim());
    setNewDeckMode(true);
  };

  const createAndMove = async () => {
    const name = newDeckName.trim();
    if (!name) return;
    const count = countToMove();
    if (count === null) return;
    setBusy(true);
    try {
      const deck = await createDeck(name, newDeckColor ?? nextDeckColor(decks));
      notifyDecksChanged();
      await onSelect({ location_type: "deck", location_name: `${DECK_PREFIX}${deck.name}` }, count);
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create deck");
    } finally {
      setBusy(false);
    }
  };

  const onSearchKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") close();
    if (e.key === "Enter") {
      e.preventDefault();
      const first = storageOptions[0] ?? deckOptions[0];
      if (first) choose(first);
    }
  };

  const noMatches = !loading && storageOptions.length === 0 && deckOptions.length === 0;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        disabled={disabled || busy}
        className="btn-secondary text-xs py-1 px-3 disabled:opacity-40"
      >
        Move to… ▾
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-72 rounded-lg border border-white/15 bg-mtg-surface shadow-xl">
          {askQty && (
            <div ref={qtyWrapRef} className="flex items-center gap-2 px-3 py-2 border-b border-white/10">
              <span className="text-xs text-mtg-muted">Move</span>
              <QuantityInput
                value={moveQty}
                onChange={setMoveQty}
                className="input w-16 text-sm py-1"
                disabled={busy}
                onEnter={() => (newDeckMode ? newDeckRef.current : searchRef.current)?.focus()}
              />
              <span className="text-xs text-mtg-muted">of {maxQuantity}</span>
              <button
                type="button"
                onClick={() => setMoveQty(String(maxQuantity))}
                className="ml-auto text-xs text-mtg-accent hover:underline"
                disabled={busy}
              >
                All
              </button>
            </div>
          )}
          {newDeckMode ? (
            <div className="p-3 space-y-2">
              <div className="text-xs text-mtg-muted">New deck name</div>
              <input
                ref={newDeckRef}
                className="input text-sm py-1"
                value={newDeckName}
                onChange={(e) => setNewDeckName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); createAndMove(); }
                  if (e.key === "Escape") setNewDeckMode(false);
                }}
                placeholder="e.g. Mono Red"
                disabled={busy}
              />
              <div className="text-xs text-mtg-muted">Deck color</div>
              <DeckColorPicker
                value={newDeckColor ?? nextDeckColor(decks)}
                onChange={setNewDeckColor}
                usedColors={decks.map((d) => d.color)}
                disabled={busy}
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setNewDeckMode(false)} className="btn-ghost text-xs py-1 px-3" disabled={busy}>
                  Back
                </button>
                <button
                  type="button"
                  onClick={createAndMove}
                  disabled={busy || !newDeckName.trim()}
                  className="btn-primary text-xs py-1 px-3 disabled:opacity-40"
                >
                  Create &amp; move
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="p-2 border-b border-white/10">
                <input
                  ref={searchRef}
                  className="input text-sm py-1"
                  placeholder="Search locations and decks..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onSearchKey}
                  disabled={busy}
                />
              </div>

              <div className="max-h-64 overflow-y-auto py-1">
                {loading && <div className="px-3 py-2 text-xs text-mtg-muted">Loading...</div>}
                {noMatches && <div className="px-3 py-2 text-xs text-mtg-muted">No matches</div>}
                <Group title="Storage" options={storageOptions} onPick={choose} disabled={busy} />
                <Group title="Decks" options={deckOptions} onPick={choose} disabled={busy} />
              </div>

              <button
                type="button"
                onClick={startNewDeck}
                disabled={busy}
                className="w-full text-left px-3 py-2 text-sm text-mtg-accent border-t border-white/10 hover:bg-white/5"
              >
                + New deck{query.trim() ? ` "${query.trim()}"` : ""}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Group({
  title,
  options,
  onPick,
  disabled,
}: {
  title: string;
  options: Option[];
  onPick: (o: Option) => void;
  disabled: boolean;
}) {
  if (options.length === 0) return null;
  return (
    <div>
      <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-mtg-muted">{title}</div>
      {options.map((o) => (
        <button
          key={o.location_name}
          type="button"
          onClick={() => onPick(o)}
          disabled={disabled}
          className="w-full text-left px-3 py-1.5 text-sm text-mtg-text hover:bg-white/5 flex justify-between gap-2"
        >
          <span className="truncate flex items-center gap-2">
            {o.color && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: o.color }} />}
            {o.label}
          </span>
          {o.hint && <span className="text-xs text-mtg-muted shrink-0">{o.hint}</span>}
        </button>
      ))}
    </div>
  );
}
