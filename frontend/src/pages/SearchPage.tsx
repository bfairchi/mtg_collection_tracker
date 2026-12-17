import { useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { searchOwned } from "../api/local";
import { searchScryfall } from "../api/scryfall";
import type { OwnedCard } from "../types/api";
import type { ScryfallCard } from "../types/scryfall";
import OwnedCardBadge from "../components/OwnedCardBadge";

/** Insert `card` right after the entry with id `afterId` (or at the end). */
function insertAfter(list: OwnedCard[], card: OwnedCard, afterId: number): OwnedCard[] {
  const i = list.findIndex((c) => c.id === afterId);
  return i < 0 ? [...list, card] : [...list.slice(0, i + 1), card, ...list.slice(i + 1)];
}

export default function SearchPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [ownedResults, setOwnedResults] = useState<OwnedCard[]>([]);
  const [scryfallResults, setScryfallResults] = useState<ScryfallCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setOwnedResults([]);
      setScryfallResults([]);
      setSearched(false);
      return;
    }

    setLoading(true);
    setSearched(true);

    try {
      const [owned, scryfall] = await Promise.all([
        searchOwned(q).catch(() => [] as OwnedCard[]),
        searchScryfall(q).catch(() => [] as ScryfallCard[]),
      ]);
      setOwnedResults(owned);
      setScryfallResults(scryfall);
    } catch {
      toast.error("Search failed");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSearch(val), 400);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      runSearch(query);
    }
  };

  const goToArts = (cardName: string) => {
    navigate("/card-arts", { state: { cardName } });
  };

  // Deduplicate scryfall results by oracle_id so we don't show 40 Lightning Bolts
  const uniqueScryfall = scryfallResults.reduce<ScryfallCard[]>((acc, card) => {
    if (!acc.find((c) => c.oracle_id === card.oracle_id)) acc.push(card);
    return acc;
  }, []);

  // Filter out scryfall cards that are already represented in owned results
  const ownedOracleIds = new Set(ownedResults.map((c) => c.oracle_id));
  const newScryfall = uniqueScryfall.filter((c) => !ownedOracleIds.has(c.oracle_id));

  // One "add another printing" action per distinct owned card
  const ownedNames = Array.from(new Set(ownedResults.map((c) => c.name)));

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-mtg-gold mb-4">Search Cards</h1>
        <input
          className="input text-lg py-3"
          placeholder="Enter card name..."
          value={query}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          autoFocus
        />
      </div>

      {loading && (
        <div className="text-center text-mtg-muted py-8">Searching...</div>
      )}

      {!loading && searched && (
        <>
          {/* Owned cards section */}
          {ownedResults.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold text-mtg-gold uppercase tracking-widest mb-3">
                In Your Collection
              </h2>
              <div className="space-y-2">
                {ownedResults.map((card) => (
                  <OwnedCardBadge
                    key={card.id}
                    card={card}
                    onUpdated={(u) => setOwnedResults((prev) => prev.map((c) => (c.id === u.id ? u : c)))}
                    onRemoved={(id) => setOwnedResults((prev) => prev.filter((c) => c.id !== id))}
                    onAdded={(added, afterId) => setOwnedResults((prev) => insertAfter(prev, added, afterId))}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                {ownedNames.map((name) => (
                  <button key={name} onClick={() => goToArts(name)} className="btn-ghost text-sm py-1 px-3">
                    + Add another printing{ownedNames.length > 1 ? ` of ${name}` : ""}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Scryfall results for cards not yet owned */}
          {newScryfall.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold text-mtg-muted uppercase tracking-widest mb-3">
                All Printings — Add to Collection
              </h2>
              <div className="space-y-2">
                {newScryfall.map((card) => (
                  <button
                    key={card.scryfall_id}
                    onClick={() => goToArts(card.name)}
                    className="w-full text-left card-surface hover:border-mtg-accent/50 transition-colors flex items-center gap-4"
                  >
                    {card.image_uri_art_crop && (
                      <img
                        src={card.image_uri_art_crop}
                        alt={card.name}
                        className="w-14 h-10 object-cover rounded"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{card.name}</div>
                      <div className="text-sm text-mtg-muted truncate">
                        {card.type_line}
                        {card.mana_cost ? ` · ${card.mana_cost}` : ""}
                      </div>
                    </div>
                    <span className="text-xs text-mtg-muted shrink-0">
                      {card.set_name}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Nothing found */}
          {ownedResults.length === 0 && newScryfall.length === 0 && (
            <div className="card-surface text-center space-y-4 py-8">
              <p className="text-mtg-muted">
                No results found for <span className="text-mtg-text font-semibold">"{query}"</span>
              </p>
              <p className="text-sm text-mtg-muted">Would you like to add it?</p>
              <div className="flex justify-center gap-3">
                <button className="btn-primary" onClick={() => goToArts(query)}>
                  Yes — Browse Printings
                </button>
                <button className="btn-ghost" onClick={() => { setQuery(""); setSearched(false); }}>
                  No
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
