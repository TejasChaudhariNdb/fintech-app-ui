"use client";

// Shared pieces of the compact holdings tables (Stocks, Mutual Funds): column picker,
// sortable header, family-holder dots with a value popover, and the dot legend.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, SlidersHorizontal, XCircle } from "lucide-react";
import Link from "next/link";
import InfoPopover from "@/components/ui/InfoPopover";
import PrivacyMask from "@/components/ui/PrivacyMask";
import Select from "@/components/ui/Select";

// Same relation colours as the profile badges elsewhere; any other relation is pink.
const PROFILE_DOT: Record<string, string> = {
  SELF: "bg-blue-500",
  MOTHER: "bg-purple-500",
  FATHER: "bg-green-500",
  SPOUSE: "bg-orange-500",
  CHILD: "bg-yellow-500",
};
export const dotClass = (relation?: string) => PROFILE_DOT[(relation || "").toUpperCase()] ?? "bg-pink-500";

export type Holder = { id: number; name: string; relation?: string; value: number; qty?: number; qtyLabel?: string };

/** Hidden column keys, saved per device under `storageKey`. */
export function useHiddenColumns(storageKey: string) {
  const [hidden, setHidden] = useState<string[]>([]);
  useEffect(() => {
    try { setHidden(JSON.parse(localStorage.getItem(storageKey) || "[]")); } catch { /* bad value: show all */ }
  }, [storageKey]);
  const save = (next: string[]) => {
    setHidden(next);
    if (next.length) localStorage.setItem(storageKey, JSON.stringify(next));
    else localStorage.removeItem(storageKey);
  };
  const toggle = (key: string) => save(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key]);
  return { hidden, toggle, reset: () => save([]) };
}

export function ColumnPicker({ columns, hidden, onToggle, onReset }: {
  columns: { key: string; label: string }[];
  hidden: string[];
  onToggle: (key: string) => void;
  onReset: () => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <details ref={ref} className="relative ml-auto">
      <summary className="list-none cursor-pointer flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-white/5 border border-neutral-200 dark:border-transparent shadow-xs dark:shadow-none text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-white/10">
        <SlidersHorizontal size={13} /> Columns
        {hidden.length > 0 && (
          <span className="px-1.5 rounded-full bg-primary-600 text-white text-[10px] leading-4">{columns.length - hidden.length}/{columns.length}</span>
        )}
      </summary>
      <div className="absolute right-0 z-30 mt-1 w-48 p-2 rounded-xl bg-white dark:bg-surface border border-neutral-200 dark:border-white/10 shadow-lg space-y-0.5">
        <div className="flex items-center justify-between px-1.5 pb-1 mb-1 border-b border-neutral-100 dark:border-white/5">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-neutral-400">Show columns</span>
          {hidden.length > 0 && (
            <button type="button" onClick={onReset} className="text-[11px] font-bold text-primary-600 dark:text-primary-400">Show all</button>
          )}
        </div>
        {columns.map((c) => (
          <label key={c.key} className="flex items-center gap-2 px-1.5 py-1 rounded-md text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/5 cursor-pointer">
            <input type="checkbox" checked={!hidden.includes(c.key)} onChange={() => onToggle(c.key)} className="accent-primary-600" />
            {c.label}
          </label>
        ))}
      </div>
    </details>
  );
}

/** Header cell: click sorts, click again reverses. `ascending` = arrow points up. */
export function SortHeader({ label, active, ascending, onClick, sticky }: {
  label: string; active: boolean; ascending: boolean; onClick: () => void; sticky?: boolean;
}) {
  return (
    <th
      aria-sort={active ? (ascending ? "ascending" : "descending") : undefined}
      className={`px-3 py-2 font-semibold whitespace-nowrap border-b border-neutral-100 dark:border-white/5 ${sticky ? "text-left sticky left-0 bg-neutral-50 dark:bg-surface z-10" : "text-right"}`}>
      <button type="button" onClick={onClick} title="Sort (click again to reverse)"
        className={`group/sort inline-flex items-center gap-0.5 uppercase hover:text-neutral-700 dark:hover:text-neutral-200 ${active ? "text-primary-600 dark:text-primary-400" : ""}`}>
        {label}
        {active
          ? (ascending ? <ArrowUp size={11} /> : <ArrowDown size={11} />)
          : <ArrowUpDown size={11} className="opacity-0 group-hover/sort:opacity-60 transition-opacity" />}
      </button>
    </th>
  );
}

/** Legend for the holder dots; hidden when fewer than two family members appear. */
export function HoldersLegend({ holders }: { holders: { id: number; name: string; relation?: string }[] }) {
  if (holders.length < 2) return null;
  return (
    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-neutral-500 dark:text-neutral-400">
      {holders.map((h) => (
        <span key={`legend-${h.id}`} className="inline-flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${dotClass(h.relation)}`} />
          {h.name}
        </span>
      ))}
      <span className="hidden sm:inline text-neutral-400 dark:text-neutral-500">· tap dots for split</span>
    </div>
  );
}

/** One dot per holder; tap for a popover (bottom sheet on phones) with each member's value. */
export function HolderDots({ title, holders }: { title: string; holders: Holder[] }) {
  const [pos, setPos] = useState<{ top: number; bottom: number; left: number } | null>(null);
  useEffect(() => {
    if (!pos) return;
    const close = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest("[data-holders]"))) setPos(null);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    return () => { document.removeEventListener("mousedown", close); window.removeEventListener("scroll", close, true); };
  }, [pos]);
  if (!holders.length) return null;
  const total = holders.reduce((s, h) => s + (h.value || 0), 0);
  return (
    <>
      <button
        type="button"
        data-holders
        aria-label={`Held by ${holders.map((h) => h.name).join(", ")}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          setPos(pos ? null : { top: r.top, bottom: r.bottom, left: r.left });
        }}
        className="shrink-0 flex items-center gap-1 p-1 -m-1 rounded-full hover:bg-neutral-100 dark:hover:bg-white/10">
        {holders.map((h, i) => <span key={`dot-${h.id}-${i}`} className={`w-2 h-2 rounded-full ${dotClass(h.relation)}`} />)}
      </button>
      {/* Portal to <body>: an animated (transformed) parent would otherwise move a fixed popover */}
      {pos && createPortal(
        <>
          <div data-holders className="sm:hidden fixed inset-0 z-[60] bg-black/30" onClick={() => setPos(null)} />
          <div data-holders role="dialog" aria-label={`${title} holders`}
            style={window.innerWidth >= 640 ? {
              left: Math.max(8, Math.min(pos.left, window.innerWidth - 248)),
              ...(pos.bottom + 180 > window.innerHeight ? { bottom: window.innerHeight - pos.top + 6 } : { top: pos.bottom + 6 }),
            } : undefined}
            className="fixed z-[61] inset-x-0 bottom-0 sm:inset-x-auto sm:bottom-auto sm:w-60 p-4 sm:p-3 rounded-t-2xl sm:rounded-xl bg-white dark:bg-surface border border-neutral-200 dark:border-white/10 shadow-xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-[10px] uppercase tracking-wider font-semibold text-neutral-400 truncate">{title} · held by</p>
              <button type="button" onClick={() => setPos(null)} aria-label="Close"
                className="-m-1 p-1 rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 shrink-0">
                <XCircle size={14} />
              </button>
            </div>
            <div className="space-y-2 sm:space-y-1.5">
              {holders.map((h, i) => (
                <div key={`pop-${h.id}-${i}`} className="flex items-center gap-2 text-sm sm:text-xs">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass(h.relation)}`} />
                  <span className="flex-1 min-w-0">
                    <span className="block truncate text-neutral-700 dark:text-neutral-300">{h.name}</span>
                    {h.qty != null && h.qty > 0 && (
                      <span className="block text-[11px] sm:text-[10px] tabular-nums text-neutral-400">
                        <PrivacyMask>{h.qty.toLocaleString("en-IN", { maximumFractionDigits: 3 })}</PrivacyMask> {h.qtyLabel ?? "qty"}
                      </span>
                    )}
                  </span>
                  <span className="font-semibold tabular-nums text-neutral-900 dark:text-white">
                    <PrivacyMask>₹{Math.round(h.value).toLocaleString("en-IN")}</PrivacyMask>
                  </span>
                  <span className="w-9 text-right tabular-nums text-neutral-400">{total > 0 ? ((h.value / total) * 100).toFixed(0) : 0}%</span>
                </div>
              ))}
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

/** Sort field and direction in one pill. `ascending` is what the user sees (A→Z, Low→High). */
export function SortControl({ value, onChange, ascending, isText, onFlip, ariaLabel, children }: {
  value: string; onChange: (v: string) => void; ascending: boolean; isText: boolean;
  onFlip: () => void; ariaLabel: string; children: React.ReactNode;
}) {
  const label = isText ? (ascending ? "A→Z" : "Z→A") : (ascending ? "Low→High" : "High→Low");
  return (
    <div className="flex items-center shrink-0 bg-white dark:bg-white/5 border border-neutral-200 dark:border-transparent shadow-xs dark:shadow-none rounded-xl">
      <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}
        className="pl-3 pr-2 py-2 bg-transparent text-xs font-medium text-neutral-600 dark:text-neutral-300 outline-none">
        {children}
      </Select>
      <button type="button" onClick={onFlip} aria-label={`Order ${label}, tap to flip`} title="Flip sort order"
        className="flex items-center gap-1 pl-2 pr-3 py-2 border-l border-neutral-200 dark:border-white/10 rounded-r-xl text-[11px] font-semibold whitespace-nowrap text-primary-600 dark:text-primary-400 hover:bg-neutral-200 dark:hover:bg-white/10">
        {ascending ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
        {label}
      </button>
    </div>
  );
}

const TAX_FYS = ["2026-27", "2025-26", "2024-25", "2023-24"];

/** Capital gains (LTCG / STCG) CSV download with its financial year. */
export function TaxReportButton({ fy, onFyChange, onDownload, busy }: {
  fy: string; onFyChange: (fy: string) => void; onDownload: () => void; busy: boolean;
}) {
  return (
    <div className="flex items-center shrink-0 bg-white dark:bg-white/5 border border-neutral-200 dark:border-transparent shadow-xs dark:shadow-none rounded-xl">
      <button type="button" onClick={onDownload} disabled={busy} title="Download capital gains tax report (LTCG / STCG CSV)"
        className="flex items-center gap-1.5 pl-3 pr-2 py-2 rounded-l-xl text-xs font-semibold whitespace-nowrap text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-white/10 disabled:opacity-60">
        {busy
          ? <span className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-primary-500 border-t-transparent" />
          : <Download size={14} />}
        Tax report
      </button>
      <Select value={fy} onChange={(e) => onFyChange(e.target.value)} aria-label="Tax report financial year"
        className="pl-2 pr-2.5 py-2 border-l border-neutral-200 dark:border-white/10 bg-transparent text-xs font-medium text-neutral-600 dark:text-neutral-300 outline-none">
        {TAX_FYS.map((f) => <option key={f} value={f}>FY {f.slice(2, 4)}-{f.slice(5)}</option>)}
      </Select>
    </div>
  );
}

/** Row that scrolls sideways when it does not fit, with ‹ › buttons so phone users can tell there is more. */
export function ScrollRow({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, [update]);
  useEffect(update); // children can change width (a filter appears) without resizing the row
  const nudge = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.7, behavior: "smooth" });
  const btn = "absolute top-1/2 -translate-y-1/2 z-10 w-8 h-8 flex items-center justify-center rounded-full bg-white dark:bg-surface border border-neutral-200 dark:border-white/10 shadow-md text-neutral-700 dark:text-neutral-200";
  return (
    <div className="relative min-w-0">
      <div ref={ref} className={`overflow-x-auto no-scrollbar ${className}`}>{children}</div>
      {edge.left && (
        <button type="button" aria-label="Scroll left" onClick={() => nudge(-1)} className={`${btn} left-0`}>
          <ChevronLeft size={16} />
        </button>
      )}
      {edge.right && (
        <button type="button" aria-label="Scroll right" onClick={() => nudge(1)} className={`${btn} right-0`}>
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}

/** A name shown on up to two lines. When it is cut off, an ⓘ after it opens the app's popover with the
 * full name (and optional extra lines). Checks the rendered text, so short names get no icon. */
export function ClampedName({ name, details, href }: { name: string; details?: (string | null | undefined)[]; href: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [cut, setCut] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setCut(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [name]);

  const extra = (details || []).filter(Boolean) as string[];
  return (
    <span className="flex items-start gap-1 min-w-0">
      <Link href={href} ref={ref} onClick={(e) => e.stopPropagation()}
        className="font-bold leading-snug text-neutral-900 dark:text-white hover:text-primary-600 line-clamp-2"
        title={[name, ...extra].join(" · ")}>
        {name}
      </Link>
      {cut && (
        <span className="shrink-0 mt-0.5">
          <InfoPopover label={name}>
            <p className="font-semibold text-neutral-900 dark:text-white leading-snug">{name}</p>
            {extra.length > 0 && <p className="mt-1 text-neutral-500 dark:text-neutral-400">{extra.join(" · ")}</p>}
          </InfoPopover>
        </span>
      )}
    </span>
  );
}
