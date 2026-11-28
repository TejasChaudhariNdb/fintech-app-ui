"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import FixedIncomeForm, { FixedIncomeFormData } from "@/components/features/FixedIncomeForm";

export default function AddDepositPage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSave = async (data: FixedIncomeFormData) => {
    setIsSubmitting(true);
    try {
      await api.addFixedIncomeHolding(data as any);
      router.push("/holdings/deposits?added=true");
    } catch (err: any) {
      alert(err?.message || "Failed to save deposit asset");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-4 sm:py-6 space-y-5">
      {/* ── TOP HEADER WITH BACK LINK ── */}
      <div className="flex items-center gap-3">
        <Link
          href="/holdings/deposits"
          className="p-2 rounded-xl bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-white/10 text-neutral-700 dark:text-neutral-200 transition-colors"
          title="Back to Fixed Income Holdings"
        >
          <ChevronLeft size={20} />
        </Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-neutral-900 dark:text-white tracking-tight">
            Add deposit
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            FD, RD, PPF, EPF, Post Office schemes or bonds
          </p>
        </div>
      </div>

      {/* Factual note: only bank deposits are DICGC-insured; corporate FDs, NCDs and corporate bonds are not. */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/[0.03] p-3.5">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
          Bank FDs and RDs are insured by DICGC up to ₹5 lakh per bank. PPF, Post Office schemes and RBI bonds are backed by the government.
          Corporate FDs, NCDs and corporate bonds are <span className="font-semibold">not insured</span>.
        </p>
      </div>

      {/* ── FORM CONTAINER CARD ── */}
      <div className="bg-white dark:bg-[#151A23] border border-neutral-200 dark:border-white/10 rounded-3xl p-5 sm:p-7 shadow-sm">
        <FixedIncomeForm
          onSave={handleSave}
          onCancel={() => router.push("/holdings/deposits")}
          isSubmitting={isSubmitting}
        />
      </div>
    </div>
  );
}
