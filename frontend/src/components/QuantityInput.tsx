interface Props {
  /** Raw field text: digits only, may be "" while the user is editing. */
  value: string;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
  onEnter?: () => void;
}

/** Positive whole numbers only. "" means "not entered yet". */
export function parseQuantity(value: string): number | null {
  const n = parseInt(value, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Quantity field that lets the user clear it, accepts digits only (no 0,
 * no leading zeros), and selects its contents on focus so typing replaces
 * the current number instead of appending to it.
 */
export default function QuantityInput({ value, onChange, className = "input", disabled, onEnter }: Props) {
  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      className={className}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").replace(/^0+/, ""))}
      // Defer so a mouse click doesn't immediately collapse the selection
      onFocus={(e) => {
        const el = e.currentTarget;
        requestAnimationFrame(() => el.select());
      }}
      onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
    />
  );
}
