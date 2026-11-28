"use client";

/**
 * Drop-in replacement for a native <select>: same props (value, onChange(e) with e.target.value,
 * className, disabled, aria-label, title) and the same <option> / <optgroup> children.
 * Desktop: popover anchored to the field. Mobile (<640px): bottom sheet with big tap targets.
 * Long lists (more than 8 options) get a search box.
 */
import React, {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Search, X } from "lucide-react";

type Opt = { value: string; label: string; disabled: boolean; group?: string };

export interface SelectProps {
  value?: string | number | null;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  title?: string;
  id?: string;
  /** Heading of the mobile sheet; falls back to aria-label. */
  label?: string;
  placeholder?: string;
  "aria-label"?: string;
}

const MOBILE_QUERY = "(max-width: 639px)";
const SEARCH_THRESHOLD = 8;
const PANEL_MAX_HEIGHT = 320;

const DEFAULT_TRIGGER =
  "w-full px-4 py-3 bg-white dark:bg-[#151A23] border border-neutral-200 dark:border-white/10 rounded-xl text-sm text-neutral-900 dark:text-white focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none transition-all duration-200";

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function collectOptions(children: React.ReactNode, group?: string, out: Opt[] = []): Opt[] {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const props = (child as React.ReactElement<{ children?: React.ReactNode; label?: string; value?: string | number; disabled?: boolean }>).props;
    if (child.type === React.Fragment) {
      collectOptions(props.children, group, out);
    } else if (child.type === "optgroup") {
      collectOptions(props.children, props.label ?? group, out);
    } else if (child.type === "option") {
      const label = textOf(props.children);
      out.push({
        value: String(props.value ?? label),
        label,
        disabled: !!props.disabled,
        group,
      });
    }
  });
  return out;
}

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isMobile;
}

export default function Select({
  value,
  onChange,
  children,
  className,
  disabled,
  required,
  name,
  title,
  id,
  label,
  placeholder = "Select",
  "aria-label": ariaLabel,
}: SelectProps) {
  const autoId = useId();
  const listId = `sel-${autoId}`;
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0, maxHeight: PANEL_MAX_HEIGHT, above: false });

  const options = useMemo(() => collectOptions(children), [children]);
  const current = String(value ?? "");
  const selected = options.find((o) => o.value === current);
  const showSearch = options.length > SEARCH_THRESHOLD;
  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () => (q ? options.filter((o) => `${o.label} ${o.group ?? ""}`.toLowerCase().includes(q)) : options),
    [options, q]
  );
  const heading = label || ariaLabel || title || placeholder;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(Math.max(r.width, 220), vw - 16);
    const below = vh - r.bottom - 12;
    const aboveSpace = r.top - 12;
    const above = below < 200 && aboveSpace > below;
    const maxHeight = Math.min(PANEL_MAX_HEIGHT, above ? aboveSpace : below);
    const panelH = Math.min(panelRef.current?.offsetHeight || maxHeight, maxHeight);
    const top = above ? Math.max(8, r.top - panelH - 6) : r.bottom + 6;
    const left = Math.min(Math.max(8, r.left), vw - width - 8);
    setPos({ top, left, width, maxHeight, above });
  }, []);

  useLayoutEffect(() => {
    if (!open || isMobile) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, isMobile, updatePosition, visible.length]);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  // Desktop: click outside closes.
  useEffect(() => {
    if (!open || isMobile) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open, isMobile, close]);

  // Focus search (desktop only: on phones it would pop the keyboard over the list).
  useEffect(() => {
    if (open && showSearch && !isMobile) requestAnimationFrame(() => searchRef.current?.focus());
    else if (open && !isMobile) requestAnimationFrame(() => listRef.current?.focus());
  }, [open, showSearch, isMobile]);

  // Keep the highlighted row in view.
  useEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open, q]);

  const pick = (o: Opt) => {
    if (o.disabled) return;
    if (o.value !== current && onChange) {
      const target = { value: o.value, name: "" } as HTMLSelectElement;
      onChange({ target, currentTarget: target } as React.ChangeEvent<HTMLSelectElement>);
    }
    close();
  };

  const move = (dir: 1 | -1) => {
    if (visible.length === 0) return;
    let i = active;
    for (let n = 0; n < visible.length; n++) {
      i = (i + dir + visible.length) % visible.length;
      if (!visible[i].disabled) break;
    }
    setActive(i);
  };

  const onPanelKey = (e: React.KeyboardEvent) => {
    e.stopPropagation(); // keep a parent Modal from reacting
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(visible.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (visible[active]) pick(visible[active]);
    } else if (e.key === "Tab") {
      close(false);
    }
  };

  // Escape in capture phase so a parent Modal's window-level handler does not also close it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, close]);

  const onTriggerKey = (e: React.KeyboardEvent) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      setOpen(true);
    }
  };

  // Portal events still bubble through the React tree; stop them reaching a parent Modal (drag, close).
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const portalGuards = {
    onMouseDown: stop,
    onMouseMove: stop,
    onMouseUp: stop,
    onTouchStart: stop,
    onTouchMove: stop,
    onTouchEnd: stop,
    onClick: stop,
  };

  const list = (
    <div
      ref={listRef}
      id={listId}
      role="listbox"
      tabIndex={-1}
      aria-label={heading}
      aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
      className={`overflow-y-auto overscroll-contain outline-none ${isMobile ? "py-1" : "p-1"}`}
      style={isMobile ? { maxHeight: "60vh" } : { maxHeight: pos.maxHeight - (showSearch ? 56 : 0) }}
    >
      {visible.length === 0 && (
        <p className="px-3 py-6 text-center text-sm text-neutral-400">No matches</p>
      )}
      {visible.map((o, i) => {
        const isSel = o.value === current;
        const newGroup = o.group && o.group !== visible[i - 1]?.group;
        return (
          <React.Fragment key={`${o.group ?? ""}-${o.value}-${i}`}>
            {newGroup && (
              <div className="px-3 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                {o.group}
              </div>
            )}
            <div
              id={`${listId}-${i}`}
              data-idx={i}
              role="option"
              aria-selected={isSel}
              aria-disabled={o.disabled || undefined}
              onMouseEnter={() => !isMobile && setActive(i)}
              onClick={() => pick(o)}
              className={`flex items-center gap-3 rounded-xl px-3 cursor-pointer select-none transition-colors ${
                isMobile ? "py-3.5 text-[15px]" : "py-2 text-sm"
              } ${o.disabled ? "opacity-40 cursor-not-allowed" : ""} ${
                i === active && !isMobile ? "bg-neutral-100 dark:bg-white/10" : ""
              } ${isMobile ? "active:bg-neutral-100 dark:active:bg-white/10" : ""} ${
                isSel ? "text-primary-600 dark:text-primary-400 font-semibold" : "text-neutral-800 dark:text-neutral-100"
              }`}
            >
              <span className="flex-1 min-w-0 break-words">{o.label}</span>
              {isSel && <Check size={16} className="shrink-0" />}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );

  const search = showSearch && (
    <div className={`relative ${isMobile ? "mb-2" : "p-2 border-b border-neutral-100 dark:border-white/5"}`}>
      <Search
        size={15}
        className={`absolute top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none ${isMobile ? "left-3" : "left-5"}`}
      />
      <input
        ref={searchRef}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onPanelKey}
        placeholder="Search"
        aria-label="Search options"
        aria-controls={listId}
        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-neutral-100 dark:bg-white/5 text-base sm:text-sm text-neutral-900 dark:text-white placeholder-neutral-400 outline-none focus:ring-2 focus:ring-primary-500/30"
      />
    </div>
  );

  const popover = (
    <AnimatePresence>
      {open && !isMobile && (
        <motion.div
          key="sel-popover"
          ref={panelRef}
          initial={{ opacity: 0, y: pos.above ? 4 : -4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: pos.above ? 4 : -4, scale: 0.98 }}
          transition={{ duration: 0.12 }}
          style={{ position: "fixed", top: pos.top, left: pos.left, width: pos.width }}
          className="z-[10000] rounded-2xl bg-white dark:bg-[#151A23] border border-neutral-200 dark:border-white/10 shadow-2xl overflow-hidden"
          onKeyDown={onPanelKey}
          {...portalGuards}
        >
          {search}
          {list}
        </motion.div>
      )}
      {open && isMobile && (
        <motion.div
          key="sel-sheet"
          className="fixed inset-0 z-[10000] flex items-end"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          {...portalGuards}
        >
          <div
            className="absolute inset-0 bg-black/50"
            onClick={(e) => {
              e.stopPropagation();
              close(false);
            }}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={heading}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "tween", duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="relative w-full rounded-t-3xl bg-white dark:bg-[#151A23] border-t border-neutral-200 dark:border-white/10 shadow-2xl px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
          >
            <div className="flex justify-center pb-2">
              <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-white/20" />
            </div>
            <div className="flex items-center justify-between mb-2 px-1">
              <h3 className="text-base font-extrabold text-neutral-900 dark:text-white truncate">{heading}</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => close(false)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>
            {search}
            {list}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onTriggerKey}
        className={`${className || DEFAULT_TRIGGER} inline-flex items-center justify-between gap-2 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <span className={`truncate min-w-0 ${selected && selected.value !== "" ? "" : "text-neutral-400 dark:text-neutral-500"}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-neutral-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {(required || name) && (
        // Hidden mirror so native form validation still enforces `required`.
        <input
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          value={current}
          required={required}
          onChange={() => {}}
          onInvalid={() => triggerRef.current?.focus()}
          className="sr-only"
        />
      )}
      {mounted && createPortal(popover, document.body)}
    </>
  );
}
