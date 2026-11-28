"use client";
import { useEffect, useRef, useState } from "react";
import {
  Target,
  Home,
  GraduationCap,
  Plane,
  Car,
  Umbrella,
  AlertTriangle,
  CheckCircle2,
  PiggyBank,
  MoreHorizontal,
  Pencil,
  Trash2,
  Users,
  CalendarClock,
  ShieldCheck,
  Heart,
} from "lucide-react";
import PrivacyMask from "../ui/PrivacyMask";
import { formatCompactINR } from "@/lib/utils";

interface GoalCardProps {
  goal: {
    id: number;
    name: string;
    icon?: string;
    target_amount?: number | null;
    target_year?: number | null;
    current_value: number;
    monthly_contribution: number;
    projected_value: number;
    shortfall: number;
    sip_increase_needed: number;
    achieved_percentage: number;
    goal_type?: string;
    linked_schemes: {
      scheme_name: string;
      contribution: number;
      current_value?: number;
    }[];
    linked_equities?: {
      symbol: string;
      current_value?: number;
    }[];
    linked_fixed_incomes?: {
      name: string;
      current_value?: number;
    }[];
  };
  onEdit: () => void;
  onDelete: () => void;
}

/** Shared with CreateGoalModal's icon picker. Keys are stored on the goal. */
export const GOAL_ICONS: Record<string, { icon: typeof Target; tint: string; label: string }> = {
  target: { icon: Target, tint: "bg-primary-500/10 text-primary-600 dark:text-primary-400", label: "General" },
  emergency: { icon: ShieldCheck, tint: "bg-teal-500/10 text-teal-600 dark:text-teal-400", label: "Safety" },
  home: { icon: Home, tint: "bg-blue-500/10 text-blue-600 dark:text-blue-400", label: "Home" },
  education: { icon: GraduationCap, tint: "bg-violet-500/10 text-violet-600 dark:text-violet-400", label: "Education" },
  retirement: { icon: Umbrella, tint: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", label: "Retirement" },
  travel: { icon: Plane, tint: "bg-sky-500/10 text-sky-600 dark:text-sky-400", label: "Travel" },
  car: { icon: Car, tint: "bg-rose-500/10 text-rose-600 dark:text-rose-400", label: "Car" },
  wedding: { icon: Heart, tint: "bg-pink-500/10 text-pink-600 dark:text-pink-400", label: "Wedding" },
};
const DEFAULT_ICON = GOAL_ICONS.target;

const ASSET_DOT = { mf: "bg-indigo-500", stock: "bg-amber-500", fi: "bg-emerald-500" } as const;
const MAX_CHIPS = 4;

export default function GoalCard({ goal, onEdit, onDelete }: GoalCardProps) {
  const target = goal.target_amount && goal.target_amount > 0 ? goal.target_amount : null;
  const targetYear = goal.target_year && goal.target_year > 0 ? goal.target_year : null;
  const yearsLeft = targetYear ? targetYear - new Date().getFullYear() : null;
  const { icon: Icon, tint } = GOAL_ICONS[goal.icon ?? ""] ?? DEFAULT_ICON;

  const savedPct = target ? Math.min(100, Math.max(0, goal.achieved_percentage)) : 0;
  const projected = goal.projected_value || goal.current_value;
  const projectedPct = target ? Math.min(100, (projected / target) * 100) : 0;
  const reached = !!target && goal.current_value >= target;
  // Without a target year the backend has nothing to project, so the gap is not a "shortfall".
  const shortfall = !!target && !!targetYear && !reached && goal.shortfall > 0;
  // Round the suggestion up to the next ₹500 so it reads like a real SIP amount.
  const sipIncrease = Math.ceil((goal.sip_increase_needed || 0) / 500) * 500;

  const assets = [
    ...goal.linked_schemes.map((s) => ({ name: s.scheme_name.split(" - ")[0], value: s.current_value, kind: "mf" as const })),
    ...(goal.linked_equities ?? []).map((e) => ({ name: e.symbol, value: e.current_value, kind: "stock" as const })),
    ...(goal.linked_fixed_incomes ?? []).map((f) => ({ name: f.name, value: f.current_value, kind: "fi" as const })),
  ];
  const [showAllAssets, setShowAllAssets] = useState(false);
  const shownAssets = showAllAssets ? assets : assets.slice(0, MAX_CHIPS);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const status = !target
    ? {
        tone: "neutral",
        Icon: PiggyBank,
        title: "Savings bucket",
        body: goal.monthly_contribution > 0 ? "No fixed target. Your SIP keeps it growing." : "No fixed target. Add money whenever you like.",
      }
    : reached
    ? { tone: "good", Icon: CheckCircle2, title: "Goal reached", body: "You already have the full target amount." }
    : !targetYear
    ? { tone: "neutral", Icon: Target, title: "In progress", body: "Add a target year to see if you are on track." }
    : shortfall
    ? {
        tone: "warn",
        Icon: AlertTriangle,
        title: "Falling short",
        body: null,
      }
    : { tone: "good", Icon: CheckCircle2, title: "On track", body: targetYear ? `Expected to reach the target by ${targetYear}.` : "Your linked investments cover this goal." };

  const toneClass = {
    neutral: "bg-neutral-50 dark:bg-white/[0.04] text-neutral-700 dark:text-neutral-200 [&_svg]:text-primary-500",
    good: "bg-emerald-500/[0.08] text-emerald-800 dark:text-emerald-300 [&_svg]:text-emerald-500",
    warn: "bg-amber-500/[0.10] text-amber-900 dark:text-amber-200 [&_svg]:text-amber-500",
  }[status.tone as "neutral" | "good" | "warn"];

  return (
    <article className="relative flex flex-col gap-4 rounded-2xl border border-neutral-200/80 dark:border-white/[0.07] bg-white dark:bg-[#151A23] p-4 sm:p-5 shadow-sm hover:shadow-md transition-shadow">
      {/* Header */}
      <header className="flex items-start gap-3">
        <div className={`h-11 w-11 shrink-0 rounded-xl flex items-center justify-center ${tint}`}>
          <Icon size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-base font-bold text-neutral-900 dark:text-white">{goal.name}</h3>
            {goal.goal_type === "FAMILY" && (
              <span title="Family goal" className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                <Users size={10} /> Family
              </span>
            )}
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
            {target ? (
              <>
                Target <PrivacyMask className="font-semibold text-neutral-700 dark:text-neutral-300">{formatCompactINR(target)}</PrivacyMask>
              </>
            ) : (
              "No fixed target"
            )}
            {targetYear && (
              <>
                <span aria-hidden>·</span>
                <CalendarClock size={12} className="shrink-0" />
                {yearsLeft !== null && yearsLeft > 0
                  ? `${targetYear} (${yearsLeft} yr${yearsLeft === 1 ? "" : "s"} left)`
                  : targetYear}
              </>
            )}
          </p>
        </div>

        <div ref={menuRef} className="relative -mr-1.5 -mt-1">
          <button
            type="button"
            aria-label={`Options for ${goal.name}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((o) => !o);
            }}
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
          >
            <MoreHorizontal size={18} />
          </button>
          {menuOpen && (
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-10 z-20 w-36 overflow-hidden rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#1A1F2B] py-1 shadow-xl animate-in fade-in zoom-in-95 duration-150"
            >
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit();
                }}
                className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-sm text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-white/10"
              >
                <Pencil size={14} /> Edit goal
              </button>
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete();
                }}
                className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
              >
                <Trash2 size={14} /> Delete
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Saved amount + progress */}
      <div>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Saved so far</p>
            <p className="text-2xl font-extrabold tabular-nums tracking-tight text-neutral-900 dark:text-white">
              <PrivacyMask>{formatCompactINR(goal.current_value)}</PrivacyMask>
            </p>
          </div>
          {target && (
            <p className="pb-1 text-2xl font-extrabold tabular-nums text-primary-600 dark:text-primary-400">
              {Math.floor(goal.achieved_percentage)}%
            </p>
          )}
        </div>

        {target ? (
          <>
            <div
              className="relative mt-2 h-2.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10"
              role="progressbar"
              aria-label={`${goal.name} progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(savedPct)}
            >
              {/* Projected (lighter) sits behind saved (solid). */}
              <div
                className={`absolute inset-y-0 left-0 rounded-full ${shortfall ? "bg-amber-400/40" : "bg-emerald-400/40"}`}
                style={{ width: `${projectedPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-primary-500 transition-[width] duration-700"
                style={{ width: `${savedPct}%` }}
              />
            </div>
            {targetYear && !reached && (
              <div className="mt-1.5 flex items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-primary-500" /> Saved
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className={`h-2 w-2 rounded-full ${shortfall ? "bg-amber-400/70" : "bg-emerald-400/70"}`} />
                  Expected by {targetYear}: <PrivacyMask>{formatCompactINR(projected)}</PrivacyMask>
                </span>
              </div>
            )}
          </>
        ) : null}
      </div>

      {/* Key numbers */}
      <dl className="grid grid-cols-2 divide-x divide-neutral-100 dark:divide-white/[0.07] rounded-xl bg-neutral-50 dark:bg-white/[0.03] py-2.5">
        <div className="px-3">
          <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">Monthly SIP</dt>
          <dd className="font-bold tabular-nums text-neutral-900 dark:text-white">
            {goal.monthly_contribution > 0 ? <PrivacyMask>{formatCompactINR(goal.monthly_contribution)}</PrivacyMask> : <span className="text-neutral-400">None</span>}
          </dd>
        </div>
        <div className="px-3">
          <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">{target ? "Still needed" : "Expected value"}</dt>
          <dd className="font-bold tabular-nums text-neutral-900 dark:text-white">
            <PrivacyMask>{formatCompactINR(target ? Math.max(0, target - goal.current_value) : projected)}</PrivacyMask>
          </dd>
        </div>
      </dl>

      {/* Status */}
      <div className={`flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-sm ${toneClass}`}>
        <status.Icon size={17} className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="font-semibold">
            {status.title}
            {shortfall && (
              <>
                {" "}by <PrivacyMask>{formatCompactINR(goal.shortfall)}</PrivacyMask>
              </>
            )}
          </p>
          <p className="mt-0.5 text-xs opacity-80">
            {shortfall ? (
              sipIncrease > 0 ? (
                <>
                  Add about <PrivacyMask className="font-semibold">{formatCompactINR(sipIncrease)}/month</PrivacyMask> to your SIP to reach it by {targetYear}.
                </>
              ) : (
                "Link more investments or extend the target year."
              )
            ) : (
              status.body
            )}
          </p>
        </div>
      </div>

      {/* Funded by */}
      <div className="mt-auto">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
          Funded by {assets.length > 0 && <span className="normal-case tracking-normal">({assets.length})</span>}
        </p>
        {assets.length === 0 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="w-full rounded-xl border border-dashed border-neutral-200 dark:border-white/10 px-3 py-2 text-left text-xs text-neutral-500 hover:border-primary-400 hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
          >
            Nothing linked yet. Link funds, stocks or FDs to track progress.
          </button>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {shownAssets.map((a, i) => (
              <span
                key={`${a.kind}-${i}`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/[0.03] px-2 py-1 text-xs text-neutral-700 dark:text-neutral-300"
              >
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${ASSET_DOT[a.kind]}`} aria-hidden />
                <span className="truncate font-medium">{a.name}</span>
                {a.value !== undefined && a.value !== null && (
                  <PrivacyMask className="shrink-0 text-neutral-400">{formatCompactINR(a.value)}</PrivacyMask>
                )}
              </span>
            ))}
            {assets.length > MAX_CHIPS && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAllAssets((s) => !s);
                }}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-primary-600 dark:text-primary-400 hover:bg-primary-500/10"
              >
                {showAllAssets ? "Show less" : `+${assets.length - MAX_CHIPS} more`}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
