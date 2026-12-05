"use client";

import React from "react";
import Link from "next/link";
import Card from "../ui/Card";
import Modal from "../ui/Modal";
import { RefreshCw, Loader2, Clock, ArrowDownUp, SlidersHorizontal, Info } from "lucide-react";
import PrivacyMask from "../ui/PrivacyMask";

interface NetWorthCardProps {
  netWorth: number;
  totalInvested?: number;
  totalGain?: number;
  totalReturnPct?: number;
  mfValue: number;
  mfInvested?: number;
  mfProfit?: number;
  mfReturnPct?: number;
  mfDayChange?: number;
  mfDayChangePct?: number;
  mfXirr?: number | null;
  mfLifetimeXirr?: number | null;
  stockValue: number;
  stockInvested?: number;
  stockProfit?: number;
  stockReturnPct?: number;
  stockDayChange?: number;
  stockDayChangePct?: number;
  stockXirr?: number | null;
  stockLifetimeXirr?: number | null;
  fixedIncomeValue?: number;
  fiInvested?: number;
  fiProfit?: number;
  fiReturnPct?: number;
  goldValue?: number;
  goldInvested?: number;
  goldProfit?: number;
  goldReturnPct?: number;
  realEstateValue?: number;
  reInvested?: number;
  reProfit?: number;
  reReturnPct?: number;
  /** BUG-106: ULIP fund value (units x NAV) against premiums paid */
  ulipValue?: number;
  ulipProfit?: number;
  ulipReturnPct?: number;
  ulipXirr?: number | null;
  /** BUG-092: NPS value (units x NAV per scheme) against contributions */
  /** BUG-117: PMS & AIF statement value against net money put in */
  npsValue?: number;
  altValue?: number;
  npsProfit?: number;
  altProfit?: number;
  npsReturnPct?: number;
  altReturnPct?: number;
  npsXirr?: number | null;
  altXirr?: number | null;
  /** BUG-065: XIRR per asset class (gold, FD/bonds, real estate with its home loan). */
  fiXirr?: number | null;
  goldXirr?: number | null;
  reXirr?: number | null;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  dayChangePct?: number;
  lastUpdated?: string;
  xirr?: number | null;
  lifetimeXirr?: number | null;
  /** BUG-065: asset classes the Portfolio XIRR covers, and the ones left out with the reason. */
  xirrIncludedAssets?: string[];
  xirrExcludedAssets?: { asset: string; reason: string; types?: string[] }[];
  onAddMF?: () => void;
  onAddStock?: () => void;
  onAddFD?: () => void;
  onAddGold?: () => void;
  onAddRealEstate?: () => void;
  onOpenCustomize?: () => void;
  activeAssetsCount?: number;
  totalAssetsCount?: number;
  liabilities?: number; // BUG-129: loans outstanding (incl. home loans on counted properties)
  showMF?: boolean;
  showStock?: boolean;
  showFixedIncome?: boolean;
  showGold?: boolean;
  showRealEstate?: boolean;
  showUlip?: boolean;
  showNps?: boolean;
  showAlt?: boolean;
}


// BUG-065: names for the asset classes the Portfolio XIRR lists.
const ASSET_LABELS: Record<string, string> = {
  mutual_funds: "Mutual funds",
  stocks: "Stocks",
  fixed_income: "Fixed income (FD, bonds)",
  gold: "Gold",
  real_estate: "Real estate",
  ulip: "ULIPs",
  nps: "NPS",
  alt: "PMS & AIF",
};
const assetLabel = (key: string) => ASSET_LABELS[key] || key;

// One metric chip for every asset card, cycling XIRR -> Lifetime XIRR -> Returns.
type MetricMode = "xirr" | "lifetime" | "returns";
const NEXT_METRIC: Record<MetricMode, MetricMode> = { xirr: "lifetime", lifetime: "returns", returns: "xirr" };
const METRIC_LABEL: Record<MetricMode, string> = { xirr: "XIRR", lifetime: "Lifetime XIRR", returns: "Returns" };

const fmtPct = (v?: number | null) => (v === undefined || v === null ? "--" : `${v.toFixed(2)}%`);

function MetricToggle({
  mode,
  onCycle,
  xirr,
  lifetimeXirr,
  gain,
  gainPct,
  hasHolding,
}: {
  mode: MetricMode;
  onCycle: () => void;
  xirr?: number | null;
  lifetimeXirr?: number | null;
  gain?: number;
  gainPct?: number;
  hasHolding: boolean;
}) {
  let text = "--";
  let sign = 0;
  if (hasHolding && mode === "returns" && gain !== undefined) {
    sign = gain > 0 ? 1 : gain < 0 ? -1 : 0;
    const pct = gainPct !== undefined && isFinite(gainPct) ? ` (${gain >= 0 ? "+" : ""}${gainPct.toFixed(1)}%)` : "";
    text = `${gain >= 0 ? "+" : "-"}₹${Math.round(Math.abs(gain)).toLocaleString("en-IN")}${pct}`;
  } else if (hasHolding && mode !== "returns") {
    // null = cannot be calculated: "--", never 0% (decision 2, 2026-11-12)
    const v = mode === "xirr" ? xirr : lifetimeXirr;
    text = fmtPct(v);
    sign = v === undefined || v === null ? 0 : v > 0 ? 1 : v < 0 ? -1 : 0;
  }
  const colorClass = sign < 0 ? "text-rose-300" : sign > 0 ? "text-emerald-300" : "text-white/70";
  return (
    <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between">
      <button
        type="button"
        onClick={onCycle}
        className="w-full inline-flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 active:scale-98 text-[11px] font-medium text-white transition-all border border-white/15 shadow-xs cursor-pointer select-none group/btn"
        title="Tap to switch between XIRR, Lifetime XIRR and Returns">
        <span className="flex items-center gap-1.5 truncate">
          <ArrowDownUp size={11} className={`${sign < 0 ? "text-rose-300" : "text-emerald-300"} shrink-0 group-hover/btn:rotate-180 transition-transform duration-300`} />
          <span className="text-white/70 text-[10px] truncate">{METRIC_LABEL[mode]}</span>
        </span>
        <span className={`font-bold shrink-0 tabular-nums ${colorClass}`}>
          {mode === "returns" && text !== "--" ? <PrivacyMask>{text}</PrivacyMask> : text}
        </span>
      </button>
    </div>
  );
}

// What the Portfolio XIRR covers: each included asset with its own XIRR, and what is left out.
function XirrInfo({
  xirr,
  lifetimeXirr,
  included,
  excluded,
  perAsset,
}: {
  xirr?: number | null;
  lifetimeXirr?: number | null;
  included: string[];
  excluded: { asset: string; reason: string; types?: string[] }[];
  perAsset: Record<string, number | null | undefined>;
}) {
  return (
    <div className="space-y-4 text-sm text-neutral-700 dark:text-neutral-300">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-neutral-50 dark:bg-white/5 p-3">
          <p className="text-xs text-neutral-500">XIRR</p>
          <p className="text-lg font-bold text-neutral-900 dark:text-white tabular-nums">{fmtPct(xirr)}</p>
          <p className="text-[11px] text-neutral-500">What you hold now</p>
        </div>
        <div className="rounded-xl bg-neutral-50 dark:bg-white/5 p-3">
          <p className="text-xs text-neutral-500">Lifetime XIRR</p>
          <p className="text-lg font-bold text-neutral-900 dark:text-white tabular-nums">{fmtPct(lifetimeXirr)}</p>
          <p className="text-[11px] text-neutral-500">Also counts funds and stocks you sold</p>
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">Included</p>
        {included.length === 0 ? (
          <p className="text-xs text-neutral-500">Nothing to calculate yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-white/10">
            {included.map((a) => (
              <li key={a} className="flex items-center justify-between py-1.5">
                <span>{assetLabel(a)}</span>
                <span className="font-semibold tabular-nums">{fmtPct(perAsset[a])}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {excluded.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">Not included</p>
          <ul className="space-y-1 text-xs">
            {excluded.map((e) => (
              <li key={`${e.asset}-${e.reason}`}>
                {e.reason === "no_deposit_dates"
                  ? `${(e.types || []).join(", ") || assetLabel(e.asset)}: deposit dates are not recorded, so XIRR cannot be calculated`
                  : `${assetLabel(e.asset)}: switched off in Customize`}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-[11px] text-neutral-500">
        Real estate uses your own money (down payment, EMIs and costs) and the value after repaying the
        home loan, the same as the property page. Fixed income counts FDs, bonds and post office
        deposits.
      </p>
    </div>
  );
}

export default function NetWorthCard({
  netWorth,
  totalInvested,
  totalGain,
  totalReturnPct,
  mfValue,
  mfInvested,
  mfProfit,
  mfReturnPct,
  mfDayChange,
  mfDayChangePct,
  mfXirr,
  mfLifetimeXirr,
  stockValue,
  stockInvested,
  stockProfit,
  stockReturnPct,
  stockDayChange,
  stockDayChangePct,
  stockXirr,
  stockLifetimeXirr,
  fixedIncomeValue,
  fiInvested,
  fiProfit,
  fiReturnPct,
  goldValue,
  goldInvested,
  goldProfit,
  goldReturnPct,
  realEstateValue,
  reInvested,
  reProfit,
  reReturnPct,
  ulipValue = 0,
  ulipProfit,
  ulipReturnPct,
  ulipXirr,
  showUlip = true,
  npsValue = 0,
  altValue = 0,
  npsProfit,
  altProfit,
  npsReturnPct,
  altReturnPct,
  npsXirr,
  altXirr,
  showNps = true,
  showAlt = true,
  onRefresh,
  isRefreshing = false,
  dayChangePct = 0,
  lastUpdated,
  xirr,
  lifetimeXirr,
  fiXirr,
  goldXirr,
  reXirr,
  xirrIncludedAssets,
  xirrExcludedAssets,
  onAddMF,
  onAddStock,
  onAddFD,
  onAddGold,
  onAddRealEstate,
  onOpenCustomize,
  activeAssetsCount,
  totalAssetsCount,
  liabilities = 0,
  showMF = true,
  showStock = true,
  showFixedIncome = true,
  showGold = true,
  showRealEstate = true,
}: NetWorthCardProps) {
  const isPositive = dayChangePct >= 0;

  // Format the date if provided
  const formattedDate = lastUpdated
    ? new Date(lastUpdated).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Never";

  const [nextRefreshText, setNextRefreshText] = React.useState("10:45 AM / 4:45 PM / 11:45 PM");

  React.useEffect(() => {
    const calculateText = () => {
      const now = new Date();

      // Must match the Railway "Data refresh" cron `15 5,11,18 * * 1-6` (UTC):
      // Mon-Sat at 10:45 AM, 4:45 PM, 11:45 PM IST. All three fall on the same day in UTC and IST.
      const runs = [
        [5, 15],
        [11, 15],
        [18, 15],
      ];

      const targets: Date[] = [];
      for (let days = 0; days <= 2; days++) {
        for (const [h, m] of runs) {
          const d = new Date(now);
          d.setUTCDate(d.getUTCDate() + days);
          d.setUTCHours(h, m, 0, 0);
          // No runs on Sunday (0)
          if (d.getUTCDay() !== 0 && d.getTime() > now.getTime()) {
            targets.push(d);
          }
        }
      }

      targets.sort((a, b) => a.getTime() - b.getTime());
      const nextTarget = targets[0];
      if (!nextTarget) return "10:45 AM";

      const diffMinutes = Math.round((nextTarget.getTime() - now.getTime()) / 60000);
      const countdownText = diffMinutes < 60 ? `in ${diffMinutes}m` : `in ${Math.round(diffMinutes / 60)}h`;

      const timeStr = nextTarget.toLocaleTimeString("en-US", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });

      return `${timeStr} (${countdownText})`;
    };

    setNextRefreshText(calculateText());
    const interval = setInterval(() => setNextRefreshText(calculateText()), 60000);
    return () => clearInterval(interval);
  }, []);

  // One choice for every asset card: XIRR -> Lifetime XIRR -> Returns (tap any card's chip).
  const [metricMode, setMetricMode] = React.useState<MetricMode>("xirr");
  const cycleMetric = () => setMetricMode((m) => NEXT_METRIC[m]);
  const [showXirrInfo, setShowXirrInfo] = React.useState(false);

  return (
    <>
    <Modal isOpen={showXirrInfo} onClose={() => setShowXirrInfo(false)} title="Portfolio XIRR">
      <XirrInfo
        xirr={xirr}
        lifetimeXirr={lifetimeXirr}
        included={xirrIncludedAssets || []}
        excluded={xirrExcludedAssets || []}
        perAsset={{
          mutual_funds: mfXirr,
          stocks: stockXirr,
          fixed_income: fiXirr,
          gold: goldXirr,
          real_estate: reXirr,
          ulip: ulipXirr,
          nps: npsXirr,
          alt: altXirr,
        }}
      />
    </Modal>
    <Card id="tour-net-worth-card" className="p-4 sm:p-6 bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 text-white border-none shadow-2xl shadow-primary-900/40 relative overflow-hidden group">
      {/* Decorative background elements */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl transform translate-x-10 -translate-y-10 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-24 h-24 bg-black/10 rounded-full blur-xl transform -translate-x-5 translate-y-5 pointer-events-none" />

      <div className="relative z-10">
        <div className="flex justify-between items-center mb-1">
          <p className="text-xs sm:text-sm font-semibold tracking-wide text-primary-100 uppercase">
            Total Net Worth
          </p>
          <div className="flex items-center gap-2">
            {onOpenCustomize && (
              <button
                type="button"
                onClick={onOpenCustomize}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-medium transition-all border border-white/15 cursor-pointer select-none"
                title="Customize asset classes included in Net Worth">
                <SlidersHorizontal size={12} />
                <span>Customize</span>
                {activeAssetsCount !== undefined && totalAssetsCount !== undefined && activeAssetsCount < totalAssetsCount && (
                  <span className="px-1.5 py-0.2 text-[10px] font-bold rounded-full bg-amber-400 text-neutral-900 shadow-2xs">
                    {activeAssetsCount}/{totalAssetsCount}
                  </span>
                )}
              </button>
            )}
            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={isRefreshing}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-medium transition-all border border-white/15 disabled:opacity-50 cursor-pointer">
                {isRefreshing ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RefreshCw size={13} />
                )}
                <span>{isRefreshing ? "Updating..." : "Refresh"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Amount & Badges */}
        <div className="flex flex-col gap-2 mb-3">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums whitespace-nowrap">
            <PrivacyMask blurStrength="md">
              ₹{Math.round(netWorth).toLocaleString("en-IN")}
            </PrivacyMask>
          </h1>
          {liabilities > 0 && (
            <Link href="/holdings/liabilities" className="text-xs text-white/80 hover:text-white tabular-nums" title="Assets minus loans outstanding">
              Loans <PrivacyMask>-₹{Math.round(liabilities).toLocaleString("en-IN")}</PrivacyMask>
              <span className="text-white/50"> · </span>
              Net worth after loans{" "}
              <strong className="text-white"><PrivacyMask>{netWorth - liabilities < 0 ? "-" : ""}₹{Math.round(Math.abs(netWorth - liabilities)).toLocaleString("en-IN")}</PrivacyMask></strong>
            </Link>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1 backdrop-blur-md shadow-xs ${
                isPositive
                  ? "bg-emerald-500/25 text-emerald-100 border border-emerald-400/30"
                  : "bg-rose-500/30 text-rose-100 border border-rose-400/30"
              }`}>
              <span>{isPositive ? "▲" : "▼"}</span>
              <span>{Math.abs(dayChangePct).toFixed(2)}%</span>
              <span className="text-white/60 font-medium text-[10px]">1D</span>
            </div>

            {totalGain !== undefined && (
              <div
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md shadow-xs ${
                  totalGain >= 0
                    ? "bg-white/15 text-white border border-white/20"
                    : "bg-rose-500/25 text-rose-100 border border-rose-400/30"
                }`}
                title="Overall return across all active assets">
                <span className="text-white/70 font-medium text-[11px]">Overall:</span>
                <span className={`font-bold tabular-nums ${totalGain >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                  {totalGain >= 0 ? "+" : "-"}₹{Math.round(Math.abs(totalGain)).toLocaleString("en-IN")}
                  {totalReturnPct !== undefined && ` (${totalGain >= 0 ? "+" : ""}${totalReturnPct.toFixed(2)}%)`}
                </span>
              </div>
            )}

            {/* null = XIRR cannot be calculated: show "--", not 0% (decision 2, 2026-11-12) */}
            {xirr !== undefined && (
              <div
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md shadow-xs ${
                  xirr === null || xirr >= 0
                    ? "bg-white/15 text-white border border-white/20"
                    : "bg-rose-500/25 text-rose-100 border border-rose-400/30"
                }`}
                title="Annualized return across entire portfolio">
                <span className="text-white/70 font-medium text-[11px]">Portfolio XIRR:</span>
                <span className={xirr === null ? "text-white/80 font-bold" : xirr >= 0 ? "text-emerald-300 font-bold" : "text-rose-300 font-bold"}>
                  {xirr === null ? "--" : `${xirr.toFixed(2)}%`}
                </span>
                {(xirrIncludedAssets?.length || xirrExcludedAssets?.length) ? (
                  <button
                    type="button"
                    onClick={() => setShowXirrInfo((v) => !v)}
                    aria-expanded={showXirrInfo}
                    aria-label="What this XIRR includes"
                    className="text-white/70 hover:text-white">
                    <Info size={12} />
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 mb-5 text-[10px] sm:text-[11px] font-medium text-primary-200/70">
          <p>
            Updated: <span className="text-white/90">{formattedDate}</span>
          </p>
          <span className="text-primary-400/40">•</span>
          <p className="flex items-center gap-1 text-primary-300/80">
            <Clock size={11} />
            Next: {nextRefreshText}
          </p>
        </div>

        {/* Multi-Asset Subcards Grid */}
        {(() => {
          const showMfCard = Boolean(showMF);
          const showStockCard = Boolean(showStock);
          // Empty classes get one compact "add" row below instead of a full ₹0 tile each.
          const showFiCard = Boolean(showFixedIncome) && (fixedIncomeValue || 0) > 0;
          const showGoldCard = Boolean(showGold) && (goldValue || 0) > 0;
          const showReCard = Boolean(showRealEstate) && (realEstateValue || 0) > 0;
          const addMore = [
            { show: Boolean(showFixedIncome) && !showFiCard && onAddFD, label: "Fixed income", onClick: onAddFD },
            { show: Boolean(showGold) && !showGoldCard && onAddGold, label: "Gold", onClick: onAddGold },
            { show: Boolean(showRealEstate) && !showReCard && onAddRealEstate, label: "Real estate", onClick: onAddRealEstate },
          ].filter((a) => a.show);
          // Only for users who track a ULIP; everyone else keeps the five cards they had
          const showUlipCard = Boolean(showUlip) && ulipValue > 0;
          const showNpsCard = Boolean(showNps) && npsValue > 0;
          const showAltCard = Boolean(showAlt) && altValue > 0;

          const visibleCount = [showMfCard, showStockCard, showFiCard, showGoldCard, showReCard, showUlipCard, showNpsCard, showAltCard].filter(Boolean).length;
          if (visibleCount === 0 && addMore.length === 0) return null;

          const gridColsClass =
            visibleCount === 1
              ? "grid-cols-1 sm:max-w-xs"
              : visibleCount === 2
              ? "grid-cols-2"
              : visibleCount === 3
              ? "grid-cols-2 md:grid-cols-3"
              : visibleCount === 4
              ? "grid-cols-2 md:grid-cols-4"
              : visibleCount === 6
              ? "grid-cols-2 md:grid-cols-3"
              : visibleCount === 7 || visibleCount === 8
              ? "grid-cols-2 md:grid-cols-4"
              : "grid-cols-2 md:grid-cols-3 xl:grid-cols-5";

          return (
            <>
            <div className={`grid gap-2.5 sm:gap-3.5 ${gridColsClass}`}>
              {/* Mutual Funds */}
              {showMfCard && (
                <div className="bg-white/10 dark:bg-black/25 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/10 shadow-sm flex flex-col justify-between transition-all hover:bg-white/15">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                        <p className="text-[11px] font-semibold text-primary-100 uppercase tracking-wider truncate">
                          Mutual Funds
                        </p>
                      </div>
                      {mfValue === 0 && onAddMF && (
                        <span
                          onClick={onAddMF}
                          className="text-[9px] uppercase tracking-wider text-primary-200 bg-white/10 hover:bg-white/20 px-1.5 py-0.5 rounded cursor-pointer transition-colors font-medium shrink-0">
                          + Add
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-base sm:text-xl font-bold tracking-tight truncate tabular-nums text-white ${mfValue === 0 ? "opacity-50" : ""}`}>
                      <PrivacyMask>₹{Math.round(mfValue).toLocaleString("en-IN")}</PrivacyMask>
                    </p>
                    {/* Line 3: 1D Day Change */}
                    <div className="text-[11px] font-medium mt-1.5 flex items-center">
                      {mfDayChange !== undefined ? (
                        <span className={`inline-flex items-center gap-0.5 font-semibold ${mfDayChange >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                          {mfDayChange >= 0 ? "▲ +" : "▼ "}₹{Math.round(Math.abs(mfDayChange)).toLocaleString("en-IN")}
                          {mfDayChangePct !== undefined && ` (${mfDayChangePct >= 0 ? "+" : ""}${mfDayChangePct.toFixed(2)}%)`}
                          <span className="text-white/50 text-[10px] uppercase font-bold tracking-wider ml-0.5">1D</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-white/50">Active Folios</span>
                      )}
                    </div>
                    {/* Line 4: Total Gain (Returns) on its own separate line */}
                    <div className="text-[11px] font-bold mt-1 min-h-[16px] flex items-center">
                      {mfProfit !== undefined && (mfValue > 0 || mfProfit !== 0) ? (
                        <span className={`tabular-nums ${mfProfit >= 0 ? "text-emerald-300" : "text-rose-300"}`} title="Total Gain & Return %">
                          {mfProfit >= 0 ? "+" : "-"}₹{Math.round(Math.abs(mfProfit)).toLocaleString("en-IN")}
                          {mfReturnPct !== undefined && ` (${mfProfit >= 0 ? "+" : ""}${mfReturnPct.toFixed(1)}%)`}
                        </span>
                      ) : (
                        <span className="text-white/40 text-[10px]">--</span>
                      )}
                    </div>
                  </div>

                  <MetricToggle
                    mode={metricMode}
                    onCycle={cycleMetric}
                    xirr={mfXirr}
                    lifetimeXirr={mfLifetimeXirr}
                    gain={mfProfit}
                    gainPct={mfReturnPct}
                    hasHolding={mfValue > 0}
                  />
                </div>
              )}

              {/* Stocks */}
              {showStockCard && (
                <div className="bg-white/10 dark:bg-black/25 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/10 shadow-sm flex flex-col justify-between transition-all hover:bg-white/15">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                        <p className="text-[11px] font-semibold text-primary-100 uppercase tracking-wider truncate">
                          Stocks
                        </p>
                      </div>
                      {stockValue === 0 && onAddStock && (
                        <span
                          onClick={onAddStock}
                          className="text-[9px] uppercase tracking-wider text-primary-200 bg-white/10 hover:bg-white/20 px-1.5 py-0.5 rounded cursor-pointer transition-colors font-medium shrink-0">
                          + Add
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-base sm:text-xl font-bold tracking-tight truncate tabular-nums text-white ${stockValue === 0 ? "opacity-50" : ""}`}>
                      <PrivacyMask>₹{Math.round(stockValue).toLocaleString("en-IN")}</PrivacyMask>
                    </p>
                    {/* Line 3: 1D Day Change */}
                    <div className="text-[11px] font-medium mt-1.5 flex items-center">
                      {stockDayChange !== undefined ? (
                        <span className={`inline-flex items-center gap-0.5 font-semibold ${stockDayChange >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                          {stockDayChange >= 0 ? "▲ +" : "▼ "}₹{Math.round(Math.abs(stockDayChange)).toLocaleString("en-IN")}
                          {stockDayChangePct !== undefined && ` (${stockDayChangePct >= 0 ? "+" : ""}${stockDayChangePct.toFixed(2)}%)`}
                          <span className="text-white/50 text-[10px] uppercase font-bold tracking-wider ml-0.5">1D</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-white/50">Direct Equity</span>
                      )}
                    </div>
                    {/* Line 4: Total Gain (Returns) on its own separate line */}
                    <div className="text-[11px] font-bold mt-1 min-h-[16px] flex items-center">
                      {stockProfit !== undefined && (stockValue > 0 || stockProfit !== 0) ? (
                        <span className={`tabular-nums ${stockProfit >= 0 ? "text-emerald-300" : "text-rose-300"}`} title="Total Gain & Return %">
                          {stockProfit >= 0 ? "+" : "-"}₹{Math.round(Math.abs(stockProfit)).toLocaleString("en-IN")}
                          {stockReturnPct !== undefined && ` (${stockProfit >= 0 ? "+" : ""}${stockReturnPct.toFixed(1)}%)`}
                        </span>
                      ) : (
                        <span className="text-white/40 text-[10px]">--</span>
                      )}
                    </div>
                  </div>

                  <MetricToggle
                    mode={metricMode}
                    onCycle={cycleMetric}
                    xirr={stockXirr}
                    lifetimeXirr={stockLifetimeXirr}
                    gain={stockProfit}
                    gainPct={stockReturnPct}
                    hasHolding={stockValue > 0}
                  />
                </div>
              )}

              {/* Fixed Income / FDs */}
              {showFiCard && (
                <div className="bg-white/10 dark:bg-black/25 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/10 shadow-sm flex flex-col justify-between transition-all hover:bg-white/15">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                        <p className="text-[11px] font-semibold text-primary-100 uppercase tracking-wider truncate">
                          Fixed Income
                        </p>
                      </div>
                      {fixedIncomeValue === 0 && onAddFD && (
                        <span
                          onClick={onAddFD}
                          className="text-[9px] uppercase tracking-wider text-primary-200 bg-white/10 hover:bg-white/20 px-1.5 py-0.5 rounded cursor-pointer transition-colors font-medium shrink-0">
                          + Add
                        </span>
                      )}
                    </div>
                    <p className={`text-base sm:text-xl font-bold tracking-tight truncate tabular-nums text-white ${fixedIncomeValue === 0 ? "opacity-50" : ""}`}>
                      <PrivacyMask>₹{Math.round(fixedIncomeValue || 0).toLocaleString("en-IN")}</PrivacyMask>
                    </p>
                    <div className="text-[10px] text-cyan-200/80 font-medium mt-1.5 truncate">
                      FDs · PPF · EPF · Bonds
                    </div>
                    <div className="min-h-[16px] mt-1" />
                  </div>
                  <MetricToggle
                    mode={metricMode}
                    onCycle={cycleMetric}
                    xirr={fiXirr}
                    lifetimeXirr={fiXirr}
                    gain={fiProfit}
                    gainPct={fiReturnPct}
                    hasHolding={(fixedIncomeValue || 0) > 0}
                  />
                </div>
              )}

              {/* Gold & Precious Metals */}
              {showGoldCard && (
                <div className="bg-white/10 dark:bg-black/25 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/10 shadow-sm flex flex-col justify-between transition-all hover:bg-white/15">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                        <p className="text-[11px] font-semibold text-primary-100 uppercase tracking-wider truncate">
                          Gold &amp; Bullion
                        </p>
                      </div>
                      {goldValue === 0 && onAddGold && (
                        <span
                          onClick={onAddGold}
                          className="text-[9px] uppercase tracking-wider text-primary-200 bg-white/10 hover:bg-white/20 px-1.5 py-0.5 rounded cursor-pointer transition-colors font-medium shrink-0">
                          + Add
                        </span>
                      )}
                    </div>
                    <p className={`text-base sm:text-xl font-bold tracking-tight truncate tabular-nums text-white ${goldValue === 0 ? "opacity-50" : ""}`}>
                      <PrivacyMask>₹{Math.round(goldValue || 0).toLocaleString("en-IN")}</PrivacyMask>
                    </p>
                    <div className="text-[10px] text-amber-200/80 font-medium mt-1.5 truncate">
                      SGB · Physical · Digital
                    </div>
                    <div className="min-h-[16px] mt-1" />
                  </div>
                  <MetricToggle
                    mode={metricMode}
                    onCycle={cycleMetric}
                    xirr={goldXirr}
                    lifetimeXirr={goldXirr}
                    gain={goldProfit}
                    gainPct={goldReturnPct}
                    hasHolding={(goldValue || 0) > 0}
                  />
                </div>
              )}

              {/* Real Estate */}
              {showReCard && (
                <div className="bg-white/10 dark:bg-black/25 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/10 shadow-sm flex flex-col justify-between transition-all hover:bg-white/15">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                        <p className="text-[11px] font-semibold text-primary-100 uppercase tracking-wider truncate">
                          Real Estate
                        </p>
                      </div>
                      {realEstateValue === 0 && onAddRealEstate && (
                        <span
                          onClick={onAddRealEstate}
                          className="text-[9px] uppercase tracking-wider text-primary-200 bg-white/10 hover:bg-white/20 px-1.5 py-0.5 rounded cursor-pointer transition-colors font-medium shrink-0">
                          + Add
                        </span>
                      )}
                    </div>
                    <p className={`text-base sm:text-xl font-bold tracking-tight truncate tabular-nums text-white ${realEstateValue === 0 ? "opacity-50" : ""}`}>
                      <PrivacyMask>₹{Math.round(realEstateValue || 0).toLocaleString("en-IN")}</PrivacyMask>
                    </p>
                    <div className="text-[10px] text-rose-200/80 font-medium mt-1.5 truncate">
                      Properties &amp; Lands
                    </div>
                    <div className="min-h-[16px] mt-1" />
                  </div>
                  <MetricToggle
                    mode={metricMode}
                    onCycle={cycleMetric}
                    xirr={reXirr}
                    lifetimeXirr={reXirr}
                    gain={reProfit}
                    gainPct={reReturnPct}
                    hasHolding={(realEstateValue || 0) > 0}
                  />
                </div>
              )}

              {/* ULIPs (BUG-106) */}
              {showUlipCard && (
                <div className="bg-white/10 dark:bg-black/25 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/10 shadow-sm flex flex-col justify-between transition-all hover:bg-white/15">
                  <div>
                    <div className="flex items-center gap-1.5 min-w-0 mb-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" />
                      <p className="text-[11px] font-semibold text-primary-100 uppercase tracking-wider truncate">ULIPs</p>
                    </div>
                    <p className="text-base sm:text-xl font-bold tracking-tight truncate tabular-nums text-white">
                      <PrivacyMask>₹{Math.round(ulipValue).toLocaleString("en-IN")}</PrivacyMask>
                    </p>
                    <div className="text-[10px] text-violet-200/80 font-medium mt-1.5 truncate">Unit-linked insurance</div>
                    <div className="min-h-[16px] mt-1" />
                  </div>
                  <MetricToggle
                    mode={metricMode}
                    onCycle={cycleMetric}
                    xirr={ulipXirr}
                    lifetimeXirr={ulipXirr}
                    gain={ulipProfit}
                    gainPct={ulipReturnPct}
                    hasHolding={ulipValue > 0}
                  />
                </div>
              )}

              {/* NPS (BUG-092) */}
              {showNpsCard && (
                <div className="bg-white/10 dark:bg-black/25 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/10 shadow-sm flex flex-col justify-between transition-all hover:bg-white/15">
                  <div>
                    <div className="flex items-center gap-1.5 min-w-0 mb-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
                      <p className="text-[11px] font-semibold text-primary-100 uppercase tracking-wider truncate">NPS</p>
                    </div>
                    <p className="text-base sm:text-xl font-bold tracking-tight truncate tabular-nums text-white">
                      <PrivacyMask>₹{Math.round(npsValue).toLocaleString("en-IN")}</PrivacyMask>
                    </p>
                    <div className="text-[10px] text-sky-200/80 font-medium mt-1.5 truncate">National Pension System</div>
                    <div className="min-h-[16px] mt-1" />
                  </div>
                  <MetricToggle
                    mode={metricMode}
                    onCycle={cycleMetric}
                    xirr={npsXirr}
                    lifetimeXirr={npsXirr}
                    gain={npsProfit}
                    gainPct={npsReturnPct}
                    hasHolding={npsValue > 0}
                  />
                </div>
              )}
              {/* PMS & AIF (BUG-117) */}
              {showAltCard && (
                <div className="bg-white/10 dark:bg-black/25 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/10 shadow-sm flex flex-col justify-between transition-all hover:bg-white/15">
                  <div>
                    <div className="flex items-center gap-1.5 min-w-0 mb-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
                      <p className="text-[11px] font-semibold text-primary-100 uppercase tracking-wider truncate">PMS & AIF</p>
                    </div>
                    <p className="text-base sm:text-xl font-bold tracking-tight truncate tabular-nums text-white">
                      <PrivacyMask>₹{Math.round(altValue).toLocaleString("en-IN")}</PrivacyMask>
                    </p>
                    <div className="text-[10px] text-orange-200/80 font-medium mt-1.5 truncate">Portfolio managers & AIFs</div>
                    <div className="min-h-[16px] mt-1" />
                  </div>
                  <MetricToggle
                    mode={metricMode}
                    onCycle={cycleMetric}
                    xirr={altXirr}
                    lifetimeXirr={altXirr}
                    gain={altProfit}
                    gainPct={altReturnPct}
                    hasHolding={altValue > 0}
                  />
                </div>
              )}
            </div>
            {addMore.length > 0 && (
              <div className="mt-2.5 sm:mt-3.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-primary-100/80 mr-0.5">Also track:</span>
                {addMore.map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={a.onClick || undefined}
                    className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 transition-colors"
                  >
                    + {a.label}
                  </button>
                ))}
              </div>
            )}
            </>
          );
        })()}
      </div>
    </Card>
    </>
  );
}
