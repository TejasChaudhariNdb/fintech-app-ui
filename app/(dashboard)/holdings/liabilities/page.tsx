"use client";

// BUG-129 liabilities v1: loans and other borrowing with the amount outstanding from the lender's
// statement. Home loans added on a property are listed read-only (edited on the Real Estate page),
// so they are never counted twice. Home subtracts the total to show net worth after loans.
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { HandCoins, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useProfile } from "@/context/ProfileContext";
import Card from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import DatePicker, { todayString } from "@/components/ui/DatePicker";
import PrivacyMask from "@/components/ui/PrivacyMask";
import Select from "@/components/ui/Select";
import AmountHint from "@/components/ui/AmountHint";

interface Liability {
  id: number;
  profile_id: number | null;
  kind: string;
  lender: string;
  outstanding: number;
  outstanding_date: string | null;
  interest_rate: number | null;
  emi: number | null;
  end_date: string | null;
  status: string;
  notes: string | null;
}
interface HomeLoan { property_id: number; profile_id: number | null; property: string; outstanding: number; interest_rate: number | null; emi: number | null }
interface Summary { count: number; other: number; home_loans: number; total: number; monthly_emi: number }

const KINDS: { id: string; label: string }[] = [
  { id: "PERSONAL", label: "Personal loan" },
  { id: "CAR", label: "Car / vehicle loan" },
  { id: "HOME", label: "Home loan (no property added)" },
  { id: "EDUCATION", label: "Education loan" },
  { id: "CREDIT_CARD", label: "Credit card" },
  { id: "GOLD", label: "Gold loan" },
  { id: "BUSINESS", label: "Business loan" },
  { id: "OTHER", label: "Other borrowing" },
];
const kindLabel = (k: string) => KINDS.find((x) => x.id === k)?.label || k;

const LABEL = "block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1";
const INPUT =
  "w-full bg-white dark:bg-[#121620] border border-neutral-200 dark:border-white/10 focus:border-red-500 rounded-xl px-3 py-2.5 text-sm text-neutral-900 dark:text-white outline-none placeholder:text-neutral-400 tabular-nums";
const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;

export default function LiabilitiesPage() {
  const { activeProfileId, profiles } = useProfile();
  const [items, setItems] = useState<Liability[]>([]);
  const [homeLoans, setHomeLoans] = useState<HomeLoan[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Liability | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getLiabilities();
      // open loans first, closed (repaid) ones at the end
      setItems([...(data?.liabilities || [])].sort((a: Liability, b: Liability) => Number(a.status === "CLOSED") - Number(b.status === "CLOSED")));
      setHomeLoans(data?.home_loans || []);
      setSummary(data?.summary || null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load loans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, activeProfileId]);

  const profileName = (id: number | null) => profiles.find((p) => p.id === id)?.name;
  const openAdd = () => { setEditing(null); setFormOpen(true); };

  const handleDelete = async (l: Liability) => {
    if (!window.confirm(`Delete ${kindLabel(l.kind)} from ${l.lender}? This cannot be undone.`)) return;
    try {
      await api.deleteLiability(l.id);
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not delete");
    }
  };

  const empty = items.length === 0 && homeLoans.length === 0;

  return (
    <div className="px-4 py-4 space-y-4 max-w-7xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl sm:text-2xl font-black text-neutral-900 dark:text-white tracking-tight">Loans</h2>
        <button
          onClick={openAdd}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs sm:text-sm shadow-sm transition-all active:scale-95"
        >
          <Plus size={16} />
          <span>Add loan</span>
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {summary && summary.count > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          <Card className="p-4 sm:p-5">
            <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium mb-1">Total outstanding</div>
            <div className="text-lg sm:text-2xl font-black text-red-600 dark:text-red-400 tabular-nums"><PrivacyMask>{inr(summary.total)}</PrivacyMask></div>
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium mb-1">Monthly EMIs</div>
            <div className="text-lg sm:text-2xl font-black text-neutral-900 dark:text-white tabular-nums"><PrivacyMask>{inr(summary.monthly_emi)}</PrivacyMask></div>
          </Card>
          <Card className="p-4 sm:p-5 col-span-2 lg:col-span-1">
            <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium mb-1">Of which home loans on a property</div>
            <div className="text-lg sm:text-2xl font-black text-neutral-900 dark:text-white tabular-nums"><PrivacyMask>{inr(summary.home_loans)}</PrivacyMask></div>
          </Card>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-neutral-500 py-10 text-center">Loading…</div>
      ) : empty ? (
        <Card className="p-8 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
            <HandCoins size={24} />
          </div>
          <div className="text-base font-bold text-neutral-900 dark:text-white">Add your loans</div>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 max-w-sm mx-auto">
            Personal, car and education loans, credit card dues and other borrowing. Home shows your net worth after loans.
          </p>
          <button onClick={openAdd} className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm">
            Add loan
          </button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((l) => {
            const closed = l.status === "CLOSED";
            const who = profiles.length > 1 ? profileName(l.profile_id) : undefined;
            return (
              <Card key={l.id} className={`p-5 space-y-3 ${closed ? "opacity-70" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white tracking-tight truncate">{l.lender}</h3>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-red-50 dark:bg-red-500/15 text-red-800 dark:text-red-300 border border-red-500/20">{kindLabel(l.kind)}</span>
                      {who && <span className="text-[10px] px-2 py-0.5 rounded-md font-medium bg-neutral-100 dark:bg-white/5 text-neutral-500">{who}</span>}
                      {closed && <span className="text-[10px] px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-white/10 text-neutral-500">Closed</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => { setEditing(l); setFormOpen(true); }} title="Edit" aria-label="Edit loan" className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10">
                      <Pencil size={15} />
                    </button>
                    <button onClick={() => handleDelete(l)} title="Delete" aria-label="Delete loan" className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-neutral-100 dark:border-white/5">
                  <div>
                    <div className="text-[10px] text-neutral-400 font-semibold uppercase tracking-wider">Outstanding</div>
                    <div className="text-base sm:text-lg font-bold text-red-600 dark:text-red-400 tabular-nums"><PrivacyMask>{inr(l.outstanding)}</PrivacyMask></div>
                  </div>
                  <div>
                    <div className="text-[10px] text-neutral-400 font-semibold uppercase tracking-wider">EMI</div>
                    <div className="text-base sm:text-lg font-bold text-neutral-700 dark:text-neutral-200 tabular-nums">{l.emi ? <PrivacyMask>{inr(l.emi)}</PrivacyMask> : "--"}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-neutral-400 font-semibold uppercase tracking-wider">Rate</div>
                    <div className="text-base sm:text-lg font-bold text-neutral-700 dark:text-neutral-200 tabular-nums">{l.interest_rate != null ? `${l.interest_rate}%` : "--"}</div>
                  </div>
                </div>
                {(l.outstanding_date || l.end_date) && (
                  <div className="text-[11px] text-neutral-400">
                    {l.outstanding_date && <>As on {l.outstanding_date}</>}
                    {l.outstanding_date && l.end_date && " · "}
                    {l.end_date && <>Ends {l.end_date}</>}
                  </div>
                )}
              </Card>
            );
          })}
          {homeLoans.map((h) => (
            <Card key={`home-${h.property_id}`} className="p-5 space-y-3">
              <div className="space-y-1 min-w-0">
                <h3 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white tracking-tight truncate">{h.property}</h3>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-500/20">Home loan on property</span>
                  {profiles.length > 1 && profileName(h.profile_id) && (
                    <span className="text-[10px] px-2 py-0.5 rounded-md font-medium bg-neutral-100 dark:bg-white/5 text-neutral-500">{profileName(h.profile_id)}</span>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-neutral-100 dark:border-white/5">
                <div>
                  <div className="text-[10px] text-neutral-400 font-semibold uppercase tracking-wider">Outstanding</div>
                  <div className="text-base sm:text-lg font-bold text-red-600 dark:text-red-400 tabular-nums"><PrivacyMask>{inr(h.outstanding)}</PrivacyMask></div>
                </div>
                <div>
                  <div className="text-[10px] text-neutral-400 font-semibold uppercase tracking-wider">EMI</div>
                  <div className="text-base sm:text-lg font-bold text-neutral-700 dark:text-neutral-200 tabular-nums">{h.emi ? <PrivacyMask>{inr(h.emi)}</PrivacyMask> : "--"}</div>
                </div>
                <div>
                  <div className="text-[10px] text-neutral-400 font-semibold uppercase tracking-wider">Rate</div>
                  <div className="text-base sm:text-lg font-bold text-neutral-700 dark:text-neutral-200 tabular-nums">{h.interest_rate != null ? `${h.interest_rate}%` : "--"}</div>
                </div>
              </div>
              <Link href="/holdings/real-estate" className="block text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                Edit on the Real Estate page →
              </Link>
            </Card>
          ))}
        </div>
      )}

      <LiabilityModal isOpen={formOpen} onClose={() => setFormOpen(false)} initial={editing} onSaved={async () => { setFormOpen(false); await load(); }} />
    </div>
  );
}

function LiabilityModal({ isOpen, onClose, initial, onSaved }: {
  isOpen: boolean;
  onClose: () => void;
  initial: Liability | null;
  onSaved: () => Promise<void>;
}) {
  const { profiles, activeProfileId } = useProfile();
  const [kind, setKind] = useState("PERSONAL");
  const [lender, setLender] = useState("");
  const [outstanding, setOutstanding] = useState("");
  const [asOn, setAsOn] = useState(todayString());
  const [rate, setRate] = useState("");
  const [emi, setEmi] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [profileId, setProfileId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const l = initial;
    setKind(l?.kind || "PERSONAL");
    setLender(l?.lender || "");
    setOutstanding(l ? String(l.outstanding) : "");
    setAsOn(l?.outstanding_date || todayString());
    setRate(l?.interest_rate != null ? String(l.interest_rate) : "");
    setEmi(l?.emi != null ? String(l.emi) : "");
    setEndDate(l?.end_date || "");
    setStatus(l?.status || "ACTIVE");
    setProfileId(String(l?.profile_id || (activeProfileId !== "all" ? activeProfileId : profiles[0]?.id || "")));
    setError(null);
    // Reset only when the modal opens, so a parent re-render never wipes what is being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleSave = async () => {
    setError(null);
    if (!lender.trim()) return setError("Please enter the lender (bank, card or person).");
    if (outstanding.trim() === "" || !(parseFloat(outstanding) >= 0)) return setError("Enter the amount still to be repaid.");
    setSaving(true);
    try {
      await api.saveLiability({
        kind,
        lender: lender.trim(),
        outstanding: parseFloat(outstanding),
        outstanding_date: asOn || null,
        interest_rate: rate.trim() === "" ? null : parseFloat(rate),
        emi: emi.trim() === "" ? null : parseFloat(emi),
        end_date: endDate || null,
        status,
        profile_id: profileId ? parseInt(profileId) : null,
      }, initial?.id);
      await onSaved();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={initial ? "Edit loan" : "Add loan"}>
      <div className="space-y-4 pb-4">
        {profiles.length > 1 && (
          <div>
            <label className={LABEL}>For</label>
            <Select value={profileId} onChange={(e) => setProfileId(e.target.value)} className={INPUT}>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.relation})</option>)}
            </Select>
          </div>
        )}
        <div>
          <label className={LABEL}>Type</label>
          <Select value={kind} onChange={(e) => setKind(e.target.value)} className={INPUT}>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </Select>
          {kind === "HOME" && (
            <p className="text-[11px] text-neutral-400 mt-1">If the property is on your Real Estate page, add the loan there instead so it isn&apos;t counted twice.</p>
          )}
        </div>
        <div>
          <label className={LABEL}>Lender</label>
          <input value={lender} onChange={(e) => setLender(e.target.value)} placeholder={kind === "CREDIT_CARD" ? "e.g. HDFC Regalia" : "e.g. SBI, Bajaj Finance"} className={INPUT} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL}>Amount outstanding (₹)</label>
            <input type="number" step="any" inputMode="decimal" value={outstanding} onChange={(e) => setOutstanding(e.target.value)} placeholder="0" className={INPUT} />
            <AmountHint value={outstanding} />
          </div>
          <div>
            <label className={LABEL}>As on</label>
            <DatePicker value={asOn} onChange={(v) => setAsOn(v)} className={INPUT} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL}>EMI per month (₹, optional)</label>
            <input type="number" step="any" inputMode="decimal" value={emi} onChange={(e) => setEmi(e.target.value)} placeholder="—" className={INPUT} />
            <AmountHint value={emi} />
          </div>
          <div>
            <label className={LABEL}>Interest rate % (optional)</label>
            <input type="number" step="any" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="—" className={INPUT} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL}>Last EMI date (optional)</label>
            <DatePicker value={endDate} onChange={(v) => setEndDate(v)} className={INPUT} />
          </div>
          <div>
            <label className={LABEL}>Status</label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className={INPUT}>
              <option value="ACTIVE">Active</option>
              <option value="CLOSED">Closed (repaid)</option>
            </Select>
          </div>
        </div>
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400">{error}</div>
        )}
        <div className="flex items-center gap-3 pt-1">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 py-3 rounded-xl border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 font-semibold text-sm">Cancel</button>
          <button type="button" onClick={handleSave} disabled={saving} className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm disabled:opacity-50">
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
