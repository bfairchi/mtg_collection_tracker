import toast from "react-hot-toast";
import { DECK_COLORS, colorTaken } from "../utils/deckColors";

interface Props {
  value: string;
  onChange: (color: string) => void;
  disabled?: boolean;
  /** Colors other decks use. They can't be picked: every deck has its own color. */
  usedColors?: string[];
}

/** Row of preset swatches plus a custom color well. Colors of other decks are unavailable. */
export default function DeckColorPicker({ value, onChange, disabled, usedColors = [] }: Props) {
  const isCustom = !DECK_COLORS.includes(value.toLowerCase());
  const pickCustom = (color: string) => {
    if (colorTaken(color, usedColors)) {
      toast.error("Another deck already uses that color", { id: "deck-color-taken" });
      return;
    }
    onChange(color);
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Deck color">
      {DECK_COLORS.map((c) => {
        const selected = value.toLowerCase() === c;
        const taken = !selected && colorTaken(c, usedColors);
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`Color ${c}${taken ? " (used by another deck)" : ""}`}
            title={taken ? "Used by another deck" : c}
            disabled={disabled || taken}
            onClick={() => onChange(c)}
            className={`relative w-6 h-6 rounded-full transition ${
              selected ? "ring-2 ring-offset-2 ring-offset-mtg-surface ring-white" : taken ? "cursor-not-allowed" : "hover:scale-110"
            } ${taken ? "opacity-25" : ""}`}
            style={{ backgroundColor: c }}
          >
            {taken && (
              <span aria-hidden className="absolute inset-0 flex items-center justify-center text-white text-xs font-bold">
                ✕
              </span>
            )}
          </button>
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
          onChange={(e) => pickCustom(e.target.value)}
          disabled={disabled}
          className="absolute inset-0 opacity-0 cursor-pointer"
          aria-label="Custom deck color"
        />
      </label>
    </div>
  );
}
