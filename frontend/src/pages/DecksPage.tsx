import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { getDecks, createDeck, deleteDeck, getCardsInDeck, updateDeck } from "../api/local";
import type { Deck, OwnedCard } from "../types/api";
import OwnedCardBadge from "../components/OwnedCardBadge";
import DeckColorPicker from "../components/DeckColorPicker";
import { COLLECTION_IMPORTED, notifyDecksChanged } from "../events";
import { nextDeckColor } from "../utils/deckColors";

export default function DecksPage() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [loading, setLoading] = useState(true);

  // New deck form
  const [name, setName] = useState("");
  const [format, setFormat] = useState("");
  const [color, setColor] = useState<string | null>(null); // null: suggest the next unused color
  const [creating, setCreating] = useState(false);
  const newColor = color ?? nextDeckColor(decks);

  // Expanded deck
  const [openDeck, setOpenDeck] = useState<string | null>(null);
  const [deckCards, setDeckCards] = useState<OwnedCard[]>([]);
  const [cardsLoading, setCardsLoading] = useState(false);

  useEffect(() => {
    const load = () =>
      getDecks()
        .then(setDecks)
        .catch(() => toast.error("Failed to load decks"))
        .finally(() => setLoading(false));
    load();
    const onImported = () => {
      load();
      setOpenDeck(null);
    };
    window.addEventListener(COLLECTION_IMPORTED, onImported);
    return () => window.removeEventListener(COLLECTION_IMPORTED, onImported);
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
    } catch {
      toast.error("Failed to create deck");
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
    setDecks((prev) => prev.map((d) => (d.id === deck.id ? { ...d, color: newDeckColor } : d)));
    try {
      await updateDeck(deck.id, { color: newDeckColor });
      notifyDecksChanged();
    } catch {
      setDecks((prev) => prev.map((d) => (d.id === deck.id ? deck : d)));
      toast.error("Failed to change deck color");
    }
  };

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

      <form onSubmit={handleCreate} className="card-surface space-y-3">
        <div className="flex flex-wrap gap-3 items-center">
          <input className="input text-sm flex-1 min-w-[12rem]" placeholder="New deck name..." value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input text-sm w-48" placeholder="Format (optional)" value={format} onChange={(e) => setFormat(e.target.value)} />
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
      ) : (
        <div className="space-y-3">
          {decks.map((deck) => (
            <div key={deck.id} className="card-surface space-y-3 border-l-[6px]" style={{ borderLeftColor: deck.color }}>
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
                <button onClick={() => toggleDeck(deck.name)} className="flex-1 text-left">
                  <span className="text-mtg-text font-semibold">{deck.name}</span>
                  {deck.format && <span className="ml-2 text-xs text-mtg-muted">{deck.format}</span>}
                  <span className="ml-2 text-mtg-muted text-xs">{openDeck === deck.name ? "▲" : "▼"}</span>
                </button>
                <button onClick={() => handleDelete(deck)} className="btn-ghost text-xs py-1 px-3">
                  Delete
                </button>
              </div>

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
                    {deckCards.map((card) => (
                      <OwnedCardBadge
                        key={card.id}
                        card={card}
                        onRemoved={(id) => setDeckCards((prev) => prev.filter((c) => c.id !== id))}
                        // A copy moved out stays here: the card is still on this deck's list
                        onUpdated={(u) => setDeckCards((prev) => prev.map((c) => (c.id === u.id ? u : c)))}
                        onAdded={(added, afterId) =>
                          setDeckCards((prev) => {
                            const i = prev.findIndex((c) => c.id === afterId);
                            return [...prev.slice(0, i + 1), added, ...prev.slice(i + 1)];
                          })
                        }
                      />
                    ))}
                  </div>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
