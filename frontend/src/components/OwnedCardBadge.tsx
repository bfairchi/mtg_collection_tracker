import { useState } from "react";
import { addToDeckList, deleteCard, moveCard, removeCardFromDeck, removeFromDeckList, updateCard } from "../api/local";
import type { Deck, OwnedCard } from "../types/api";
import toast from "react-hot-toast";
import { notifyCollectionChanged, notifyDecksChanged } from "../events";
import { useDeckInfo } from "../hooks/useDeckInfo";
import { printLabels } from "../utils/printLabels";
import QuantityInput, { parseQuantity } from "./QuantityInput";
import MoveToPicker, { type MoveTarget } from "./MoveToPicker";

const DECK_PREFIX = "Deck: ";

interface Props {
  card: OwnedCard;
  onRemoved?: (id: number) => void;
  onUpdated?: (card: OwnedCard) => void;
  /** A new entry was created elsewhere (e.g. part of a stack moved). */
  onAdded?: (card: OwnedCard, afterId: number) => void;
  /** Shown inside this deck's view: Remove takes the card out of the deck instead of deleting it. */
  deck?: Deck;
}

/** Full-card image URLs for each face (two for double-faced cards). */
function faceImages(card: OwnedCard): { normal: string; large: string }[] {
  try {
    const faces: { image_uris?: Record<string, string> }[] = card.card_faces ? JSON.parse(card.card_faces) : [];
    const perFace = faces
      .filter((f) => f.image_uris?.normal)
      .map((f) => ({ normal: f.image_uris!.normal, large: f.image_uris!.large ?? f.image_uris!.normal }));
    if (perFace.length > 1) return perFace;
  } catch {
    /* fall through to single image */
  }
  const normal = card.image_uri_normal ?? card.image_uri_large;
  return normal ? [{ normal, large: card.image_uri_large ?? normal }] : [];
}

export default function OwnedCardBadge({ card, onRemoved, onUpdated, onAdded, deck }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [qty, setQty] = useState(String(card.quantity));
  const [saving, setSaving] = useState(false);
  const [face, setFace] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const images = faceImages(card);
  const image = images[face] ?? images[0];

  // --- Decks: where this copy is, and every deck list the card is on ---
  const deckInfo = useDeckInfo();
  const currentDeck = card.location_name.startsWith(DECK_PREFIX)
    ? deckInfo.byName.get(card.location_name.slice(DECK_PREFIX.length))
    : undefined;
  // Deck lists are per printing, so another art of this card can belong to other decks
  const membership = deckInfo.memberships[card.scryfall_id];
  const listedDecks = (membership?.deck_ids ?? [])
    .map((id) => deckInfo.byId.get(id))
    .filter((d): d is Deck => !!d && d.id !== currentDeck?.id)
    .sort((a, b) => a.name.localeCompare(b.name));
  const allDecks = currentDeck ? [currentDeck, ...listedDecks] : listedDecks;
  const ownedCopies = membership?.owned ?? card.quantity;
  const shortBy = allDecks.length - ownedCopies; // >0: more decks use this printing than copies owned
  const addableDecks = deckInfo.decks.filter((d) => !allDecks.some((a) => a.id === d.id));

  // With spare copies, adding to another deck asks: move a copy there, or share this one?
  const [pendingDeck, setPendingDeck] = useState<Deck | null>(null);
  const hasSpare = card.quantity > 1;
  const deckTarget = (d: Deck): MoveTarget => ({ location_type: "deck", location_name: `${DECK_PREFIX}${d.name}` });

  const chooseDeckToAdd = (deckId: number) => {
    const d = deckInfo.byId.get(deckId);
    if (!d) return;
    if (hasSpare) setPendingDeck(d);
    else handleAddToList(deckId);
  };

  const handleAddToList = async (deckId: number) => {
    setPendingDeck(null);
    const deck = deckInfo.byId.get(deckId);
    try {
      await addToDeckList(deckId, card.scryfall_id, card.oracle_id, card.name);
      notifyDecksChanged();
      toast.success(`${card.name} added to ${deck?.name ?? "deck"} list`);
    } catch {
      toast.error("Failed to add to deck list");
    }
  };

  const handleRemoveFromList = async (deck: Deck) => {
    try {
      await removeFromDeckList(deck.id, card.scryfall_id);
      notifyDecksChanged();
      toast.success(`${card.name} removed from ${deck.name} list`);
    } catch {
      toast.error("Failed to remove from deck list");
    }
  };

  const handleQtyUpdate = async () => {
    const newQty = parseQuantity(qty);
    if (newQty === null) {
      toast.error("Enter a quantity");
      return;
    }
    setSaving(true);
    try {
      const updated = await updateCard(card.id, { quantity: newQty });
      onUpdated?.(updated);
      notifyCollectionChanged();
      toast.success("Quantity updated");
    } catch {
      toast.error("Failed to update quantity");
      setQty(String(card.quantity));
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (target: MoveTarget, count: number) => {
    setSaving(true);
    try {
      const { source, destination, destination_created } = await moveCard(card.id, target, count);
      if (destination.id === card.id) {
        onUpdated?.(destination); // whole entry relocated
      } else {
        if (source) onUpdated?.(source);
        else onRemoved?.(card.id);
        if (destination_created) onAdded?.(destination, card.id);
        else onUpdated?.(destination); // merged into an entry already there
      }
      if (source) setQty(String(source.quantity));
      notifyCollectionChanged();
      toast.success(`Moved ${count} × ${card.name} to ${target.location_name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to move card");
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveFromDeck = async (fromDeck: Deck) => {
    const storedHere = card.location_name === `${DECK_PREFIX}${fromDeck.name}`;
    const what = `${card.quantity > 1 && storedHere ? `${card.quantity} × ` : ""}${card.name}`;
    const question = storedHere
      ? `Take ${what} out of ${fromDeck.name}? It goes back into your collection (Unsorted).`
      : `Take ${card.name} off the ${fromDeck.name} list? The copy stays in ${card.location_name}.`;
    if (!confirm(question)) return;
    try {
      const { moved_to } = await removeCardFromDeck(fromDeck.id, card.id);
      onRemoved?.(card.id);
      notifyCollectionChanged();
      notifyDecksChanged();
      toast.success(moved_to ? `${card.name} moved to ${moved_to}` : `${card.name} removed from ${fromDeck.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove from deck");
    }
  };

  const handleDelete = async () => {
    if (deck) return handleRemoveFromDeck(deck);
    const what = `${card.quantity > 1 ? `${card.quantity} × ` : ""}${card.name}`;
    if (!confirm(`Delete ${what} (${card.location_name}) from your collection? This can't be undone.`)) return;
    try {
      await deleteCard(card.id);
      onRemoved?.(card.id);
      notifyCollectionChanged();
      notifyDecksChanged();
      toast.success(`${card.name} deleted`);
    } catch {
      toast.error("Failed to remove card");
    }
  };

  const conditionColor: Record<string, string> = {
    NM: "text-green-400",
    LP: "text-yellow-400",
    MP: "text-orange-400",
    HP: "text-red-400",
    DMG: "text-red-600",
  };

  return (
    <div
      className={`card-surface ${
        allDecks.length > 1 ? "border-[3px]" : currentDeck ? "border-2 border-l-[6px]" : "border-l-4 border-mtg-gold/60"
      }`}
      style={borderStyle(currentDeck, allDecks)}
      title={allDecks.length > 0 ? `In deck${allDecks.length > 1 ? "s" : ""}: ${allDecks.map((d) => d.name).join(", ")}` : undefined}
    >
      <button
        className="w-full text-left flex items-center gap-4"
        onClick={() => setExpanded((e) => !e)}
      >
        {card.image_uri_art_crop && (
          <img
            src={card.image_uri_art_crop}
            alt={card.name}
            className="w-14 h-10 object-cover rounded shrink-0"
          />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold truncate">{card.name}</span>
            {card.foil && (
              <span className="text-xs bg-mtg-gold/20 text-mtg-gold px-1.5 py-0.5 rounded">Foil</span>
            )}
            {printLabels(card).map((l) => (
              <span key={l} className="text-xs bg-mtg-accent/20 text-mtg-accent px-1.5 py-0.5 rounded shrink-0">
                {l}
              </span>
            ))}
            {allDecks.length > 0 && (
              <span className="flex items-center gap-1 shrink-0" aria-label={`In decks: ${allDecks.map((d) => d.name).join(", ")}`}>
                {allDecks.map((d) => (
                  <span key={d.id} title={d.name} className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                ))}
              </span>
            )}
            {shortBy > 0 && (
              <span
                className="text-xs bg-yellow-500/20 text-yellow-300 px-1.5 py-0.5 rounded shrink-0"
                title={`Used in ${allDecks.length} decks but you own ${ownedCopies}`}
              >
                Shared: {allDecks.length} decks / {ownedCopies} owned
              </span>
            )}
          </div>
          <div className="text-sm text-mtg-muted truncate">
            {card.location_name} · Qty: {card.quantity}
            {" · "}
            <span className={conditionColor[card.condition] ?? "text-mtg-muted"}>
              {card.condition}
            </span>
          </div>
        </div>
        <div className="text-xs text-mtg-muted shrink-0 text-right">
          {card.set_name}
          <div>#{card.collector_number}</div>
        </div>
        <span className="text-mtg-muted text-xs ml-2">{expanded ? "▲" : "▼"}</span>
      </button>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-mtg-muted w-28 shrink-0">Currently in</span>
            {currentDeck && <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: currentDeck.color }} />}
            <span className="font-semibold text-mtg-text truncate">{card.location_name}</span>
          </div>
          {listedDecks.map((d) => (
            <div key={d.id} className="flex items-center gap-2">
              <span className="text-mtg-muted w-28 shrink-0">Also in deck</span>
              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
              <span className="text-mtg-text truncate">{d.name}</span>
              <button
                onClick={() => handleRemoveFromList(d)}
                className="ml-auto text-xs text-mtg-muted hover:text-mtg-accent"
                title={`Take ${card.name} off the ${d.name} list`}
              >
                Remove from list
              </button>
              {hasSpare && (
                <button
                  onClick={() => handleMove(deckTarget(d), 1)}
                  disabled={saving}
                  className="text-xs text-mtg-accent hover:underline disabled:opacity-40"
                  title={`This entry has ${card.quantity} copies: put one in ${d.name}`}
                >
                  Move 1 copy there
                </button>
              )}
            </div>
          ))}
          {addableDecks.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="w-28 shrink-0" />
              <select
                className="input text-xs py-1 w-auto"
                value=""
                onChange={(e) => e.target.value && chooseDeckToAdd(Number(e.target.value))}
                disabled={saving}
              >
                <option value="">+ Add to another deck list...</option>
                {addableDecks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {pendingDeck && (
            <div className="flex flex-wrap items-center gap-2 rounded border border-white/10 bg-white/5 px-2 py-1.5 text-xs">
              <span className="text-mtg-text">
                You have {card.quantity} copies here. Does {pendingDeck.name} get its own copy?
              </span>
              <button
                onClick={() => {
                  const d = pendingDeck;
                  setPendingDeck(null);
                  handleMove(deckTarget(d), 1);
                }}
                disabled={saving}
                className="btn-primary text-xs py-1 px-2"
              >
                Move 1 copy to {pendingDeck.name}
              </button>
              <button onClick={() => handleAddToList(pendingDeck.id)} disabled={saving} className="btn-secondary text-xs py-1 px-2">
                Share this copy
              </button>
              <button onClick={() => setPendingDeck(null)} className="text-mtg-muted hover:text-mtg-text">
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {expanded && (
        <div className="mt-3 pt-3 border-t border-white/10 flex flex-col sm:flex-row gap-4">
          {image && (
            <div className="shrink-0 flex flex-col items-center gap-2 sm:w-64">
              <button type="button" onClick={() => setZoomed(true)} className="block" title="Click to enlarge">
                <img
                  src={image.normal}
                  alt={card.name}
                  className="w-64 max-w-full rounded-[4.75%] shadow-lg hover:ring-2 hover:ring-mtg-accent transition"
                />
              </button>
              {images.length > 1 && (
                <button type="button" onClick={() => setFace((f) => (f + 1) % images.length)} className="btn-ghost text-xs py-1 px-3">
                  ⟲ Flip ({face === 0 ? "front" : "back"})
                </button>
              )}
            </div>
          )}
          <div className="flex-1 min-w-0 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-sm">
            {card.mana_cost && <Row label="Mana Cost" value={card.mana_cost} />}
            {card.type_line && <Row label="Type" value={card.type_line} />}
            {card.rarity && <Row label="Rarity" value={card.rarity} />}
            {card.artist && <Row label="Artist" value={card.artist} />}
            {card.price_usd && <Row label="Price (USD)" value={`$${card.price_usd}`} />}
            {card.price_usd_foil && <Row label="Foil Price" value={`$${card.price_usd_foil}`} />}
          </div>

          {card.oracle_text && (
            <p className="text-sm text-mtg-muted italic border-t border-white/10 pt-2">
              {card.oracle_text}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <label className="text-xs text-mtg-muted">Qty:</label>
            <QuantityInput
              value={qty}
              onChange={setQty}
              onEnter={handleQtyUpdate}
              className="input w-20 text-sm py-1"
              disabled={saving}
            />
            <button
              onClick={handleQtyUpdate}
              disabled={saving || qty === String(card.quantity)}
              className="btn-secondary text-xs py-1 px-3"
            >
              Update
            </button>
            <MoveToPicker
              currentLocationName={card.location_name}
              maxQuantity={card.quantity}
              disabled={saving}
              onSelect={handleMove}
            />
            <button onClick={handleDelete} className="ml-auto text-xs text-mtg-accent hover:text-red-400 transition-colors">
              {deck ? "Remove from deck" : "Delete"}
            </button>
          </div>
          </div>
        </div>
      )}

      {zoomed && image && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setZoomed(false)}
        >
          <img src={image.large} alt={card.name} className="max-h-[90vh] max-w-full rounded-[4.75%] shadow-2xl" />
        </div>
      )}
    </div>
  );
}

// Same as tailwind's mtg-surface: fills the inside so only the border shows the gradient
const SURFACE = "#16213e";

/**
 * One deck: a solid border in its color.
 * Two decks: the first (the deck holding the copy) wraps the left side and runs
 * 75% across the top; the second wraps the right side and runs 75% across the
 * bottom. Where they meet, the colors blend over a short gradient.
 * Three or more: soft bands around the border, one per deck.
 */
function borderStyle(currentDeck: Deck | undefined, decks: Deck[]): React.CSSProperties | undefined {
  const fill = `linear-gradient(${SURFACE}, ${SURFACE}) padding-box`;
  if (decks.length === 2) {
    const [a, b] = decks.map((d) => d.color);
    return {
      borderColor: "transparent",
      background: [
        fill,
        // Top half: first color to ~75%, blending into the second
        `linear-gradient(90deg, ${a} 0 65%, ${b} 85% 100%) top / 100% 51% no-repeat border-box`,
        // Bottom half: second color from ~25%, so it covers 75% of the bottom edge
        `linear-gradient(90deg, ${a} 0 15%, ${b} 35% 100%) bottom / 100% 51% no-repeat border-box`,
      ].join(", "),
    };
  }
  if (decks.length > 2) {
    const step = 100 / decks.length;
    const blend = step * 0.2; // soft edge between neighbouring colors
    const stops = decks
      .map((d, i) => `${d.color} ${i === 0 ? 0 : i * step + blend}% ${i === decks.length - 1 ? 100 : (i + 1) * step - blend}%`)
      .join(", ");
    return {
      borderColor: "transparent",
      background: `${fill}, linear-gradient(90deg, ${stops}) border-box`,
    };
  }
  return currentDeck ? { borderColor: currentDeck.color } : undefined;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-mtg-muted">{label}: </span>
      <span className="text-mtg-text">{value}</span>
    </div>
  );
}
