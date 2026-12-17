import { useEffect, useState } from "react";
import { getCollectionValue, type CollectionValue as Value } from "../api/local";
import { COLLECTION_CHANGED } from "../events";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Running total of the collection's USD value, shown in the nav bar. */
export default function CollectionValue() {
  const [value, setValue] = useState<Value | null>(null);

  useEffect(() => {
    const load = () => getCollectionValue().then(setValue).catch(() => {});
    load();
    window.addEventListener(COLLECTION_CHANGED, load);
    return () => window.removeEventListener(COLLECTION_CHANGED, load);
  }, []);

  if (!value) return null;

  const title =
    `${value.card_count} cards` +
    (value.unpriced_count ? ` · ${value.unpriced_count} without a price (not counted)` : "") +
    " · Scryfall/TCGplayer prices as of when each card was added";

  return (
    <div className="text-right leading-tight" title={title}>
      <div className="text-[10px] uppercase tracking-wider text-mtg-muted">Collection value</div>
      <div className="text-mtg-gold font-semibold tabular-nums">{usd.format(value.total_usd)}</div>
    </div>
  );
}
