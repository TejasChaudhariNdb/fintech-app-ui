/** Short reading of an amount typed into a field: ₹10K, ₹20 L, ₹1.5 Cr. Hidden below ₹1,000. */
export function formatAmountHint(value: unknown): string | null {
  const n = Number(String(value ?? "").replace(/[,\s₹]/g, ""));
  if (!Number.isFinite(n) || Math.abs(n) < 1000) return null;
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const fmt = (x: number, d: number) => x.toFixed(d).replace(/\.?0+$/, "");
  // Thresholds sit where rounding would show "100K" or "100 L", so those read as 1 L / 1 Cr.
  if (a >= 9_999_500) return `${sign}₹${fmt(a / 1e7, 2)} Cr`;
  if (a >= 99_950) return `${sign}₹${fmt(a / 1e5, 2)} L`;
  return `${sign}₹${fmt(a / 1e3, 1)}K`;
}

export default function AmountHint({ value, className = "" }: { value: unknown; className?: string }) {
  const text = formatAmountHint(value);
  if (!text) return null;
  return (
    // A block span, not <p>, so it is also valid inside a <label>.
    <span className={`mt-1 ml-1 block text-xs font-medium tabular-nums text-neutral-500 dark:text-neutral-400 ${className}`}>
      {text}
    </span>
  );
}
