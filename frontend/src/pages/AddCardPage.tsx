import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { notifyCollectionChanged } from "../events";
import QuantityInput, { parseQuantity } from "../components/QuantityInput";
import { addCard, getLocations, getDecks, createLocation, createDeck } from "../api/local";
import type { ScryfallCard } from "../types/scryfall";
import type { StorageLocation, Deck } from "../types/api";
import DeckColorPicker from "../components/DeckColorPicker";
import { notifyDecksChanged } from "../events";
import { nextDeckColor } from "../utils/deckColors";

type LocationMode = "storage" | "deck";
const CONDITIONS = ["NM", "LP", "MP", "HP", "DMG"] as const;

export default function AddCardPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const card: ScryfallCard | undefined = location.state?.card;

  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [mode, setMode] = useState<LocationMode>("storage");
  const [locationName, setLocationName] = useState("");
  const [newLocationName, setNewLocationName] = useState("");
  const [newLocationType, setNewLocationType] = useState("binder");
  const [newDeckName, setNewDeckName] = useState("");
  const [newDeckFormat, setNewDeckFormat] = useState("");
  const [newDeckColor, setNewDeckColor] = useState<string | null>(null);
  const [condition, setCondition] = useState<string>("NM");
  const [foil, setFoil] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!card) { navigate("/"); return; }
    Promise.all([getLocations(), getDecks()])
      .then(([locs, dks]) => { setLocations(locs); setDecks(dks); })
      .catch(() => toast.error("Could not load locations"));
  }, [card, navigate]);

  if (!card) return null;

  const handleSave = async () => {
    const qty = parseQuantity(quantity);
    if (qty === null) { toast.error("Enter a quantity"); return; }

    let finalLocationName = "";

    if (mode === "storage") {
      if (locationName === "__new__") {
        if (!newLocationName.trim()) { toast.error("Enter a location name"); return; }
        try {
          const created = await createLocation(newLocationName.trim(), newLocationType);
          finalLocationName = created.name;
        } catch (e: unknown) {
          toast.error(e instanceof Error ? e.message : "Failed to create location");
          return;
        }
      } else {
        if (!locationName) { toast.error("Select a storage location"); return; }
        finalLocationName = locationName;
      }
    } else {
      if (locationName === "__new__") {
        if (!newDeckName.trim()) { toast.error("Enter a deck name"); return; }
        try {
          await createDeck(newDeckName.trim(), newDeckColor ?? nextDeckColor(decks), newDeckFormat || undefined);
          notifyDecksChanged();
          finalLocationName = `Deck: ${newDeckName.trim()}`;
        } catch (e: unknown) {
          toast.error(e instanceof Error ? e.message : "Failed to create deck");
          return;
        }
      } else {
        if (!locationName) { toast.error("Select a deck"); return; }
        finalLocationName = `Deck: ${locationName}`;
      }
    }

    setSaving(true);
    try {
      await addCard({
        ...card,
        foil,
        condition,
        quantity: qty,
        location_type: mode,
        location_name: finalLocationName,
        notes: notes.trim() || undefined,
      });
      notifyCollectionChanged();
      toast.success(`${card.name} added to ${finalLocationName}`);
      navigate("/");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to save card");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-6">
      {/* Header with card preview */}
      <div className="flex items-start gap-4">
        <button onClick={() => navigate(-1)} className="btn-ghost text-sm mt-1 shrink-0">
          ← Back
        </button>
        {card.image_uri_normal && (
          <img
            src={card.image_uri_normal}
            alt={card.name}
            className="w-20 rounded-lg border border-white/10 shrink-0"
          />
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-mtg-gold">{card.name}</h1>
          <div className="text-sm text-mtg-muted">{card.set_name} · #{card.collector_number}</div>
          {card.artist && <div className="text-sm text-mtg-muted">by {card.artist}</div>}
          <div className="text-sm text-mtg-muted mt-1">{card.type_line}</div>
        </div>
      </div>

      <div className="card-surface space-y-5">
        <h2 className="font-semibold text-mtg-text">Where is this card located?</h2>

        {/* Storage vs Deck toggle */}
        <div className="flex gap-2">
          <button
            onClick={() => { setMode("storage"); setLocationName(""); }}
            className={`flex-1 py-2 rounded-lg font-semibold text-sm transition-colors ${
              mode === "storage" ? "bg-mtg-accent text-white" : "bg-mtg-card text-mtg-muted hover:text-mtg-text"
            }`}
          >
            Storage
          </button>
          <button
            onClick={() => { setMode("deck"); setLocationName(""); }}
            className={`flex-1 py-2 rounded-lg font-semibold text-sm transition-colors ${
              mode === "deck" ? "bg-mtg-accent text-white" : "bg-mtg-card text-mtg-muted hover:text-mtg-text"
            }`}
          >
            Deck
          </button>
        </div>

        {/* Storage location picker */}
        {mode === "storage" && (
          <div className="space-y-3">
            <select
              className="input"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
            >
              <option value="">Select storage location...</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.name}>
                  {loc.name} ({loc.location_type})
                </option>
              ))}
              <option value="__new__">+ Create new location</option>
            </select>
            {locationName === "__new__" && (
              <div className="space-y-2 pl-2 border-l-2 border-mtg-accent/40">
                <input
                  className="input"
                  placeholder="Location name (e.g. Red Binder)"
                  value={newLocationName}
                  onChange={(e) => setNewLocationName(e.target.value)}
                />
                <select
                  className="input"
                  value={newLocationType}
                  onChange={(e) => setNewLocationType(e.target.value)}
                >
                  <option value="binder">Binder</option>
                  <option value="box">Box</option>
                  <option value="other">Other</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* Deck picker */}
        {mode === "deck" && (
          <div className="space-y-3">
            <select
              className="input"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
            >
              <option value="">Select deck...</option>
              {decks.map((deck) => (
                <option key={deck.id} value={deck.name}>
                  {deck.name}{deck.format ? ` (${deck.format})` : ""}
                </option>
              ))}
              <option value="__new__">+ Create new deck</option>
            </select>
            {locationName === "__new__" && (
              <div className="space-y-2 pl-2 border-l-2 border-mtg-accent/40">
                <input
                  className="input"
                  placeholder="Deck name"
                  value={newDeckName}
                  onChange={(e) => setNewDeckName(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="Format (optional — commander, modern, etc.)"
                  value={newDeckFormat}
                  onChange={(e) => setNewDeckFormat(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-mtg-muted">Deck color</span>
                  <DeckColorPicker
                    value={newDeckColor ?? nextDeckColor(decks)}
                    onChange={setNewDeckColor}
                    usedColors={decks.map((d) => d.color)}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Card details */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-mtg-muted block mb-1">Condition</label>
            <select
              className="input"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
            >
              {CONDITIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-mtg-muted block mb-1">Quantity</label>
            <QuantityInput value={quantity} onChange={setQuantity} />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <input
            id="foil"
            type="checkbox"
            className="w-4 h-4 accent-mtg-accent"
            checked={foil}
            onChange={(e) => setFoil(e.target.checked)}
          />
          <label htmlFor="foil" className="text-sm text-mtg-text cursor-pointer">
            Foil
          </label>
        </div>

        <div>
          <label className="text-xs text-mtg-muted block mb-1">Notes (optional)</label>
          <textarea
            className="input resize-none h-20"
            placeholder="Any notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {/* Action buttons */}
        <div className="flex gap-3 pt-2">
          <button onClick={() => navigate(-1)} className="btn-ghost flex-1">
            Go Back
          </button>
          <button onClick={handleSave} disabled={saving} className="btn-primary flex-1">
            {saving ? "Saving..." : "Save Card"}
          </button>
        </div>
      </div>
    </div>
  );
}
