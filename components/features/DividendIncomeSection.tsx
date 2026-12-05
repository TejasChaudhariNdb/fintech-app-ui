"use client";

// BUG-133 Tax page: dividends and REIT / InvIT payouts recorded on stocks (Corporate action → Payout), per
// financial year. Taxed at the slab rate as income from other sources.
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Banknote, Loader2, Info } from "lucide-react";
import { api, DividendIncomeSummary } from "@/lib/api";
import { useProfile } from "@/context/ProfileContext";
import PrivacyMask from "@/components/ui/PrivacyMask";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export default function DividendIncomeSection({ financialYear }: { financialYear: string }) {
  const { activeProfileId } = useProfile();
  const [data, setData] = useState<DividendIncomeSummary | null>(null);
  const key = `${financialYear}|${activeProfileId}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== key; // derived, so a year / profile change shows the loader without a sync setState

  useEffect(() => {
    let cancelled = false;
    api
      .getDividendIncome(financialYear)
      .then((d) => !cancelled && setData(d))
      .catch((e) => console.error("Failed to load dividend income", e))
      .finally(() => !cancelled && setLoadedKey(key));
    return () => {
      cancelled = true;
    };
  }, [financialYear, activeProfileId, key]);

  if (loading) {
    return (
      <div className="p-6 rounded-3xl bg-white dark:bg-[#0F1219] border border-neutral-200/80 dark:border-white/5 flex items-center gap-2 text-sm text-neutral-500">
        <Loader2 size={16} className="animate-spin" /> Loading dividend income…
      </div>
    );
  }
  if (!data) return null;

  const fyLabel = data.financial_year === "All-Time" ? "all years up to today" : `FY ${data.financial_year}`;
  const showOwner = activeProfileId === "all";

  return (
    <div className="bg-white dark:bg-[#0F1219] rounded-3xl border border-neutral-200/80 dark:border-white/5 shadow-xs p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Banknote size={18} />
          </div>
          <div>
            <h2 className="text-base font-bold text-neutral-900 dark:text-white">Dividend income</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Dividends and REIT / InvIT payouts for {fyLabel}. Taxed at your slab rate.
            </p>
          </div>
        </div>
        {data.payouts > 0 && (
          <div className="text-right">
            <div className="text-xl font-black text-neutral-900 dark:text-white tabular-nums"><PrivacyMask>{inr(data.total)}</PrivacyMask></div>
            <div className="text-[11px] text-neutral-500">{data.payouts} payout{data.payouts === 1 ? "" : "s"}</div>
          </div>
        )}
      </div>

      {data.stocks.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-neutral-500 border-b border-neutral-100 dark:border-white/5">
                <th className="py-2 pr-3">Stock</th>
                {showOwner && <th className="py-2 pr-3">Owner</th>}
                <th className="py-2 pr-3 text-right">Payouts</th>
                <th className="py-2 pr-3 text-right">Last received</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-white/5">
              {data.stocks.map((r) => (
                <tr key={`${r.symbol}_${r.profile_id}`}>
                  <td className="py-2 pr-3">
                    <div className="font-medium text-neutral-900 dark:text-white">{r.name}</div>
                    {r.name !== r.symbol && <div className="text-[11px] text-neutral-400">{r.symbol}</div>}
                  </td>
                  {showOwner && <td className="py-2 pr-3 text-neutral-600 dark:text-neutral-300">{r.owner}</td>}
                  <td className="py-2 pr-3 text-right tabular-nums text-neutral-600 dark:text-neutral-300">{r.payouts}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-neutral-600 dark:text-neutral-300">{r.last_date || "--"}</td>
                  <td className="py-2 text-right font-bold tabular-nums text-neutral-900 dark:text-white"><PrivacyMask>{inr(r.amount)}</PrivacyMask></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-start gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
        <Info size={13} className="shrink-0 mt-0.5" />
        <p>
          {data.payouts === 0 ? "No dividends recorded for this year. " : ""}
          Record a dividend on a stock with Corporate action → <strong>Payout</strong> (amount received and date) from{" "}
          <Link href="/holdings/stocks" className="text-sky-600 dark:text-sky-400 font-semibold underline">Stocks</Link>.
          Check the total against your AIS / Form 26AS.
        </p>
      </div>
    </div>
  );
}
