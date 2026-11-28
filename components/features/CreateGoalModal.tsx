"use client";
import { useState, useEffect } from "react";
import Modal from "../ui/Modal";
import Input from "../ui/Input";
import Button from "../ui/Button";
import { api } from "@/lib/api";
import { Plus, Trash2, AlertCircle } from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { GOAL_ICONS } from "./GoalCard";
import { formatCompactINR } from "@/lib/utils";
import Select from "@/components/ui/Select";
import { formatAmountHint } from "@/components/ui/AmountHint";

interface CreateGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  goalToEdit?: any; // Add goalToEdit prop
}

export default function CreateGoalModal({
  isOpen,
  onClose,
  onSuccess,
  goalToEdit,
}: CreateGoalModalProps) {
  const { profiles, activeProfileId } = useProfile();
  const [goalType, setGoalType] = useState<"PERSONAL" | "FAMILY">("PERSONAL");
  const [selectedProfileId, setSelectedProfileId] = useState<string>("");
  const [prevTargetId, setPrevTargetId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [assetTab, setAssetTab] = useState<"mf" | "stock" | "fi">("mf");

  const [formData, setFormData] = useState({
    name: "",
    target_amount: "",
    target_year: "",
    icon: "target",
    linked_schemes: [] as { scheme_id: number; contribution_amount: string }[],
    linked_equities: [] as { holding_id: number; symbol: string }[],
    linked_fixed_incomes: [] as { holding_id: number }[],
  });

  const [availableSchemes, setAvailableSchemes] = useState<any[]>([]);
  const [availableStocks, setAvailableStocks] = useState<any[]>([]);
  const [availableFixedIncomes, setAvailableFixedIncomes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = async (targetProfileId: string) => {
    try {
      const [schemes, equityData, fiData] = await Promise.all([
        api.fetch(`/portfolio/schemes?profile_id=${targetProfileId}`),
        api.fetch(`/equity/summary?profile_id=${targetProfileId}`),
        api.fetch(`/fixed-income/holdings?profile_id=${targetProfileId}`).catch(() => null),
      ]);
      setAvailableSchemes(schemes || []);
      setAvailableStocks(equityData?.holdings || []);
      setAvailableFixedIncomes(fiData?.holdings || []);
    } catch (err) {
      console.error(err);
    }
  };

  // Initialize selectedProfileId and goalType when modal opens or goalToEdit changes
  useEffect(() => {
    if (isOpen) {
      if (goalToEdit) {
        setGoalType(goalToEdit.goal_type || "PERSONAL");
        const editProfileId = goalToEdit.profile_id ? String(goalToEdit.profile_id) : "";
        setSelectedProfileId(editProfileId);
        
        setFormData({
          name: goalToEdit.name,
          target_amount:
            goalToEdit.target_amount !== null && goalToEdit.target_amount !== undefined
              ? goalToEdit.target_amount.toString()
              : "",
          target_year:
            goalToEdit.target_year !== null && goalToEdit.target_year !== undefined
              ? goalToEdit.target_year.toString()
              : "",
          icon: goalToEdit.icon || "target",
          linked_schemes: (goalToEdit.linked_schemes || []).map((ls: any) => ({
            scheme_id: Number(ls.scheme_id || ls.id),
            contribution_amount: (ls.contribution ?? 0).toString(),
          })),
          linked_equities: goalToEdit.linked_equities
            ? goalToEdit.linked_equities.map((le: any) => ({
                holding_id: Number(le.holding_id),
                symbol: le.symbol,
              }))
            : [],
          linked_fixed_incomes: (goalToEdit.linked_fixed_incomes || []).map((lf: any) => ({
            holding_id: Number(lf.holding_id),
          })),
        });
        setPrevTargetId(goalToEdit.goal_type === "FAMILY" ? "all" : editProfileId);
      } else {
        const initialType = activeProfileId === "all" ? "FAMILY" : "PERSONAL";
        setGoalType(initialType);
        const initialProfileId = activeProfileId === "all" 
          ? (profiles[0]?.id ? String(profiles[0].id) : "")
          : activeProfileId;
        setSelectedProfileId(initialProfileId);
        
        setFormData({
          name: "",
          target_amount: "",
          target_year: "",
          icon: "target",
          linked_schemes: [],
          linked_equities: [],
          linked_fixed_incomes: [],
        });
        setPrevTargetId(initialType === "FAMILY" ? "all" : initialProfileId);
      }
      setAssetTab("mf");
    }
  }, [isOpen, goalToEdit, activeProfileId, profiles]);

  // Load schemes/stocks based on goalType and selectedProfileId
  useEffect(() => {
    if (isOpen) {
      const targetId = goalType === "FAMILY" ? "all" : selectedProfileId;
      if (targetId) {
        loadData(targetId);
        
        // Only clear if the user manually switched scope after modal opened
        if (prevTargetId !== null && String(prevTargetId) !== String(targetId)) {
          setFormData((prev) => ({
            ...prev,
            linked_schemes: [],
            linked_equities: [],
            linked_fixed_incomes: [],
          }));
        }
        setPrevTargetId(String(targetId));
      }
    }
  }, [goalType, selectedProfileId, isOpen]);

  // Helper to group schemes by profile name
  const getGroupedSchemes = () => {
    const grouped: { [key: string]: typeof availableSchemes } = {};
    if (goalType === "PERSONAL") {
      const pName = profiles.find((p) => String(p.id) === selectedProfileId)?.name || "Self";
      grouped[pName] = (availableSchemes || []).map((s) => ({
        ...s,
        scheme_id: Number(s.scheme_id || s.id),
        current_value: s.current_value ?? s.current ?? 0,
      }));
    } else {
      // FAMILY Goal
      (availableSchemes || []).forEach((s) => {
        if (s.profile_breakdown && s.profile_breakdown.length > 0) {
          s.profile_breakdown.forEach((pb: any) => {
            const pName = pb.profile_name || "Self";
            if (!grouped[pName]) grouped[pName] = [];
            const sid = Number(pb.scheme_id || s.scheme_id || s.id);
            if (!grouped[pName].find((item) => Number(item.scheme_id) === sid)) {
              grouped[pName].push({
                ...s,
                scheme_id: sid,
                current_value: pb.current_value ?? s.current ?? 0,
              });
            }
          });
        } else {
          const pName = "Self";
          if (!grouped[pName]) grouped[pName] = [];
          const sid = Number(s.scheme_id || s.id);
          if (!grouped[pName].find((item) => Number(item.scheme_id) === sid)) {
            grouped[pName].push({
              ...s,
              scheme_id: sid,
              current_value: s.current_value ?? s.current ?? 0,
            });
          }
        }
      });
    }
    return grouped;
  };

  // Helper to group stocks by profile name
  const getGroupedStocks = () => {
    const grouped: { [key: string]: typeof availableStocks } = {};
    if (goalType === "PERSONAL") {
      const pName = profiles.find((p) => String(p.id) === selectedProfileId)?.name || "Self";
      grouped[pName] = availableStocks;
    } else {
      // FAMILY Goal
      availableStocks.forEach((s) => {
        if (s.profile_breakdown && s.profile_breakdown.length > 0) {
          s.profile_breakdown.forEach((pb: any) => {
            const pName = pb.profile_name || "Self";
            if (!grouped[pName]) grouped[pName] = [];
            const hid = Number(pb.holding_id || s.id);
            if (!grouped[pName].find((item) => Number(item.id) === hid)) {
              grouped[pName].push({
                ...s,
                id: hid,
                value: pb.value ?? s.value ?? 0,
              });
            }
          });
        } else {
          const pName = "Self";
          if (!grouped[pName]) grouped[pName] = [];
          const hid = Number(s.id);
          if (!grouped[pName].find((item) => Number(item.id) === hid)) {
            grouped[pName].push(s);
          }
        }
      });
    }
    return grouped;
  };

  const addSchemeLink = () => {
    const allSchemeItems = Object.values(getGroupedSchemes()).flat();
    if (allSchemeItems.length === 0) return;
    const available = allSchemeItems.filter(
      (item) => !formData.linked_schemes.find((l) => Number(l.scheme_id) === Number(item.scheme_id))
    );
    const itemToAdd = available.length > 0 ? available[0] : allSchemeItems[0];
    setFormData((prev) => ({
      ...prev,
      linked_schemes: [
        ...prev.linked_schemes,
        { scheme_id: Number(itemToAdd.scheme_id), contribution_amount: "0" },
      ],
    }));
  };

  const addStockLink = () => {
    const allStockItems = Object.values(getGroupedStocks()).flat();
    if (allStockItems.length === 0) return;
    const available = allStockItems.filter(
      (item) => !formData.linked_equities.find((l) => Number(l.holding_id) === Number(item.id))
    );
    const itemToAdd = available.length > 0 ? available[0] : allStockItems[0];
    setFormData((prev) => ({
      ...prev,
      linked_equities: [
        ...prev.linked_equities,
        { holding_id: Number(itemToAdd.id), symbol: itemToAdd.symbol },
      ],
    }));
  };

  const addFixedIncomeLink = () => {
    const unlinked = availableFixedIncomes.filter(
      (h) => !formData.linked_fixed_incomes.find((l) => l.holding_id === Number(h.id))
    );
    if (unlinked.length === 0) return;
    setFormData((prev) => ({
      ...prev,
      linked_fixed_incomes: [...prev.linked_fixed_incomes, { holding_id: Number(unlinked[0].id) }],
    }));
  };

  const updateFixedIncomeLink = (index: number, holdingId: string) => {
    setFormData((prev) => {
      const links = [...prev.linked_fixed_incomes];
      links[index] = { holding_id: Number(holdingId) };
      return { ...prev, linked_fixed_incomes: links };
    });
  };

  const removeFixedIncomeLink = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      linked_fixed_incomes: prev.linked_fixed_incomes.filter((_, i) => i !== index),
    }));
  };

  const fixedIncomeLabel = (h: any) =>
    `${h.institution_name} ${String(h.deposit_type || "").replace(/_/g, " ")} · ${formatCompactINR(Number(h.current_value ?? 0))}`;

  const removeSchemeLink = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      linked_schemes: prev.linked_schemes.filter((_, i) => i !== index),
    }));
  };

  const removeStockLink = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      linked_equities: prev.linked_equities.filter((_, i) => i !== index),
    }));
  };

  const updateSchemeLink = (index: number, field: string, value: any) => {
    setFormData((prev) => {
      const newLinks = [...prev.linked_schemes];
      newLinks[index] = {
        ...newLinks[index],
        [field]: field === "scheme_id" ? Number(value) : value,
      };
      return { ...prev, linked_schemes: newLinks };
    });
  };

  const updateStockLink = (index: number, holdingId: string) => {
    const parsedId = Number(holdingId);
    if (isNaN(parsedId)) return;
    
    let foundSymbol = "";
    for (const s of availableStocks) {
      if (s.id === parsedId) {
        foundSymbol = s.symbol;
        break;
      }
      if (s.profile_breakdown) {
        const foundPb = s.profile_breakdown.find((pb: any) => pb.holding_id === parsedId);
        if (foundPb) {
          foundSymbol = s.symbol;
          break;
        }
      }
    }

    setFormData((prev) => {
      const newLinks = [...prev.linked_equities];
      newLinks[index] = {
        holding_id: parsedId,
        symbol: foundSymbol,
      };
      return { ...prev, linked_equities: newLinks };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      const finalProfileId = goalType === "PERSONAL"
        ? (selectedProfileId ? Number(selectedProfileId) : (profiles[0]?.id ? Number(profiles[0].id) : null))
        : null;

      if (goalType === "PERSONAL" && !finalProfileId) {
        setErrorMessage("Please select a profile owner for this personal goal");
        setLoading(false);
        return;
      }

      const payload = {
        name: formData.name.trim(),
        target_amount: formData.target_amount ? parseFloat(formData.target_amount) : null,
        target_year: formData.target_year ? parseInt(formData.target_year) : null,
        icon: formData.icon,
        goal_type: goalType,
        profile_id: finalProfileId,
        linked_schemes: formData.linked_schemes.map((l) => ({
          scheme_id: Number(l.scheme_id),
          contribution_amount: parseFloat(l.contribution_amount) || 0,
        })),
        linked_equities: formData.linked_equities.map((l) => ({
          holding_id: Number(l.holding_id),
        })),
        linked_fixed_incomes: formData.linked_fixed_incomes.map((l) => ({
          holding_id: Number(l.holding_id),
        })),
      };

      if (goalToEdit) {
        await api.updateGoal(goalToEdit.id, payload);
      } else {
        await api.createGoal(payload);
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err?.message || "Failed to save goal");
    } finally {
      setLoading(false);
    }
  };

  const currentYear = new Date().getFullYear();
  const targetNum = parseFloat(formData.target_amount) || 0;
  const yearNum = parseInt(formData.target_year) || 0;
  const yearsAway = yearNum ? yearNum - currentYear : null;

  // Live value of what is linked, from the same lists the pickers show.
  const schemeItems = Object.values(getGroupedSchemes()).flat();
  const stockItems = Object.values(getGroupedStocks()).flat();
  const linkedValue =
    formData.linked_schemes.reduce((sum, l) => {
      const s = schemeItems.find((i) => Number(i.scheme_id) === Number(l.scheme_id));
      return sum + Number(s?.current_value ?? s?.current ?? 0);
    }, 0) +
    formData.linked_equities.reduce((sum, l) => {
      const s = stockItems.find((i) => Number(i.id) === Number(l.holding_id));
      return sum + Number(s?.value ?? 0);
    }, 0) +
    formData.linked_fixed_incomes.reduce((sum, l) => {
      const h = availableFixedIncomes.find((i) => Number(i.id) === Number(l.holding_id));
      return sum + Number(h?.current_value ?? 0);
    }, 0);
  const linkedSip = formData.linked_schemes.reduce((sum, l) => sum + (parseFloat(l.contribution_amount) || 0), 0);
  const linkedCount =
    formData.linked_schemes.length + formData.linked_equities.length + formData.linked_fixed_incomes.length;

  const tabs = [
    { key: "mf" as const, label: "Funds", count: formData.linked_schemes.length },
    { key: "stock" as const, label: "Stocks", count: formData.linked_equities.length },
    { key: "fi" as const, label: "Fixed income", count: formData.linked_fixed_incomes.length },
  ];

  const sectionTitle = (n: number, title: string, hint?: string) => (
    <div className="mb-3 flex items-baseline gap-2">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-500/15 text-[11px] font-bold text-primary-600 dark:text-primary-400">
        {n}
      </span>
      <h3 className="text-sm font-bold text-neutral-900 dark:text-white">{title}</h3>
      {hint && <span className="text-xs text-neutral-400">{hint}</span>}
    </div>
  );

  const rowClass =
    "flex items-start gap-2 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] p-2.5";
  const pickerClass =
    "w-full bg-white dark:bg-[#151A23] border border-neutral-200 dark:border-white/10 rounded-lg px-3 py-2.5 text-sm text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500/30";
  const removeBtn = (onClick: () => void, what: string) => (
    <button
      type="button"
      aria-label={`Remove ${what}`}
      onClick={onClick}
      className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10"
    >
      <Trash2 size={16} />
    </button>
  );
  const addBtn = (label: string, onClick: () => void, emptyText: string, available: boolean) =>
    available ? (
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-neutral-300 dark:border-white/15 py-2.5 text-sm font-semibold text-neutral-500 hover:border-primary-400 hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
      >
        <Plus size={16} /> {label}
      </button>
    ) : (
      <p className="rounded-xl bg-neutral-50 dark:bg-white/[0.03] px-3 py-3 text-center text-xs text-neutral-500">{emptyText}</p>
    );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={goalToEdit ? "Edit goal" : "New goal"}>
      <form onSubmit={handleSubmit} className="space-y-7">
        {errorMessage && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
            <AlertCircle size={16} className="shrink-0 text-rose-500" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* 1. The goal */}
        <section>
          {sectionTitle(1, "What are you saving for?")}

          {!goalToEdit && !formData.name && (
            <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
              {PRESETS.map((p) => {
                const { icon: I } = GOAL_ICONS[p.icon];
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, name: p.name, icon: p.icon }))}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:border-primary-400 hover:text-primary-600 dark:hover:text-primary-400"
                  >
                    <I size={13} /> {p.name}
                  </button>
                );
              })}
            </div>
          )}

          <Input
            aria-label="Goal name"
            placeholder="e.g. Dream house, Aarav's college"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            maxLength={60}
          />

          <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8" role="radiogroup" aria-label="Goal icon">
            {Object.entries(GOAL_ICONS).map(([key, { icon: I, tint, label }]) => {
              const on = formData.icon === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={label}
                  title={label}
                  onClick={() => setFormData({ ...formData, icon: key })}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[10px] font-semibold transition-all ${
                    on
                      ? "border-primary-500 bg-primary-500/10 text-primary-600 dark:text-primary-400 ring-2 ring-primary-500/20"
                      : "border-neutral-200 dark:border-white/10 text-neutral-500 hover:border-neutral-300 dark:hover:border-white/20"
                  }`}
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tint}`}>
                    <I size={17} />
                  </span>
                  {label}
                </button>
              );
            })}
          </div>

          {/* Whose goal */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="flex rounded-xl bg-neutral-100 dark:bg-white/5 p-1" role="radiogroup" aria-label="Goal for">
              {(["PERSONAL", "FAMILY"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={goalType === t}
                  onClick={() => {
                    setGoalType(t);
                    if (t === "PERSONAL" && !selectedProfileId && profiles.length > 0) {
                      setSelectedProfileId(String(profiles[0].id));
                    }
                  }}
                  className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all ${
                    goalType === t
                      ? "bg-white dark:bg-[#1A1F2B] text-primary-600 dark:text-primary-400 shadow-sm"
                      : "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
                  }`}
                >
                  {t === "PERSONAL" ? "One person" : "Whole family"}
                </button>
              ))}
            </div>
            {goalType === "PERSONAL" ? (
              <Select
                aria-label="Whose goal"
                value={selectedProfileId}
                onChange={(e) => setSelectedProfileId(e.target.value)}
                className={pickerClass}
              >
                <option value="" disabled>Choose person</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.relation})
                  </option>
                ))}
              </Select>
            ) : (
              <p className="self-center text-xs text-neutral-500">You can link investments from anyone in the family.</p>
            )}
          </div>
        </section>

        {/* 2. Target */}
        <section>
          {sectionTitle(2, "Target", "optional")}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Input
                aria-label="Target amount in rupees"
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="Amount (₹)"
                value={formData.target_amount}
                onChange={(e) => setFormData({ ...formData, target_amount: e.target.value })}
              />
              <p className="ml-1 mt-1 h-4 text-xs text-neutral-500">{formatAmountHint(targetNum) ?? ""}</p>
            </div>
            <div>
              <Input
                aria-label="Target year"
                type="number"
                inputMode="numeric"
                min={currentYear}
                max={currentYear + 60}
                placeholder="Year"
                value={formData.target_year}
                onChange={(e) => setFormData({ ...formData, target_year: e.target.value })}
              />
              <p className="ml-1 mt-1 h-4 text-xs text-neutral-500">
                {yearsAway !== null && yearsAway > 0 ? `in ${yearsAway} year${yearsAway === 1 ? "" : "s"}` : yearsAway !== null && yearsAway <= 0 && yearNum > 999 ? "This year or past" : ""}
              </p>
            </div>
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {[3, 5, 10, 15, 20].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setFormData({ ...formData, target_year: String(currentYear + n) })}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                  yearNum === currentYear + n
                    ? "bg-primary-500 text-white"
                    : "bg-neutral-100 dark:bg-white/5 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/10"
                }`}
              >
                {n} yrs
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-neutral-400">Leave blank for a flexible savings bucket.</p>
        </section>

        {/* 3. Fund it */}
        <section>
          {sectionTitle(3, "Link investments")}

          <div className="mb-3 flex rounded-xl bg-neutral-100 dark:bg-white/5 p-1" role="tablist" aria-label="Investment type">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={assetTab === t.key}
                onClick={() => setAssetTab(t.key)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                  assetTab === t.key
                    ? "bg-white dark:bg-[#1A1F2B] text-primary-600 dark:text-primary-400 shadow-sm"
                    : "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
                }`}
              >
                {t.label}
                {t.count > 0 && (
                  <span className="rounded-full bg-primary-500 px-1.5 text-[10px] leading-4 text-white">{t.count}</span>
                )}
              </button>
            ))}
          </div>

          <div className="space-y-2" role="tabpanel">
            {assetTab === "mf" && (
              <>
                {formData.linked_schemes.map((link, index) => (
                  <div key={index} className={rowClass}>
                    <div className="min-w-0 flex-1 space-y-2">
                      <Select
                        aria-label="Fund"
                        value={link.scheme_id || ""}
                        onChange={(e) => updateSchemeLink(index, "scheme_id", e.target.value)}
                        className={pickerClass}
                      >
                        <option value="" disabled>Select fund</option>
                        {Object.entries(getGroupedSchemes()).map(([profileName, schemes]) => (
                          <optgroup key={profileName} label={profileName}>
                            {schemes.map((s) => (
                              <option key={s.scheme_id} value={s.scheme_id}>
                                {s.scheme} · {formatCompactINR(Number(s.current_value ?? s.current ?? 0))}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                      <label className="flex items-center gap-2 text-xs text-neutral-500">
                        <span className="shrink-0">Monthly SIP for this goal ₹</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          className="w-full min-w-0 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#151A23] px-2.5 py-1.5 text-sm text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500/30"
                          placeholder="0"
                          value={link.contribution_amount === "0" ? "" : link.contribution_amount}
                          onChange={(e) => updateSchemeLink(index, "contribution_amount", e.target.value)}
                        />
                      </label>
                    </div>
                    {removeBtn(() => removeSchemeLink(index), "fund")}
                  </div>
                ))}
                {addBtn("Add fund", addSchemeLink, "No mutual funds found for this person.", schemeItems.length > 0)}
              </>
            )}

            {assetTab === "stock" && (
              <>
                {formData.linked_equities.map((link, index) => (
                  <div key={index} className={rowClass}>
                    <div className="min-w-0 flex-1">
                      <Select
                        aria-label="Stock"
                        value={link.holding_id || ""}
                        onChange={(e) => updateStockLink(index, e.target.value)}
                        className={pickerClass}
                      >
                        <option value="" disabled>Select stock</option>
                        {Object.entries(getGroupedStocks()).map(([profileName, stocks]) => (
                          <optgroup key={profileName} label={profileName}>
                            {stocks.map((s) => (
                              <option key={s.id || s.symbol} value={s.id || s.symbol}>
                                {s.symbol} · {formatCompactINR(Number(s.value ?? 0))}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                    </div>
                    {removeBtn(() => removeStockLink(index), "stock")}
                  </div>
                ))}
                {addBtn("Add stock", addStockLink, "No stocks found for this person.", availableStocks.length > 0)}
              </>
            )}

            {assetTab === "fi" && (
              <>
                {formData.linked_fixed_incomes.map((link, index) => (
                  <div key={index} className={rowClass}>
                    <div className="min-w-0 flex-1">
                      <Select
                        aria-label="Fixed income holding"
                        value={link.holding_id || ""}
                        onChange={(e) => updateFixedIncomeLink(index, e.target.value)}
                        className={pickerClass}
                      >
                        <option value="" disabled>Select FD, RD, PPF…</option>
                        {Object.entries(
                          availableFixedIncomes.reduce((acc: Record<string, any[]>, h) => {
                            (acc[h.profile_name || "Self"] ||= []).push(h);
                            return acc;
                          }, {})
                        ).map(([profileName, items]) => (
                          <optgroup key={profileName} label={profileName}>
                            {items.map((h) => (
                              <option key={h.id} value={h.id}>
                                {fixedIncomeLabel(h)}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                    </div>
                    {removeBtn(() => removeFixedIncomeLink(index), "fixed income")}
                  </div>
                ))}
                {addBtn(
                  "Add FD, RD or PPF",
                  addFixedIncomeLink,
                  "No fixed income found for this person.",
                  availableFixedIncomes.length > formData.linked_fixed_incomes.length
                )}
              </>
            )}
          </div>
        </section>

        {/* Summary + save, kept in view at the bottom of the sheet */}
        <div className="sticky -bottom-4 -mx-6 -mb-4 border-t border-neutral-100 dark:border-white/5 bg-white/95 dark:bg-[#151A23]/95 px-6 pb-4 pt-3 backdrop-blur">
          {linkedCount > 0 && (
            <div className="mb-3">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-neutral-500">
                  {linkedCount} linked · <span className="font-semibold text-neutral-800 dark:text-neutral-200">{formatCompactINR(linkedValue)}</span>
                  {linkedSip > 0 && <> · {formatCompactINR(linkedSip)}/month</>}
                </span>
                {targetNum > 0 && (
                  <span className="font-bold text-primary-600 dark:text-primary-400">
                    {Math.floor((linkedValue / targetNum) * 100)}% of target
                  </span>
                )}
              </div>
              {targetNum > 0 && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10">
                  <div className="h-full rounded-full bg-primary-500 transition-[width] duration-500" style={{ width: `${Math.min(100, (linkedValue / targetNum) * 100)}%` }} />
                </div>
              )}
            </div>
          )}
          <Button type="submit" isLoading={loading} className="w-full">
            {goalToEdit ? "Save changes" : "Create goal"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const PRESETS = [
  { name: "Emergency fund", icon: "emergency" },
  { name: "Retirement", icon: "retirement" },
  { name: "Child's education", icon: "education" },
  { name: "Dream home", icon: "home" },
  { name: "New car", icon: "car" },
  { name: "Vacation", icon: "travel" },
  { name: "Wedding", icon: "wedding" },
];
