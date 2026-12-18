import { Fragment, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { getDecks, getDeckLinks, createDeck, deleteDeck, getCardsInDeck, updateDeck, type DeckLink } from "../api/local";
import type { Deck, OwnedCard } from "../types/api";
import OwnedCardBadge from "../components/OwnedCardBadge";
import DeckCardRow from "../components/DeckCardRow";
import DeckColorPicker from "../components/DeckColorPicker";
import { COLLECTION_CHANGED, COLLECTION_IMPORTED, DECKS_CHANGED, notifyDecksChanged } from "../events";
import { colorTaken, nextDeckColor } from "../utils/deckColors";
import { sectionCards } from "../utils/cardTypes";

const FORMATS = ["Commander", "Standard", "Pioneer", "Modern", "Legacy", "Vintage", "Pauper", "Brawl", "Oathbreaker", "Casual"];

const isCommanderDeck = (deck: Deck) => deck.format?.trim().toLowerCase() === "commander";


export default function DecksPage() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [loading, setLoading] = useState(true);

  // New deck form
  const [name, setName] = useState("");
  const [format, setFormat] = useState("");
  const [color, setColor] = useState<string | null>(null); // null: suggest the next unused color
  const [creating, setCreating] = useState(false);

  // Search: decks matching the name, plus decks they share cards with
  const [search, setSearch] = useState("");
  const [links, setLinks] = useState<DeckLink[]>([]);

  // Inline deck editing
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editFormat, setEditFormat] = useState("");
  const [editColor, setEditColor] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const newColor = color ?? nextDeckColor(decks);

  // Expanded deck
  const [openDeck, setOpenDeck] = useState<string | null>(null);
  const [deckCards, setDeckCards] = useState<OwnedCard[]>([]);
  const [cardsLoading, setCardsLoading] = useState(false);
  const [openCardId, setOpenCardId] = useState<number | null>(null); // card showing full details
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const toggleSection = (key: string) =>
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  useEffect(() => {
    const load = () =>
      Promise.all([getDecks(), getDeckLinks()])
        .then(([dks, lnks]) => {
          setDecks(dks);
          setLinks(lnks);
        })
        .catch(() => toast.error("Failed to load decks"))
        .finally(() => setLoading(false));
    load();
    const onImported = () => {
      load();
      setOpenDeck(null);
    };
    window.addEventListener(COLLECTION_IMPORTED, onImported);
    // Keep card counts current as cards move, get removed or join deck lists
    window.addEventListener(COLLECTION_CHANGED, load);
    window.addEventListener(DECKS_CHANGED, load);
    return () => {
      window.removeEventListener(COLLECTION_IMPORTED, onImported);
      window.removeEventListener(COLLECTION_CHANGED, load);
      window.removeEventListener(DECKS_CHANGED, load);
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setCreating(true);
    try {
      const deck = await createDeck(trimmed, newColor, format.trim() || undefined);
      setDecks((prev) =>
        prev.some((d) => d.id === deck.id)
          ? prev
          : [...prev, deck].sort((a, b) => a.name.localeCompare(b.name))
      );
      setName("");
      setFormat("");
      setColor(null);
      notifyDecksChanged();
      toast.success(`Deck "${deck.name}" ready`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create deck");
    } finally {
      setCreating(false);
    }
  };

  const toggleDeck = async (deckName: string) => {
    if (openDeck === deckName) {
      setOpenDeck(null);
      return;
    }
    setOpenDeck(deckName);
    setOpenCardId(null);
    setDeckCards([]);
    setCardsLoading(true);
    try {
      setDeckCards(await getCardsInDeck(deckName));
    } catch {
      toast.error(`Failed to load cards for "${deckName}"`);
    } finally {
      setCardsLoading(false);
    }
  };

  const handleDelete = async (deck: Deck) => {
    if (!confirm(`Delete deck "${deck.name}"? Cards assigned to it stay in your collection.`)) return;
    try {
      await deleteDeck(deck.id);
      setDecks((prev) => prev.filter((d) => d.id !== deck.id));
      if (openDeck === deck.name) setOpenDeck(null);
      notifyDecksChanged();
      toast.success(`Deleted "${deck.name}"`);
    } catch {
      toast.error("Failed to delete deck");
    }
  };

  const handleRecolor = async (deck: Deck, newDeckColor: string) => {
    const others = decks.filter((d) => d.id !== deck.id).map((d) => d.color);
    if (colorTaken(newDeckColor, others)) {
      toast.error("Another deck already uses that color", { id: "deck-color-taken" });
      return;
    }
    setDecks((prev) => prev.map((d) => (d.id === deck.id ? { ...d, color: newDeckColor } : d)));
    try {
      await updateDeck(deck.id, { color: newDeckColor });
      notifyDecksChanged();
    } catch {
      setDecks((prev) => prev.map((d) => (d.id === deck.id ? deck : d)));
      toast.error("Failed to change deck color", { id: "deck-color-failed" });
    }
  };

  const startEdit = (deck: Deck) => {
    setEditingId(deck.id);
    setEditName(deck.name);
    setEditFormat(deck.format ?? "");
    setEditColor(deck.color);
  };

  const saveEdit = async (deck: Deck) => {
    const newName = editName.trim();
    if (!newName) {
      toast.error("Enter a deck name");
      return;
    }
    setSavingEdit(true);
    try {
      const updated = await updateDeck(deck.id, {
        name: newName,
        format: editFormat.trim() || null,
        color: editColor,
      });
      setDecks((prev) =>
        prev.map((d) => (d.id === deck.id ? updated : d)).sort((a, b) => a.name.localeCompare(b.name))
      );
      // Cards on screen still carry the old deck name; collapse so it reloads fresh
      if (openDeck === deck.name && updated.name !== deck.name) setOpenDeck(null);
      setEditingId(null);
      notifyDecksChanged();
      toast.success(`Saved "${updated.name}"`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save deck");
    } finally {
      setSavingEdit(false);
    }
  };

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return decks.map((deck) => ({ deck, notes: [] as string[], firstRelated: false }));
    const byId = new Map(decks.map((d) => [d.id, d]));
    const matched = decks.filter((d) => d.name.toLowerCase().includes(q));
    const matchedIds = new Set(matched.map((d) => d.id));

    // Sentences describing what deck `id` shares with each deck in `others`
    const describe = (id: number, others: Set<number>) => {
      const notes: string[] = [];
      const group = (pairs: DeckLink[], key: "deck_id" | "holder_deck_id") => {
        const out = new Map<number, string[]>();
        pairs.forEach((l) => out.set(l[key], [...(out.get(l[key]) ?? []), l.name ?? "Unknown card"]));
        return out;
      };
      const uses = group(links.filter((l) => l.deck_id === id && others.has(l.holder_deck_id)), "holder_deck_id");
      const holds = group(links.filter((l) => l.holder_deck_id === id && others.has(l.deck_id)), "deck_id");
      const n = (names: string[]) => `${names.length} card${names.length !== 1 ? "s" : ""}`;
      uses.forEach((names, other) =>
        notes.push(`Uses ${n(names)} stored in ${byId.get(other)?.name}: ${names.join(", ")}`)
      );
      holds.forEach((names, other) =>
        notes.push(`Holds ${n(names)} used by ${byId.get(other)?.name}: ${names.join(", ")}`)
      );
      return notes;
    };

    const relatedIds = new Set<number>();
    links.forEach((l) => {
      if (matchedIds.has(l.deck_id) && !matchedIds.has(l.holder_deck_id)) relatedIds.add(l.holder_deck_id);
      if (matchedIds.has(l.holder_deck_id) && !matchedIds.has(l.deck_id)) relatedIds.add(l.deck_id);
    });
    const allOthers = new Set(decks.map((d) => d.id));
    const related = decks.filter((d) => relatedIds.has(d.id));
    return [
      ...matched.map((deck) => ({ deck, notes: describe(deck.id, allOthers), firstRelated: false })),
      ...related.map((deck, i) => ({ deck, notes: describe(deck.id, matchedIds), firstRelated: i === 0 })),
    ];
  }, [decks, links, search]);
  const matchedNames = shown.filter((s) => !s.firstRelated).length;

  const handleSetCommander = async (deck: Deck, scryfallId: string) => {
    try {
      const updated = await updateDeck(deck.id, { commander_scryfall_id: scryfallId || null });
      setDecks((prev) => prev.map((d) => (d.id === deck.id ? updated : d)));
      toast.success(updated.commander_name ? `${updated.commander_name} is the commander` : "Commander cleared");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to set commander");
    }
  };

  // Commander choices: one per printing in the open deck, legendary cards first
  const commanderOptions = (() => {
    const seen = new Set<string>();
    const unique = deckCards.filter((c) => !seen.has(c.scryfall_id) && seen.add(c.scryfall_id));
    const isLegendary = (c: OwnedCard) => /legendary/i.test(c.type_line ?? "");
    return { legendary: unique.filter(isLegendary), other: unique.filter((c) => !isLegendary(c)) };
  })();
  const optionLabel = (c: OwnedCard) =>
    `${c.name} (${(c.set_code ?? "").toUpperCase()} #${c.collector_number})${
      c.location_name !== openLocation ? ` · in ${c.location_name}` : ""
    }`;

  // Count only copies physically in the deck; listed cards stored elsewhere are shown separately
  const openLocation = openDeck ? `Deck: ${openDeck}` : "";
  const cardCount = deckCards
    .filter((c) => c.location_name === openLocation)
    .reduce((sum, c) => sum + (c.quantity ?? 1), 0);
  const elsewhereCount = deckCards.filter((c) => c.location_name !== openLocation).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-mtg-gold">My Decks</h1>
        <span className="text-mtg-muted text-sm">{decks.length} deck{decks.length !== 1 ? "s" : ""}</span>
      </div>

      <datalist id="deck-formats">
        {FORMATS.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>

      <input
        type="search"
        className="input text-sm"
        placeholder="Search decks: shows the deck and every deck it shares cards with..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label="Search decks"
      />

      <form onSubmit={handleCreate} className="card-surface space-y-3">
        <div className="flex flex-wrap gap-3 items-center">
          <input className="input text-sm flex-1 min-w-[12rem]" placeholder="New deck name..." value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input text-sm w-48" list="deck-formats" placeholder="Format (optional)" value={format} onChange={(e) => setFormat(e.target.value)} />
          <button type="submit" disabled={creating || !name.trim()} className="btn-primary text-sm disabled:opacity-40">
            Create deck
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-mtg-muted">Deck color</span>
          <DeckColorPicker value={newColor} onChange={setColor} usedColors={decks.map((d) => d.color)} disabled={creating} />
        </div>
      </form>

      {loading ? (
        <div className="text-center text-mtg-muted py-12">Loading...</div>
      ) : decks.length === 0 ? (
        <div className="card-surface text-center py-12 text-mtg-muted">
          No decks yet. Create one above, or add a card with location "Deck: name".
        </div>
      ) : shown.length === 0 ? (
        <div className="card-surface text-center py-12 text-mtg-muted">No decks match "{search.trim()}".</div>
      ) : (
        <div className="space-y-3">
          {shown.map(({ deck, notes, firstRelated }) => (
            <Fragment key={deck.id}>
            {firstRelated && (
              <h2 className="pt-3 text-xs uppercase tracking-wider text-mtg-muted">
                {matchedNames > 0 ? "Decks sharing cards with the matches above" : "Decks sharing cards"}
              </h2>
            )}
            <div className="card-surface space-y-3 border-l-[6px]" style={{ borderLeftColor: deck.color }}>
              <div className="flex items-center gap-3">
                <label
                  title="Change deck color"
                  className="relative w-5 h-5 rounded-full shrink-0 cursor-pointer ring-1 ring-white/30"
                  style={{ backgroundColor: deck.color }}
                >
                  <input
                    type="color"
                    value={deck.color}
                    onChange={(e) => handleRecolor(deck, e.target.value)}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    aria-label={`Color of ${deck.name}`}
                  />
                </label>
                {deck.commander_image ? (
                  <img
                    src={deck.commander_image}
                    alt={`Commander: ${deck.commander_name}`}
                    title={`Commander: ${deck.commander_name}`}
                    className="w-16 h-12 object-cover rounded shrink-0 ring-1 ring-white/20"
                  />
                ) : (
                  isCommanderDeck(deck) && (
                    <button
                      onClick={() => openDeck !== deck.name && toggleDeck(deck.name)}
                      title="Choose a commander"
                      className="w-16 h-12 rounded shrink-0 border border-dashed border-white/25 text-[10px] leading-tight text-mtg-muted hover:text-mtg-text"
                    >
                      No commander
                    </button>
                  )
                )}
                <button onClick={() => toggleDeck(deck.name)} className="flex-1 text-left">
                  <span className="text-mtg-text font-semibold">{deck.name}</span>
                  {deck.format && <span className="ml-2 text-xs text-mtg-muted">{deck.format}</span>}
                  <DeckCount deck={deck} />
                  <span className="ml-2 text-mtg-muted text-xs">{openDeck === deck.name ? "▲" : "▼"}</span>
                </button>
                <button
                  onClick={() => (editingId === deck.id ? setEditingId(null) : startEdit(deck))}
                  className="btn-ghost text-xs py-1 px-3"
                >
                  Edit
                </button>
                <button onClick={() => handleDelete(deck)} className="btn-ghost text-xs py-1 px-3">
                  Delete
                </button>
              </div>

              {notes.length > 0 && (
                <ul className="text-xs text-mtg-muted space-y-0.5 pl-1">
                  {notes.map((n) => (
                    <li key={n}>↔ {n}</li>
                  ))}
                </ul>
              )}

              {editingId === deck.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEdit(deck);
                  }}
                  onKeyDown={(e) => e.key === "Escape" && setEditingId(null)}
                  className="rounded-lg border border-white/10 bg-white/5 p-3 space-y-3"
                >
                  <div className="flex flex-wrap gap-3">
                    <label className="flex-1 min-w-[12rem] space-y-1">
                      <span className="text-xs text-mtg-muted">Name</span>
                      <input
                        className="input text-sm"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        disabled={savingEdit}
                        autoFocus
                      />
                    </label>
                    <label className="w-48 space-y-1">
                      <span className="text-xs text-mtg-muted">Format</span>
                      <input
                        className="input text-sm"
                        list="deck-formats"
                        placeholder="e.g. Commander"
                        value={editFormat}
                        onChange={(e) => setEditFormat(e.target.value)}
                        disabled={savingEdit}
                      />
                    </label>

                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-mtg-muted">Color</span>
                    <DeckColorPicker
                      value={editColor}
                      onChange={setEditColor}
                      usedColors={decks.filter((d) => d.id !== deck.id).map((d) => d.color)}
                      disabled={savingEdit}
                    />
                  </div>
                  {editName.trim() !== deck.name && (
                    <p className="text-xs text-mtg-muted">Cards stored in this deck move with the new name.</p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEditingId(null)} disabled={savingEdit} className="btn-ghost text-xs py-1 px-3">
                      Cancel
                    </button>
                    <button type="submit" disabled={savingEdit || !editName.trim()} className="btn-primary text-xs py-1 px-3 disabled:opacity-40">
                      {savingEdit ? "Saving..." : "Save"}
                    </button>
                  </div>
                </form>
              )}

              {openDeck === deck.name && isCommanderDeck(deck) && !cardsLoading && deckCards.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <label htmlFor={`commander-${deck.id}`} className="text-mtg-muted">
                    Commander
                  </label>
                  <select
                    id={`commander-${deck.id}`}
                    className="input text-sm py-1 w-auto max-w-full"
                    value={deck.commander_scryfall_id ?? ""}
                    onChange={(e) => handleSetCommander(deck, e.target.value)}
                  >
                    <option value="">{deck.commander_scryfall_id ? "Clear commander" : "Choose a commander..."}</option>
                    {commanderOptions.legendary.length > 0 && (
                      <optgroup label="Legendary">
                        {commanderOptions.legendary.map((c) => (
                          <option key={c.scryfall_id} value={c.scryfall_id}>
                            {optionLabel(c)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {commanderOptions.other.length > 0 && (
                      <optgroup label="Other cards">
                        {commanderOptions.other.map((c) => (
                          <option key={c.scryfall_id} value={c.scryfall_id}>
                            {optionLabel(c)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              )}

              {openDeck === deck.name &&
                (cardsLoading ? (
                  <div className="text-mtg-muted text-sm">Loading cards...</div>
                ) : deckCards.length === 0 ? (
                  <div className="text-mtg-muted text-sm">No cards in this deck yet.</div>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs text-mtg-muted">
                      {cardCount} card{cardCount !== 1 ? "s" : ""} in the deck
                      {elsewhereCount > 0 && ` · ${elsewhereCount} listed card${elsewhereCount !== 1 ? "s" : ""} stored elsewhere`}
                    </div>
                    <div className="space-y-3">
                    {sectionCards(deckCards, deck.commander_scryfall_id).map((section) => (
                    <section key={section.key}>
                      <button
                        type="button"
                        onClick={() => toggleSection(section.key)}
                        aria-expanded={!collapsedSections.has(section.key)}
                        className="w-full flex items-center gap-2 py-1 mb-1 border-b border-white/10 text-left text-xs uppercase tracking-wider text-mtg-muted hover:text-mtg-text"
                      >
                        <span className="w-3">{collapsedSections.has(section.key) ? "▸" : "▾"}</span>
                        <span className="font-semibold text-mtg-gold">{section.title}</span>
                        <span className="tabular-nums">({section.count})</span>
                      </button>
                    {!collapsedSections.has(section.key) && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-3 gap-y-1">
                    {section.cards.map((card) =>
                      openCardId !== card.id ? (
                        <DeckCardRow key={card.id} card={card} deck={deck} onOpen={() => setOpenCardId(card.id)} />
                      ) : (
                      <div key={card.id} className="lg:col-span-2 my-1">
                      <OwnedCardBadge
                        card={card}
                        deck={deck}
                        defaultExpanded
                        onCollapse={() => setOpenCardId(null)}
                        onRemoved={(id) => {
                          setOpenCardId(null);
                          setDeckCards((prev) => prev.filter((c) => c.id !== id));
                        }}
                        // A copy moved out stays here: the card is still on this deck's list
                        onUpdated={(u) => setDeckCards((prev) => prev.map((c) => (c.id === u.id ? u : c)))}
                        onAdded={(added, afterId) =>
                          setDeckCards((prev) => {
                            const i = prev.findIndex((c) => c.id === afterId);
                            return [...prev.slice(0, i + 1), added, ...prev.slice(i + 1)];
                          })
                        }
                      />
                      </div>
                      )
                    )}
                    </div>
                    )}
                    </section>
                    ))}
                    </div>
                  </div>
                ))}
            </div>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * "98/100 cards": copies stored in the deck out of every card associated with it
 * (including shared copies stored in other decks). Yellow while some are elsewhere.
 */
function DeckCount({ deck }: { deck: Deck }) {
  const { card_count: n, total_count: total } = deck;
  const away = total - n;
  return (
    <span
      className={`ml-2 text-xs px-1.5 py-0.5 rounded ${
        away > 0 ? "text-yellow-300 bg-yellow-400/10" : "text-mtg-text/80 bg-white/5"
      }`}
      title={away > 0 ? `${away} card${away !== 1 ? "s" : ""} not in this deck right now` : "All cards are in the deck"}
    >
      {n}/{total} card{total !== 1 ? "s" : ""}
    </span>
  );
}
