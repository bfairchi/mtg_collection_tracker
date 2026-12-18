import { DECK_COLORS } from "../utils/deckColors";

interface Props {
  value: string;
  onChange: (color: string) => void;
  disabled?: boolean;
  /** Colors other decks already use: shown dimmed so a distinct one is easy to pick. */
  usedColors?: string[];
}

/** Row of preset swatches plus a custom color well. */
export default function DeckColorPicker({ value, onChange, disabled, usedColors = [] }: Props) {
  const used = new Set(usedColors.map((c) => c.toLowerCase()));
  const isCustom = !DECK_COLORS.includes(value.toLowerCase());
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Deck color">
      {DECK_COLORS.map((c) => {
        const selected = value.toLowerCase() === c;
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`Color ${c}${used.has(c) ? " (used by another deck)" : ""}`}
            title={used.has(c) ? "Used by another deck" : c}
            disabled={disabled}
            onClick={() => onChange(c)}
            className={`w-6 h-6 rounded-full transition ${
              selected ? "ring-2 ring-offset-2 ring-offset-mtg-surface ring-white" : "hover:scale-110"
            } ${used.has(c) && !selected ? "opacity-35" : ""}`}
            style={{ backgroundColor: c }}
          />
        );
      })}
      <label
        title="Custom color"
        className={`relative w-6 h-6 rounded-full overflow-hidden cursor-pointer border border-white/30 ${
          isCustom ? "ring-2 ring-offset-2 ring-offset-mtg-surface ring-white" : ""
        }`}
        style={{ background: isCustom ? value : "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="absolute inset-0 opacity-0 cursor-pointer"
          aria-label="Custom deck color"
        />
      </label>
    </div>
  );
}
