import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { getPrints } from "../api/scryfall";
import type { ScryfallCard } from "../types/scryfall";
import type { OwnedCard } from "../types/api";
import { searchOwned } from "../api/local";
import { printLabels } from "../utils/printLabels";

export default function CardArtsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const cardName: string = location.state?.cardName ?? "";

  const [prints, setPrints] = useState<ScryfallCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [owned, setOwned] = useState<OwnedCard[]>([]);

  useEffect(() => {
    if (!cardName) {
      navigate("/");
      return;
    }
    getPrints(cardName)
      .then(setPrints)
      .catch(() => toast.error(`Could not load printings for "${cardName}"`))
      .finally(() => setLoading(false));
    // Which printings are already in the collection (exact name match only)
    searchOwned(cardName)
      .then((rows) => setOwned(rows.filter((c) => c.name.toLowerCase() === cardName.toLowerCase())))
      .catch(() => setOwned([]));
  }, [cardName, navigate]);

  const ownedByPrint = owned.reduce<Record<string, { qty: number; locations: string[] }>>((acc, c) => {
    const entry = (acc[c.scryfall_id] ??= { qty: 0, locations: [] });
    entry.qty += c.quantity;
    if (!entry.locations.includes(c.location_name)) entry.locations.push(c.location_name);
    return acc;
  }, {});

  const selectPrint = (card: ScryfallCard) => {
    navigate("/add-card", { state: { card } });
  };

  if (loading) {
    return (
      <div className="text-center text-mtg-muted py-16">
        Loading printings for <span className="text-mtg-text font-semibold">{cardName}</span>...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button onClick={() => navigate(-1)} className="btn-ghost text-sm">
          ← Back
        </button>
        <div>
          <h1 className="text-2xl font-bold text-mtg-gold">{cardName}</h1>
          <p className="text-sm text-mtg-muted">{prints.length} printing{prints.length !== 1 ? "s" : ""} found</p>
        </div>
      </div>

      {prints.length === 0 ? (
        <div className="card-surface text-center py-12 text-mtg-muted">
          No printings found for "{cardName}"
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {prints.map((card) => (
            <button
              key={card.scryfall_id}
              onClick={() => selectPrint(card)}
              className={`group relative flex flex-col rounded-xl overflow-hidden border hover:border-mtg-accent transition-colors bg-mtg-surface ${
                ownedByPrint[card.scryfall_id] ? "border-mtg-gold/70" : "border-white/10"
              }`}
            >
              {ownedByPrint[card.scryfall_id] && (
                <span className="absolute top-2 left-2 z-10 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-mtg-gold text-black">
                  Owned ×{ownedByPrint[card.scryfall_id].qty}
                </span>
              )}
              {card.image_uri_normal ? (
                <img
                  src={card.image_uri_normal}
                  alt={`${card.name} — ${card.set_name}`}
                  className="w-full aspect-[5/7] object-cover group-hover:scale-105 transition-transform"
                  loading="lazy"
                />
              ) : (
                <div className="w-full aspect-[5/7] bg-mtg-card flex items-center justify-center text-mtg-muted text-sm">
                  No image
                </div>
              )}
              <div className="p-2 text-left space-y-0.5">
                <div className="text-xs font-semibold text-mtg-text truncate">{card.set_name}</div>
                <div className="text-xs text-mtg-muted">
                  #{card.collector_number} · {card.rarity}
                </div>
                {printLabels(card).length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {printLabels(card).map((l) => (
                      <span key={l} className="text-[10px] px-1.5 py-0.5 rounded bg-mtg-accent/20 text-mtg-accent">
                        {l}
                      </span>
                    ))}
                  </div>
                )}
                {ownedByPrint[card.scryfall_id] && (
                  <div className="text-xs text-mtg-gold truncate">
                    In: {ownedByPrint[card.scryfall_id].locations.join(", ")}
                  </div>
                )}
                {card.artist && (
                  <div className="text-xs text-mtg-muted truncate">by {card.artist}</div>
                )}
                {card.price_usd && (
                  <div className="text-xs text-mtg-gold">${card.price_usd}</div>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
