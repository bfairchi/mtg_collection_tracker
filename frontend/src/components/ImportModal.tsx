import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  getDecks,
  importDeck,
  type AlreadyOwned,
  type CopyChoice,
  type ImportLine,
  type ImportResult,
} from "../api/local";
import type { Deck } from "../types/api";
import { notifyCollectionImported, notifyDecksChanged } from "../events";
import DeckColorPicker from "./DeckColorPicker";
import { nextDeckColor } from "../utils/deckColors";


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
  const [newDeckColor, setNewDeckColor] = useState<string | null>(null);
  // oracle_id -> answer for cards already owned elsewhere
  const [copyChoices, setCopyChoices] = useState<Record<string, CopyChoice>>({});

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
      setCopyChoices({});
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not check the list");
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    setBusy(true);
    try {
      const color = preview && !preview.deck_exists ? newDeckColor ?? nextDeckColor(decks) : undefined;
      const result = await importDeck(text, deckName.trim(), false, color, copyChoices);
      notifyDecksChanged();
      const shared = result.shared_cards ?? 0;
      toast.success(
        `Imported "${result.deck_name}": ${result.copies_added ?? result.total_cards} new card${
          result.copies_added === 1 ? "" : "s"
        }${shared ? `, ${shared} shared with other decks` : ""}`
      );
      notifyCollectionImported();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  const alreadyOwned = preview?.already_owned ?? [];
  const unanswered = alreadyOwned.filter((c) => !copyChoices[c.oracle_id]).length;
  // "All shared" shares the printing the list asks for if you own it, else the first art you own
  const answerAll = (kind: "new" | "shared") =>
    setCopyChoices(
      Object.fromEntries(
        alreadyOwned.map((c) => [c.oracle_id, kind === "new" ? "new" : { shared: c.owned_printings[0].scryfall_id }])
      )
    );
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
              {!preview.deck_exists && (
                <div className="flex flex-wrap items-center gap-3 py-1">
                  <span className="text-xs text-mtg-muted">Deck color</span>
                  <DeckColorPicker
                    value={newDeckColor ?? nextDeckColor(decks)}
                    onChange={setNewDeckColor}
                    usedColors={decks.map((d) => d.color)}
                    disabled={busy}
                  />
                </div>
              )}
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

            {alreadyOwned.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xs uppercase tracking-wider text-mtg-muted flex-1">
                    Already in your collection: new copy or shared copy?
                  </h3>
                  <button onClick={() => answerAll("new")} disabled={busy} className="btn-ghost text-xs py-1 px-2">
                    All new
                  </button>
                  <button onClick={() => answerAll("shared")} disabled={busy} className="btn-ghost text-xs py-1 px-2">
                    All shared
                  </button>
                </div>
                <p className="text-xs text-mtg-muted">
                  <strong className="text-mtg-text">New copy</strong>: you have another physical copy for this deck.{" "}
                  <strong className="text-mtg-text">Shared copy</strong>: a copy you already own moves between decks,
                  so that art is only added to this deck's list. If you own several arts, pick the one being shared.
                </p>
                <div className="max-h-72 overflow-y-auto space-y-1.5">
                  {alreadyOwned.map((c) => (
                    <CopyChoiceRow
                      key={c.oracle_id}
                      card={c}
                      choice={copyChoices[c.oracle_id]}
                      onChoose={(choice) => setCopyChoices((prev) => ({ ...prev, [c.oracle_id]: choice }))}
                      disabled={busy}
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
                disabled={busy || preview.total_cards === 0 || unanswered > 0}
                className="btn-primary text-sm disabled:opacity-40"
                title={unanswered > 0 ? "Answer new or shared for every card you already own" : undefined}
              >
                {busy
                  ? "Importing..."
                  : unanswered > 0
                  ? `Answer ${unanswered} more above`
                  : `Import ${preview.total_cards} cards`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function CopyChoiceRow({
  card,
  choice,
  onChoose,
  disabled,
}: {
  card: AlreadyOwned;
  choice?: CopyChoice;
  onChoose: (c: CopyChoice) => void;
  disabled: boolean;
}) {
  const isNew = choice === "new";
  const sharedId = choice && choice !== "new" ? choice.shared : null;
  const several = card.owned_printings.length > 1;
  const btn = (selected: boolean) =>
    `text-xs py-1 px-2.5 rounded transition-colors ${
      selected ? "bg-mtg-accent text-white" : "bg-mtg-card text-mtg-muted hover:text-mtg-text"
    }`;
  return (
    <div
      className={`rounded px-2 py-1.5 border-l-2 space-y-1.5 ${
        choice ? "border-mtg-accent/60 bg-white/5" : "border-yellow-400 bg-yellow-400/10"
      }`}
    >
      <div className="flex items-center gap-2">
        {card.image && <img src={card.image} alt="" className="w-6 h-8 object-cover rounded shrink-0" loading="lazy" />}
        <div className="flex-1 min-w-0 text-xs text-mtg-text">
          Is this a new copy of <strong>{card.name}</strong> or a shared copy?
          {card.qty_in_list > 1 && <span className="text-mtg-muted"> ({card.qty_in_list} in list)</span>}
        </div>
        <button type="button" onClick={() => onChoose("new")} disabled={disabled} aria-pressed={isNew} className={btn(isNew)}>
          New copy
        </button>
      </div>
      {/* One "share" option per art you own, so the right printing joins this deck */}
      <div className="pl-8 space-y-1">
        {card.owned_printings.map((p) => {
          const selected = sharedId === p.scryfall_id;
          return (
            <button
              key={p.scryfall_id}
              type="button"
              onClick={() => onChoose({ shared: p.scryfall_id })}
              disabled={disabled}
              aria-pressed={selected}
              className={`${btn(selected)} w-full text-left flex items-center gap-2`}
            >
              {several && p.image && <img src={p.image} alt="" className="w-5 h-7 object-cover rounded shrink-0" loading="lazy" />}
              <span className="shrink-0">{several ? "Share this art" : "Shared copy"}</span>
              <span className={`truncate ${selected ? "text-white/80" : "text-mtg-muted"}`}>
                {p.set} #{p.collector_number}
                {p.same_as_list && " (same art as list)"} ·{" "}
                {p.locations.map((l) => `${l.quantity} in ${l.location_name}`).join(", ")}
              </span>
            </button>
          );
        })}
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
