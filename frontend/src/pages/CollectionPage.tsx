import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { getCollection } from "../api/local";
import type { OwnedCard, CollectionResponse } from "../types/api";
import OwnedCardBadge from "../components/OwnedCardBadge";
import { COLLECTION_IMPORTED } from "../events";

const RARITIES = ["common", "uncommon", "rare", "mythic", "special", "bonus"];
const COLORS = ["W", "U", "B", "R", "G"];
const COLOR_LABELS: Record<string, string> = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green" };
const COLOR_BG: Record<string, string> = {
  W: "bg-yellow-100 text-yellow-900",
  U: "bg-blue-500 text-white",
  B: "bg-gray-700 text-white",
  R: "bg-red-600 text-white",
  G: "bg-green-600 text-white",
};
const PAGE_SIZE = 50;

/** Insert `card` right after the entry with id `afterId` (or at the end). */
function insertAfter(list: OwnedCard[], card: OwnedCard, afterId: number): OwnedCard[] {
  const i = list.findIndex((c) => c.id === afterId);
  return i < 0 ? [...list, card] : [...list.slice(0, i + 1), card, ...list.slice(i + 1)];
}

export default function CollectionPage() {
  const navigate = useNavigate();
  const [cards, setCards] = useState<OwnedCard[]>([]);
  const [total, setTotal] = useState(0);
  const [skip, setSkip] = useState(0);
  const [loading, setLoading] = useState(false);

  // Filters
  const [name, setName] = useState("");
  const [color, setColor] = useState("");
  const [typeLine, setTypeLine] = useState("");
  const [rarity, setRarity] = useState("");
  const [oracleText, setOracleText] = useState("");
  const [keyword, setKeyword] = useState("");
  const [cmcMin, setCmcMin] = useState("");
  const [cmcMax, setCmcMax] = useState("");
  const [locationName, setLocationName] = useState("");
  const [foilOnly, setFoilOnly] = useState(false);

  const load = useCallback(
    async (pageSkip = 0) => {
      setLoading(true);
      try {
        const params: Record<string, string | number | boolean | undefined> = {
          skip: pageSkip,
          limit: PAGE_SIZE,
          name: name || undefined,
          color: color || undefined,
          type_line: typeLine || undefined,
          rarity: rarity || undefined,
          oracle_text: oracleText || undefined,
          keyword: keyword || undefined,
          cmc_min: cmcMin ? parseFloat(cmcMin) : undefined,
          cmc_max: cmcMax ? parseFloat(cmcMax) : undefined,
          location_name: locationName || undefined,
          foil: foilOnly ? true : undefined,
        };
        const result: CollectionResponse = await getCollection(params);
        setCards(result.data);
        setTotal(result.total);
        setSkip(pageSkip);
      } catch {
        toast.error("Failed to load collection");
      } finally {
        setLoading(false);
      }
    },
    [name, color, typeLine, rarity, oracleText, keyword, cmcMin, cmcMax, locationName, foilOnly]
  );

  useEffect(() => {
    load(0);
  }, [load]);

  useEffect(() => {
    const reload = () => load(0);
    window.addEventListener(COLLECTION_IMPORTED, reload);
    return () => window.removeEventListener(COLLECTION_IMPORTED, reload);
  }, [load]);

  const clearFilters = () => {
    setName(""); setColor(""); setTypeLine(""); setRarity("");
    setOracleText(""); setKeyword(""); setCmcMin(""); setCmcMax("");
    setLocationName(""); setFoilOnly(false);
  };

  const handleCardRemoved = (id: number) => {
    setCards((prev) => prev.filter((c) => c.id !== id));
    setTotal((t) => t - 1);
  };

  const handleCardUpdated = (updated: OwnedCard) => {
    setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);
  const currentPage = Math.floor(skip / PAGE_SIZE) + 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-mtg-gold">My Collection</h1>
        <span className="text-mtg-muted text-sm">{total} card{total !== 1 ? "s" : ""}</span>
      </div>

      {/* Filter panel */}
      <div className="card-surface space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input className="input text-sm" placeholder="Card name..." value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input text-sm" placeholder="Type (Instant, Creature...)" value={typeLine} onChange={(e) => setTypeLine(e.target.value)} />
          <input className="input text-sm" placeholder="Location name..." value={locationName} onChange={(e) => setLocationName(e.target.value)} />
          <input className="input text-sm" placeholder="Rules text contains..." value={oracleText} onChange={(e) => setOracleText(e.target.value)} />
          <input className="input text-sm" placeholder="Keyword (Flying, Haste...)" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <select className="input text-sm" value={rarity} onChange={(e) => setRarity(e.target.value)}>
            <option value="">All rarities</option>
            {RARITIES.map((r) => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-mtg-muted">Color:</span>
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(color === c ? "" : c)}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all border-2 ${
                color === c
                  ? `${COLOR_BG[c]} border-transparent scale-110`
                  : "bg-transparent border-white/20 text-mtg-muted"
              }`}
            >
              {COLOR_LABELS[c]}
            </button>
          ))}

          <div className="flex items-center gap-2 ml-2">
            <span className="text-xs text-mtg-muted">CMC:</span>
            <input
              type="number" min={0} className="input w-16 text-sm py-1"
              placeholder="Min" value={cmcMin} onChange={(e) => setCmcMin(e.target.value)}
            />
            <span className="text-mtg-muted text-xs">–</span>
            <input
              type="number" min={0} className="input w-16 text-sm py-1"
              placeholder="Max" value={cmcMax} onChange={(e) => setCmcMax(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer ml-2">
            <input type="checkbox" className="accent-mtg-accent" checked={foilOnly} onChange={(e) => setFoilOnly(e.target.checked)} />
            <span className="text-sm text-mtg-text">Foil only</span>
          </label>

          <button onClick={clearFilters} className="btn-ghost text-xs py-1 px-3 ml-auto">
            Clear filters
          </button>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="text-center text-mtg-muted py-12">Loading...</div>
      ) : cards.length === 0 ? (
        <div className="card-surface text-center py-12 space-y-3">
          <p className="text-mtg-muted">No cards found</p>
          <button onClick={() => navigate("/")} className="btn-primary">
            Search & Add Cards
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {cards.map((card) => (
              <OwnedCardBadge
                key={card.id}
                card={card}
                onRemoved={handleCardRemoved}
                onUpdated={handleCardUpdated}
                onAdded={(added, afterId) => {
                  setCards((prev) => insertAfter(prev, added, afterId));
                  setTotal((t) => t + 1);
                }}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                disabled={currentPage === 1}
                onClick={() => load(skip - PAGE_SIZE)}
                className="btn-ghost text-sm py-1 px-3 disabled:opacity-40"
              >
                ← Prev
              </button>
              <span className="text-mtg-muted text-sm">
                Page {currentPage} of {totalPages}
              </span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => load(skip + PAGE_SIZE)}
                className="btn-ghost text-sm py-1 px-3 disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
