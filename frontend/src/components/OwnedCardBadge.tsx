import { useState } from "react";
import { deleteCard, moveCard, updateCard } from "../api/local";
import type { OwnedCard } from "../types/api";
import toast from "react-hot-toast";
import { notifyCollectionChanged } from "../events";
import { printLabels } from "../utils/printLabels";
import QuantityInput, { parseQuantity } from "./QuantityInput";
import MoveToPicker, { type MoveTarget } from "./MoveToPicker";

interface Props {
  card: OwnedCard;
  onRemoved?: (id: number) => void;
  onUpdated?: (card: OwnedCard) => void;
  /** A new entry was created elsewhere (e.g. part of a stack moved). */
  onAdded?: (card: OwnedCard, afterId: number) => void;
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

export default function OwnedCardBadge({ card, onRemoved, onUpdated, onAdded }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [qty, setQty] = useState(String(card.quantity));
  const [saving, setSaving] = useState(false);
  const [face, setFace] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const images = faceImages(card);
  const image = images[face] ?? images[0];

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

  const handleDelete = async () => {
    if (!confirm(`Remove ${card.name} from ${card.location_name}?`)) return;
    try {
      await deleteCard(card.id);
      onRemoved?.(card.id);
      notifyCollectionChanged();
      toast.success(`${card.name} removed`);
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
    <div className="card-surface border-l-4 border-mtg-gold/60">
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
              Remove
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-mtg-muted">{label}: </span>
      <span className="text-mtg-text">{value}</span>
    </div>
  );
}
