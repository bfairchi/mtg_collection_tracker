import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { getDecks, importDeck, type ImportLine, type ImportResult } from "../api/local";
import type { Deck } from "../types/api";
import { notifyCollectionImported } from "../events";


const PLACEHOLDER = `4 Lightning Bolt (2X2) 117 *F*
1 Fire // Ice
20 Mountain

SIDEBOARD:
1 Pyroblast (ICE) 213`;

interface Props {
  onClose: () => void;
}

export default function ImportModal({ onClose }: Props) {
  const [text, setText] = useState("");
  const [deckName, setDeckName] = useState("");
  const [decks, setDecks] = useState<Deck[]>([]);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [showMatched, setShowMatched] = useState(false);

  useEffect(() => {
    getDecks().then(setDecks).catch(() => {});
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const canCheck = text.trim() !== "" && deckName.trim() !== "" && !busy;

  const check = async () => {
    setBusy(true);
    try {
      setPreview(await importDeck(text, deckName.trim(), true));
      setShowMatched(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not check the list");
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    setBusy(true);
    try {
      const result = await importDeck(text, deckName.trim(), false);
      toast.success(`Imported ${result.total_cards} cards into "${result.deck_name}"`);
      notifyCollectionImported();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  const problems = preview?.lines.filter((l) => l.status !== "ok") ?? [];
  const matched = preview?.lines.filter((l) => l.status === "ok") ?? [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-4 overflow-y-auto"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div className="card-surface w-full max-w-2xl mt-12 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-mtg-gold">Import cards</h2>
          <button onClick={onClose} disabled={busy} className="text-mtg-muted hover:text-mtg-text text-xl leading-none">
            ×
          </button>
        </div>

        {!preview ? (
          <>
            <div className="space-y-1">
              <label className="text-sm text-mtg-muted">
                Card list: one per line, <span className="font-mono">qty Name (SET) number</span>, <span className="font-mono">*F*</span> for foil
              </label>
              <textarea
                className="input font-mono text-sm h-72 resize-y"
                placeholder={PLACEHOLDER}
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoFocus
                disabled={busy}
              />
              <p className="text-xs text-mtg-muted">Cards under SIDEBOARD: / MAYBEBOARD: are skipped.</p>
            </div>

            <div className="space-y-1">
              <label className="text-sm text-mtg-muted">Deck name</label>
              <input
                className="input text-sm"
                list="import-deck-names"
                placeholder="New or existing deck, e.g. Mono-Red Burn"
                value={deckName}
                onChange={(e) => setDeckName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && canCheck && check()}
                disabled={busy}
              />
              <datalist id="import-deck-names">
                {decks.map((d) => (
                  <option key={d.id} value={d.name} />
                ))}
              </datalist>
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={onClose} disabled={busy} className="btn-ghost text-sm">
                Cancel
              </button>
              <button onClick={check} disabled={!canCheck} className="btn-primary text-sm disabled:opacity-40">
                {busy ? "Checking..." : "Check list"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="text-sm space-y-1">
              <p className="text-mtg-text">
                <span className="font-semibold">{preview.total_cards}</span> cards ready for deck{" "}
                <span className="font-semibold text-mtg-gold">{preview.deck_name}</span>
                {!preview.deck_exists && <span className="text-mtg-muted"> (new deck)</span>}
              </p>
              <p className="text-mtg-muted">
                {preview.ok} exact · {preview.fallback} substituted · {preview.not_found} not found
                {preview.skipped_sideboard > 0 && ` · ${preview.skipped_sideboard} sideboard skipped`}
              </p>
            </div>

            {preview.existing_entries > 0 && (
              <div className="rounded-lg border border-mtg-accent/50 bg-mtg-accent/10 p-3 text-sm text-mtg-text">
                "{preview.deck_name}" already holds {preview.existing_cards} card
                {preview.existing_cards !== 1 ? "s" : ""}. Importing <strong>replaces</strong> them: those entries are
                removed from your collection and the deck will match this list exactly.
              </div>
            )}

            {(problems.length > 0 || preview.unreadable.length > 0) && (
              <div className="space-y-1">
                <h3 className="text-xs uppercase tracking-wider text-mtg-muted">Needs a look</h3>
                <div className="max-h-56 overflow-y-auto space-y-1">
                  {preview.unreadable.map((u) => (
                    <ProblemRow key={`u${u.line_no}`} tone="bad" raw={u.line} message={`${u.message} (skipped)`} />
                  ))}
                  {problems.map((l) => (
                    <ProblemRow
                      key={l.line_no}
                      tone={l.status === "not_found" ? "bad" : "warn"}
                      raw={l.raw}
                      message={l.status === "not_found" ? `${l.message} (skipped)` : l.message}
                    />
                  ))}
                </div>
              </div>
            )}

            <div>
              <button onClick={() => setShowMatched((s) => !s)} className="text-xs text-mtg-muted hover:text-mtg-text">
                {showMatched ? "▲" : "▼"} {matched.length} exact match{matched.length !== 1 ? "es" : ""}
              </button>
              {showMatched && (
                <div className="mt-2 max-h-64 overflow-y-auto space-y-1">
                  {matched.map((l) => (
                    <MatchRow key={l.line_no} line={l} />
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setPreview(null)} disabled={busy} className="btn-ghost text-sm">
                ← Edit list
              </button>
              <button
                onClick={confirmImport}
                disabled={busy || preview.total_cards === 0}
                className="btn-primary text-sm disabled:opacity-40"
              >
                {busy ? "Importing..." : `Import ${preview.total_cards} cards`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ProblemRow({ tone, raw, message }: { tone: "warn" | "bad"; raw: string; message: string }) {
  return (
    <div className={`rounded px-2 py-1 text-xs border-l-2 ${tone === "bad" ? "border-red-500 bg-red-500/10" : "border-yellow-400 bg-yellow-400/10"}`}>
      <div className="font-mono text-mtg-text truncate">{raw}</div>
      <div className="text-mtg-muted">{message}</div>
    </div>
  );
}

function MatchRow({ line }: { line: ImportLine }) {
  const m = line.match!;
  return (
    <div className="flex items-center gap-2 text-xs">
      {m.image && <img src={m.image} alt="" className="w-6 h-8 object-cover rounded" loading="lazy" />}
      <span className="text-mtg-muted w-6 text-right">{line.qty}×</span>
      <span className="text-mtg-text truncate flex-1">{m.name}</span>
      {line.foil && <span className="text-mtg-gold">Foil</span>}
      <span className="text-mtg-muted shrink-0">
        {m.set} #{m.collector_number}
      </span>
    </div>
  );
}
