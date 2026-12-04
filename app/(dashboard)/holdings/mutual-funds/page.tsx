"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import {
  MF_CATEGORY_OPTIONS,
  EMPTY_MF_FILTERS,
  MfFilterState,
  matchesMfFilters,
  mfPlanOf,
  isMfFilterActive,
  loadMfFilters,
  saveMfFilters,
} from "@/lib/mfFilters";
import MfXirrChart from "@/components/features/MfXirrChart";
import SchemeCard from "@/components/features/SchemeCard";
import { ColumnPicker, HolderDots, HoldersLegend, SortHeader, useHiddenColumns } from "@/components/features/HoldingsTableParts";
import Card from "@/components/ui/Card";
import AppSkeleton from "@/components/ui/AppSkeleton";
import ShareStockModal from "@/components/features/ShareStockModal";
import AddTransactionModal from "@/components/features/AddTransactionModal";
import { Search, Plus, Share2, UploadCloud, Grid, List, LayoutGrid, Download, ArrowDownUp, FileSpreadsheet, Eye, EyeOff, BarChart2, CalendarClock } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import PrivacyMask from "@/components/ui/PrivacyMask";
import Toast from "@/components/ui/Toast";
import Modal from "@/components/ui/Modal";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import MutualFundJourneyChart from "@/components/features/MutualFundJourneyChart";

import OnboardingWizard from "@/components/features/OnboardingWizard";
import MutualFundsZeroState from "@/components/features/MutualFundsZeroState";
import { useProfile } from "@/context/ProfileContext";
import { rateToShow, UNDER_ONE_YEAR_NOTE } from "@/lib/returnsDisplay";
import Select from "@/components/ui/Select";
import AmountHint from "@/components/ui/AmountHint";

const COLORS = ["#10B981", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6"];
const SCHEME_CHART_LIMIT = 5;

type MfSortKey =
  | "xirr" | "cagr" | "dayChangePct" | "dayChange" | "gains" | "profit" | "value" | "name"
  | "rank" | "categoryRank" | "overallRank" | "invested" | "units" | "nav" | "avg_price";

// Compact table columns (keys are sort keys); users can hide any of them (saved per device).
const MF_COLUMNS: { key: MfSortKey; label: string }[] = [
  { key: "nav", label: "NAV" },
  { key: "units", label: "Units" },
  { key: "avg_price", label: "Avg NAV" },
  { key: "invested", label: "Invested" },
  { key: "value", label: "Current" },
  { key: "profit", label: "P&L" },
  { key: "gains", label: "Returns %" },
  { key: "dayChangePct", label: "Today" },
  { key: "xirr", label: "XIRR" },
];

export default function MutualFundsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(true);
  const { activeProfileId, profiles, refreshProfiles, changeActiveProfile } = useProfile();

  const getRelationForProfile = (profileId: number) => {
    const found = profiles.find((p) => p.id === profileId);
    return found ? found.relation : "other";
  };


  // Toast State
  const [toast, setToast] = useState({
    message: "",
    type: "info" as "success" | "error" | "loading" | "info",
    isVisible: false,
  });
  const showToast = (
    message: string,
    type: "success" | "error" | "loading" = "success",
  ) => {
    setToast({ message, type, isVisible: true });
    if (type !== "loading") {
      setTimeout(
        () => setToast((prev) => ({ ...prev, isVisible: false })),
        3000,
      );
    }
  };

  // Data State
  const [schemes, setSchemes] = useState<any[]>([]);
  const [amcAllocation, setAmcAllocation] = useState<any[]>([]);
  const [schemeAllocation, setSchemeAllocation] = useState<any[]>([]);
  const [journeyHistory, setJourneyHistory] = useState<any[] | null>(null);
  const [journeyMeta, setJourneyMeta] = useState<any>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<MfSortKey>("xirr");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  // Header click: same column flips the order; a new column starts at "desc" (High to Low, or A-Z for name).
  const toggleSort = (key: MfSortKey) => {
    if (sortBy === key) setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    else { setSortBy(key); setSortOrder("desc"); }
  };
  const { hidden: hiddenCols, toggle: toggleCol, reset: resetCols } = useHiddenColumns("mf_compact_hidden_cols");
  const [hideZeroBalance, setHideZeroBalance] = useState(false);
  // BUG-036: show only zero-value funds (to find old entries to clean up). Opposite of hideZeroBalance.
  const [showOnlyZero, setShowOnlyZero] = useState(false);
  // BUG-037: mutual fund XIRR shown on the summary cards
  const [mfXirr, setMfXirr] = useState<number | null>(null);
  // Includes funds already redeemed. Shown as a secondary line under the headline XIRR.
  const [mfLifetimeXirr, setMfLifetimeXirr] = useState<number | null>(null);
  // BUG-035: category, plan and SIF filters. Saved so they stay after navigating away.
  const [mfFilters, setMfFilters] = useState<MfFilterState>(EMPTY_MF_FILTERS);
  const [filtersLoaded, setFiltersLoaded] = useState(false);
  // BUG-040: "category" = cap size / hybrid / SIF etc. "plan" = Direct / Regular.
  const [allocationView, setAllocationView] = useState<"amc" | "scheme" | "category" | "plan">("amc");
  const [showAddTx, setShowAddTx] = useState(false);
  const [addTxInitialTab, setAddTxInitialTab] = useState<"MANUAL" | "IMPORT">("MANUAL");
  const [prefillSchemeId, setPrefillSchemeId] = useState<number | null>(null);
  const [prefillMfType, setPrefillMfType] = useState<"PURCHASE" | "REDEMPTION">(
    "PURCHASE",
  );

  // Share Modal State
  const [selectedShareStock, setSelectedShareStock] = useState<any>(null);

  // Onboarding State
  const [showImportWizard, setShowImportWizard] = useState(false);

  // Edit Scheme State
  const [editingScheme, setEditingScheme] = useState<any>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Journey State
  const [journeyRange, setJourneyRange] = useState("6M");
  const [isJourneyRefetching, setIsJourneyRefetching] = useState(false);

  // View Mode & Tax Report State
  const [holdingViewTab, setHoldingViewTab] = useState<"holdings" | "analytics">("holdings");
  const [viewMode, setViewMode] = useState<"compact" | "detailed">("detailed");
  const [selectedFy, setSelectedFy] = useState("2025-26");
  const [isDownloadingReport, setIsDownloadingReport] = useState(false);

  // BUG-038: XIRR over time, from the backend's month-end series
  const [xirrPoints, setXirrPoints] = useState<{ date: string; xirr_pct: number }[]>([]);
  const [xirrFirstInvestment, setXirrFirstInvestment] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    api
      .getMfXirrTimeseries()
      .then((res: any) => {
        if (!cancelled) {
          setXirrPoints(Array.isArray(res?.points) ? res.points : []);
          setXirrFirstInvestment(res?.first_investment ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setXirrPoints([]);
          setXirrFirstInvestment(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeProfileId]);

  // BUG-037: mutual fund XIRR for the summary cards (profile-scoped)
  useEffect(() => {
    let cancelled = false;
    api
      .getXIRR()
      .then((res: any) => {
        if (!cancelled) {
          // null = cannot be calculated, shown as "--" (decision 2, 2026-11-12)
          setMfXirr(res?.mf_xirr != null ? Number(res.mf_xirr) : null);
          setMfLifetimeXirr(res?.mf_lifetime_xirr != null ? Number(res.mf_lifetime_xirr) : null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMfXirr(null);
          setMfLifetimeXirr(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeProfileId]);

  // BUG-035: save filters only after they have been loaded, so an empty first render never overwrites them
  useEffect(() => {
    if (filtersLoaded) saveMfFilters(mfFilters);
  }, [mfFilters, filtersLoaded]);

  // BUG-044: the sort choice is saved too, so it survives opening a fund and going back
  useEffect(() => {
    if (!filtersLoaded) return;
    try {
      localStorage.setItem("mf_sort_by", sortBy);
      localStorage.setItem("mf_sort_order", sortOrder);
    } catch {
      // storage unavailable: sort still works for this visit
    }
  }, [sortBy, sortOrder, filtersLoaded]);

  // The search text survives opening a fund and going back, like the filters and sort.
  // Session storage, not local: a forgotten search must not hide funds on the next app open.
  useEffect(() => {
    if (!filtersLoaded) return;
    try {
      if (searchQuery) sessionStorage.setItem("mf_search_query", searchQuery);
      else sessionStorage.removeItem("mf_search_query");
    } catch {
      // storage unavailable: search still works for this visit
    }
  }, [searchQuery, filtersLoaded]);

  useEffect(() => {
    const savedTab = localStorage.getItem("mf_holding_view_tab");
    if (savedTab === "holdings" || savedTab === "analytics") {
      setHoldingViewTab(savedTab);
    }
    const savedMode = localStorage.getItem("holdings_view_mode");
    if (savedMode === "compact" || savedMode === "detailed") {
      setViewMode(savedMode);
    }
    const savedHideZero = localStorage.getItem("mf_hide_zero_balance");
    if (savedHideZero !== null) {
      setHideZeroBalance(savedHideZero === "true");
    }
    const savedOnlyZero = localStorage.getItem("mf_show_only_zero");
    if (savedOnlyZero !== null) {
      setShowOnlyZero(savedOnlyZero === "true");
    }
    setMfFilters(loadMfFilters());
    // BUG-044: restore the saved sort
    const savedSort = localStorage.getItem("mf_sort_by");
    const allowedSorts = [
      "xirr", "dayChangePct", "dayChange", "gains", "profit",
      "value", "name", "rank", "categoryRank", "overallRank",
      "invested", "units", "nav", "avg_price",
    ];
    if (savedSort && allowedSorts.includes(savedSort)) {
      setSortBy(savedSort as typeof sortBy);
    }
    const savedOrder = localStorage.getItem("mf_sort_order");
    if (savedOrder === "asc" || savedOrder === "desc") {
      setSortOrder(savedOrder);
    }
    try {
      const savedSearch = sessionStorage.getItem("mf_search_query");
      if (savedSearch) setSearchQuery(savedSearch);
    } catch {
      // storage unavailable: start with an empty search
    }
    setFiltersLoaded(true);
  }, []);

  const handleToggleViewMode = () => {
    const nextMode = viewMode === "compact" ? "detailed" : "compact";
    setViewMode(nextMode);
    localStorage.setItem("holdings_view_mode", nextMode);
  };

  const handleToggleHideZero = () => {
    const nextVal = !hideZeroBalance;
    setHideZeroBalance(nextVal);
    localStorage.setItem("mf_hide_zero_balance", String(nextVal));
    if (nextVal && showOnlyZero) {
      setShowOnlyZero(false);
      localStorage.setItem("mf_show_only_zero", "false");
    }
  };

  const handleToggleShowOnlyZero = () => {
    const nextVal = !showOnlyZero;
    setShowOnlyZero(nextVal);
    localStorage.setItem("mf_show_only_zero", String(nextVal));
    if (nextVal && hideZeroBalance) {
      setHideZeroBalance(false);
      localStorage.setItem("mf_hide_zero_balance", "false");
    }
  };

  const handleDownloadTaxReport = async () => {
    setIsDownloadingReport(true);
    try {
      // Was fetch(`${API_URL}/api/reports/...`): no /api prefix on the backend, so it always failed.
      await api.downloadCapitalGainsCSV(selectedFy, "mutual_fund", "summary");
      showToast("Tax report downloaded successfully", "success");
    } catch (e) {
      console.error(e);
      showToast("Failed to download tax report", "error");
    } finally {
      setIsDownloadingReport(false);
    }
  };

  const loadData = async () => {
    try {
      setIsLoading(true);
      // Fetch core data first
      const [schemesRes, amcRes, schemeAllocationRes] = await Promise.all([
        api.getSchemes(),
        api.getAMCAllocation(),
        api.getSchemeAllocation(),
      ]);
      setSchemes(schemesRes);
      setAmcAllocation(amcRes);
      setSchemeAllocation(schemeAllocationRes);
      setLastUpdated(new Date());
      setIsLoading(false); // Unlock page for core data

      // Fetch journey data separately (non-blocking)
      loadJourneyData(journeyRange);
    } catch (err) {
      console.error(err);
      showToast("Failed to load mutual funds", "error");
      setIsLoading(false);
    }
  };

  const loadJourneyData = async (range: string) => {
    try {
      setIsJourneyRefetching(true);
      const journeyRes = await api.getMutualFundJourney(range);
      setJourneyHistory(journeyRes.series || []);
      setJourneyMeta(journeyRes.meta || null);
    } catch (err) {
      console.error("Failed to load MF journey:", err);
    } finally {
      setIsJourneyRefetching(false);
    }
  };

  const handleRangeChange = (range: string) => {
    setJourneyRange(range);
    loadJourneyData(range);
  };

  useEffect(() => {
    loadData();
  }, [activeProfileId]);

  useEffect(() => {
    if (searchParams.get("import") === "1") {
      setShowImportWizard(true);
      router.replace("/holdings/mutual-funds");
    }
  }, [searchParams, router]);

  const handleDeleteScheme = async (schemeId: number) => {
    if (
      !confirm(
        "Delete this mutual fund?\n\nIt will also be skipped on future CAS uploads. You can add it back from the upload result screen.",
      )
    )
      return;
    try {
      showToast("Deleting scheme...", "loading");
      await api.deleteScheme(schemeId);
      await loadData();
      showToast("Mutual fund deleted successfully", "success");
    } catch (err) {
      showToast("Failed to delete mutual fund", "error");
    }
  };

  const handleUpdateScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingScheme) return;
    try {
      showToast("Updating scheme...", "loading");
      await api.updateScheme(editingScheme.scheme_id, {
        units: Number(editingScheme.units),
        invested_amount: Number(editingScheme.invested),
      });
      await loadData();
      setIsEditModalOpen(false);
      setEditingScheme(null);
      showToast("Mutual fund updated successfully", "success");
    } catch (err: any) {
      showToast("Failed to update mutual fund", "error");
    }
  };

  const totalMFValue = schemes.reduce((sum, s) => sum + s.current, 0);
  const topSchemeAllocation = schemeAllocation.slice(0, SCHEME_CHART_LIMIT);
  const remainingSchemeAllocation = schemeAllocation.slice(SCHEME_CHART_LIMIT);
  const otherSchemesValue = remainingSchemeAllocation.reduce(
    (sum, entry) => sum + entry.current,
    0,
  );
  const otherSchemesPercent = remainingSchemeAllocation.reduce(
    (sum, entry) => sum + entry.percent,
    0,
  );
  const schemeAllocationChartData =
    otherSchemesValue > 0
      ? [
          ...topSchemeAllocation,
          {
            scheme_id: -1,
            scheme: `Others (${remainingSchemeAllocation.length})`,
            current: otherSchemesValue,
            percent: Number(otherSchemesPercent.toFixed(2)),
            xirr: null,
          },
        ]
      : topSchemeAllocation;

  const zeroBalanceCount = schemes.filter(
    (s) => (s.units <= 0 && s.current <= 0) || (s.units < 0.001 && s.current < 1),
  ).length;

  const filteredSchemes = schemes
    .filter((s) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch = (s.scheme || "").toLowerCase().includes(q) || (s.amc || "").toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (!matchesMfFilters(s, mfFilters)) return false;
      if (hideZeroBalance) {
        const isZero = (s.units <= 0 && s.current <= 0) || (s.units < 0.001 && s.current < 1);
        if (isZero) return false;
      }
      if (showOnlyZero) {
        const isZero = (s.units <= 0 && s.current <= 0) || (s.units < 0.001 && s.current < 1);
        if (!isZero) return false;
      }
      return true;
    })
    .sort((a, b) => {
      let comparison = 0;
      if (sortBy === "xirr") {
        const aVal = a.xirr !== null && a.xirr !== undefined ? Number(a.xirr) : -Infinity;
        const bVal = b.xirr !== null && b.xirr !== undefined ? Number(b.xirr) : -Infinity;
        comparison = bVal - aVal;
      } else if (sortBy === "cagr") {
        const aVal = a.cagr !== null && a.cagr !== undefined ? Number(a.cagr) : (a.return_pct ?? -Infinity);
        const bVal = b.cagr !== null && b.cagr !== undefined ? Number(b.cagr) : (b.return_pct ?? -Infinity);
        comparison = bVal - aVal;
      } else if (sortBy === "gains") {
        comparison = (b.return_pct ?? 0) - (a.return_pct ?? 0);
      } else if (sortBy === "value") {
        comparison = b.current - a.current;
      } else if (sortBy === "profit") {
        comparison = (b.profit ?? 0) - (a.profit ?? 0);
      } else if (sortBy === "dayChangePct") {
        comparison = (b.day_change_pct ?? 0) - (a.day_change_pct ?? 0);
      } else if (sortBy === "dayChange") {
        comparison = (b.day_change ?? 0) - (a.day_change ?? 0);
      } else if (sortBy === "invested") {
        comparison = (b.current - (b.profit ?? 0)) - (a.current - (a.profit ?? 0));
      } else if (sortBy === "units") {
        comparison = (b.units ?? 0) - (a.units ?? 0);
      } else if (sortBy === "nav") {
        comparison = (b.nav ?? 0) - (a.nav ?? 0);
      } else if (sortBy === "avg_price") {
        comparison = (b.avg_price ?? 0) - (a.avg_price ?? 0);
      } else if (sortBy === "categoryRank" || (sortBy as string) === "rank") {
        const catCompare = (a.category_label || "").localeCompare(b.category_label || "");
        if (catCompare !== 0) return catCompare;
        comparison =
          (a.category_rank || Number.MAX_SAFE_INTEGER) -
          (b.category_rank || Number.MAX_SAFE_INTEGER);
      } else if (sortBy === "overallRank") {
        comparison =
          (a.overall_rank || Number.MAX_SAFE_INTEGER) -
          (b.overall_rank || Number.MAX_SAFE_INTEGER);
      } else {
        // "name"
        comparison = (a.scheme || "").localeCompare(b.scheme || "");
      }

      return sortOrder === "desc" ? comparison : -comparison;
    });
  // BUG-037: totals for the summary cards, before the list filters. Only funds still held (units > 0),
  // the same basis as the XIRR. Fully redeemed funds can keep a stored cost that is not a current holding,
  // so they are left out (they remain in the list under "Show only 0 Bal").
  const mfTotals = schemes.reduce(
    (acc, s) => {
      if (!(Number(s.units) > 0)) return acc;
      acc.current += Number(s.current) || 0;
      acc.invested += Number(s.invested) || 0;
      return acc;
    },
    { current: 0, invested: 0 },
  );
  const mfPnl = mfTotals.current - mfTotals.invested;
  const mfPnlPct = mfTotals.invested > 0 ? (mfPnl / mfTotals.invested) * 100 : 0;
  const fmtInr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
  const fmtPct = (v: number) => `${(v || 0).toFixed(2)}%`;

  // BUG-040: grouped totals for the category and plan views (share of current value)
  const groupAllocation = (keyOf: (s: any) => string) => {
    const totals = new Map<string, number>();
    schemes.forEach((s) => {
      const key = keyOf(s);
      totals.set(key, (totals.get(key) || 0) + (Number(s.current) || 0));
    });
    const total = Array.from(totals.values()).reduce((a, b) => a + b, 0);
    return Array.from(totals.entries())
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({
        label,
        current: value,
        percent: total > 0 ? Number(((value / total) * 100).toFixed(2)) : 0,
      }));
  };
  const categoryAllocation = groupAllocation((s) => s.category_label || "Other");
  const planAllocation = groupAllocation((s) => {
    const plan = mfPlanOf(s.scheme);
    return plan === "DIRECT" ? "Direct" : plan === "REGULAR" ? "Regular" : "Plan not stated";
  });

  const allocationData =
    allocationView === "amc"
      ? amcAllocation
      : allocationView === "category"
      ? categoryAllocation
      : allocationView === "plan"
      ? planAllocation
      : schemeAllocationChartData;
  const allocationNameKey =
    allocationView === "amc" ? "amc" : allocationView === "scheme" ? "scheme" : "label";
  const allocationCenterLabel =
    allocationView === "amc"
      ? "AMCs"
      : allocationView === "scheme"
      ? "Funds"
      : allocationView === "category"
      ? "Categories"
      : "Plans";
  const allocationLegendData =
    allocationView === "amc"
      ? amcAllocation
      : allocationView === "scheme"
      ? schemeAllocation.slice(0, 6)
      : allocationData;

  const handleWizardSuccess = async (targetProfileId?: string) => {
    setShowImportWizard(false);
    api.clearPortfolioCache();
    showToast("Portfolio imported successfully! Loading your holdings...", "success");
    if (refreshProfiles) {
      try {
        await refreshProfiles();
      } catch (e) {
        console.error("Failed to refresh profiles:", e);
      }
    }
    if (targetProfileId && activeProfileId !== "all" && activeProfileId !== targetProfileId) {
      changeActiveProfile(targetProfileId);
    }
    await loadData();
  };

  if (isLoading) {
    return <AppSkeleton />;
  }

  if (showImportWizard) {
    return (
      <OnboardingWizard
        initialStep={2} // specific step for upload
        onAddTransactionClick={() => {
          setShowImportWizard(false);
          setShowAddTx(true);
        }}
        onSuccess={handleWizardSuccess}
        onClose={async () => {
          setShowImportWizard(false);
          api.clearPortfolioCache();
          await loadData();
        }}
      />
    );
  }

  if (schemes.length === 0 && !isLoading) {
    return (
      <>
        <Toast
          message={toast.message}
          type={toast.type}
          isVisible={toast.isVisible}
          onClose={() => setToast((prev) => ({ ...prev, isVisible: false }))}
        />
        <MutualFundsZeroState
          onImportClick={() => setShowImportWizard(true)}
          onImportCsvClick={() => {
            setAddTxInitialTab("IMPORT");
            setShowAddTx(true);
          }}
          onManualClick={() => {
            setAddTxInitialTab("MANUAL");
            setShowAddTx(true);
          }}
        />
        <AddTransactionModal
          isOpen={showAddTx}
          initialTab={addTxInitialTab}
          onClose={() => setShowAddTx(false)}
          onSuccess={async (customMsg?: string) => {
            showToast(customMsg || "Transaction saved! Updating portfolio...", "success");
            api.clearPortfolioCache();
            await loadData();
          }}
        />
      </>
    );
  }

  return (
    <div className="px-4 pt-6 space-y-6">
      <Toast
        message={toast.message}
        type={toast.type}
        isVisible={toast.isVisible}
        onClose={() => setToast((prev) => ({ ...prev, isVisible: false }))}
      />

      {/* Sub-navigation: Holdings vs Visual Analytics */}
      <div className="flex items-center justify-between pb-1">
        <div className="inline-flex p-1 bg-neutral-100 dark:bg-white/5 rounded-2xl border border-neutral-200/60 dark:border-white/5">
          <button
            onClick={() => {
              setHoldingViewTab("holdings");
              localStorage.setItem("mf_holding_view_tab", "holdings");
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              holdingViewTab === "holdings"
                ? "bg-white dark:bg-surface text-primary-600 dark:text-primary-400 shadow-sm"
                : "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
            }`}>
            <List size={16} />
            <span>Holdings ({schemes.length})</span>
          </button>
          <button
            onClick={() => {
              setHoldingViewTab("analytics");
              localStorage.setItem("mf_holding_view_tab", "analytics");
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              holdingViewTab === "analytics"
                ? "bg-white dark:bg-surface text-primary-600 dark:text-primary-400 shadow-sm"
                : "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
            }`}>
            <BarChart2 size={16} />
            <span>Visual Analytics</span>
          </button>
        </div>
      </div>

      {holdingViewTab === "analytics" && (
        <>
          <MutualFundJourneyChart
            data={journeyHistory || undefined}
            coverageStart={journeyMeta?.coverage_start || null}
            coveredSchemes={journeyMeta?.covered_schemes || 0}
            onRangeChange={handleRangeChange}
            selectedRange={journeyRange}
            isRefetching={isJourneyRefetching}
          />

          {/* BUG-038: XIRR over time */}
          {schemes.length > 0 && xirrPoints.length > 1 && (
            <div className="mb-6">
              <MfXirrChart points={xirrPoints} />
            </div>
          )}
          {/* The chart starts one year after the first investment. Say so, rather than showing nothing. */}
          {schemes.length > 0 && xirrPoints.length <= 1 && xirrFirstInvestment && (
            <div className="mb-6 rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-surface p-4 text-sm text-neutral-600 dark:text-neutral-300">
              <p className="font-semibold text-neutral-800 dark:text-neutral-100">XIRR over time</p>
              <p className="mt-1 text-xs text-neutral-500">
                The chart appears one year after your first investment (
                {new Date(xirrFirstInvestment).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                ). Until then, the XIRR on the Holdings tab is the only figure.
              </p>
            </div>
          )}

          <Card className="p-6 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 shadow-sm dark:shadow-none">
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xl font-semibold tracking-tight text-neutral-900 dark:text-white leading-tight">
                      Mutual Fund Allocation
                    </h3>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {lastUpdated && (
                    <span className="inline-flex items-center rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-500 dark:bg-white/10 dark:text-neutral-400">
                      Updated{" "}
                      {lastUpdated.toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  )}
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    {allocationView === "amc"
                      ? "Compare concentration by fund house"
                      : allocationView === "scheme"
                      ? "Compare concentration fund by fund"
                      : allocationView === "category"
                      ? "Split by category: cap size, hybrid, SIF and more"
                      : "Split by plan: Direct or Regular"}
                  </span>
                </div>
              </div>
              <button
                onClick={() => {
                  const totalCurrent = schemes.reduce(
                    (sum, s) => sum + s.current,
                    0,
                  );
                  const totalInvested = schemes.reduce((sum, s) => {
                    return sum + s.current / (1 + (s.return_pct || 0) / 100);
                  }, 0);

                  const totalPnlPct =
                    totalInvested > 0
                      ? ((totalCurrent - totalInvested) / totalInvested) * 100
                      : 0;

                  setSelectedShareStock({
                    symbol: "My Mutual Fund Portfolio",
                    pnl_pct: totalPnlPct,
                    value: totalCurrent,
                  });
                }}
                className="shrink-0 rounded-full p-2 text-neutral-400 transition-all hover:bg-primary-500/10 hover:text-primary-500"
                title="Share Portfolio Performance">
                <Share2 size={20} />
              </button>
            </div>

            <div className="flex w-full rounded-2xl bg-neutral-100 p-1 dark:bg-white/5 sm:w-fit">
              {(["amc", "scheme", "category", "plan"] as const).map((view) => (
                <button
                  key={view}
                  onClick={() => setAllocationView(view)}
                  className={`flex-1 rounded-xl px-4 py-2 text-sm font-medium transition-all sm:flex-none ${
                    allocationView === view
                      ? "bg-white dark:bg-[#1A1F2B] text-primary-600 dark:text-primary-400 shadow-sm"
                      : "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
                  }`}>
                  {view === "amc"
                    ? "AMC Wise"
                    : view === "scheme"
                    ? "Scheme Wise"
                    : view === "category"
                    ? "Category"
                    : "Direct / Regular"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col md:flex-row items-center gap-8">
            <div className="h-[200px] w-[200px] relative shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={allocationData}
                    dataKey="current"
                    nameKey={allocationNameKey}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}>
                    {allocationData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={COLORS[index % COLORS.length]}
                        stroke="none"
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1A1F2B",
                      border: "none",
                      borderRadius: "12px",
                      color: "#fff",
                    }}
                    itemStyle={{ color: "#fff" }}
                    formatter={(value: number | undefined) =>
                      value !== undefined ? `₹${value.toLocaleString()}` : ""
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Total
                </p>
                <p className="text-sm font-bold text-neutral-900 dark:text-white">
                  {allocationView === "amc" ? (
                    <PrivacyMask>
                      {(totalMFValue / 100000).toFixed(1)}L
                    </PrivacyMask>
                  ) : (
                    `${allocationView === "scheme" ? schemeAllocation.length : allocationData.length} ${allocationCenterLabel}`
                  )}
                </p>
              </div>
            </div>

            <div className="flex-1 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
              {allocationLegendData.map((entry, index) => (
                <div
                  key={index}
                  className="flex items-start gap-3 rounded-2xl bg-neutral-50 px-3 py-3 dark:bg-white/[0.03]">
                  <div
                    className="mt-1 h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: COLORS[index % COLORS.length] }}
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-sm font-medium text-neutral-700 dark:text-neutral-300"
                      title={
                        allocationView === "amc" ? entry.amc : allocationView === "scheme" ? entry.scheme : entry.label
                      }>
                      {allocationView === "amc" ? entry.amc : allocationView === "scheme" ? entry.scheme : entry.label}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      {entry.percent}%
                      {allocationView === "scheme" &&
                        entry.xirr !== null &&
                        entry.xirr !== undefined && (
                          <>
                            {" | "}
                            <span
                              className={
                                entry.xirr >= 0
                                  ? "text-emerald-500"
                                  : "text-red-500"
                              }>
                              XIRR {entry.xirr.toFixed(2)}%
                            </span>
                          </>
                        )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>
      </>
      )}

      {/* Schemes List */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-1">
          <h3 className="text-lg font-semibold text-neutral-900 dark:text-white">
            All Schemes ({schemes.length})
          </h3>
          <div className="flex w-full sm:w-auto items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => {
                setAddTxInitialTab("IMPORT");
                setShowAddTx(true);
              }}
              className="flex-1 sm:flex-none h-10 px-2.5 sm:px-3.5 bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-xl text-neutral-700 dark:text-neutral-200 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap shadow-sm dark:shadow-none active:scale-[0.98]">
              <FileSpreadsheet size={15} className="text-emerald-500 shrink-0" />
              <span>
                <span className="inline sm:hidden">CSV</span>
                <span className="hidden sm:inline">Import CSV</span>
              </span>
            </button>
            <button
              onClick={() => router.push("/sips")}
              className="flex-1 sm:flex-none h-10 px-2.5 sm:px-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 rounded-xl text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap shadow-sm dark:shadow-none active:scale-[0.98]">
              <CalendarClock size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>My SIPs</span>
            </button>
            <button
              onClick={() => {
                setShowImportWizard(true);
              }}
              className="flex-1 sm:flex-none h-10 px-2.5 sm:px-3.5 bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-xl text-neutral-700 dark:text-neutral-200 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap shadow-sm dark:shadow-none active:scale-[0.98]">
              <UploadCloud size={15} className="text-blue-500 shrink-0" />
              <span>
                <span className="inline sm:hidden">CAS</span>
                <span className="hidden sm:inline">Import CAS</span>
              </span>
            </button>
            <button
              onClick={() => {
                setPrefillSchemeId(null);
                setPrefillMfType("PURCHASE");
                setAddTxInitialTab("MANUAL");
                setShowAddTx(true);
              }}
              className="flex-1 sm:flex-none h-10 px-3 sm:px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all shadow-md shadow-primary-500/25 active:scale-[0.98] whitespace-nowrap">
              <Plus size={15} className="shrink-0" />
              <span>
                <span className="inline sm:hidden">Buy / Sell</span>
                <span className="hidden sm:inline">Buy / Sell MF</span>
              </span>
            </button>
          </div>
        </div>

        {/* BUG-037: summary cards, same layout as the stocks summary */}
        {schemes.length > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-1">
            <Card className="p-4 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 flex flex-col justify-center rounded-2xl">
              <p className="text-xs uppercase tracking-[0.18em] text-neutral-500 mb-2">Total Value</p>
              <p className="text-lg sm:text-2xl font-bold text-neutral-900 dark:text-white">
                <PrivacyMask>{fmtInr(mfTotals.current)}</PrivacyMask>
              </p>
            </Card>
            <Card className="p-4 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 flex flex-col justify-center rounded-2xl">
              <p className="text-xs uppercase tracking-[0.18em] text-neutral-500 mb-2">Total Investment</p>
              <p className="text-lg sm:text-2xl font-bold text-neutral-900 dark:text-white">
                <PrivacyMask>{fmtInr(mfTotals.invested)}</PrivacyMask>
              </p>
            </Card>
            <Card className="p-4 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 flex flex-col justify-center rounded-2xl">
              <p className="text-xs uppercase tracking-[0.18em] text-neutral-500 mb-2">Total P&amp;L</p>
              <div className={`flex items-baseline gap-1.5 flex-wrap ${mfPnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                <p className="text-lg sm:text-2xl font-bold">
                  <PrivacyMask>
                    {mfPnl >= 0 ? "+" : ""}
                    {fmtInr(Math.abs(mfPnl))}
                  </PrivacyMask>
                </p>
                <p className="text-xs sm:text-sm font-medium">
                  ({mfPnl >= 0 ? "+" : ""}
                  {fmtPct(mfPnlPct)})
                </p>
              </div>
            </Card>
            <Card className="p-4 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 flex flex-col justify-center rounded-2xl">
              <p className="text-xs uppercase tracking-[0.18em] text-neutral-500 mb-2">XIRR (current holdings)</p>
              <p className={`text-lg sm:text-2xl font-bold ${mfXirr === null ? "text-neutral-500" : mfXirr >= 0 ? "text-green-500" : "text-red-500"}`}>
                {mfXirr === null ? "--" : fmtPct(mfXirr)}
              </p>
              {mfLifetimeXirr !== null && (
                <p
                  className="text-xs text-neutral-500 mt-1"
                  title="Includes funds you have fully redeemed, so their past returns count too."
                >
                  Incl. redeemed funds:{" "}
                  <span className={`font-semibold ${mfLifetimeXirr >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                    {mfLifetimeXirr === 0 ? "—" : fmtPct(mfLifetimeXirr)}
                  </span>
                </p>
              )}
            </Card>
          </div>
        )}

        {/* Search and Filter */}
        <div className="flex flex-col md:flex-row gap-2 px-1 items-stretch md:items-center">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
              size={16}
            />
            <input
              type="text"
              placeholder="Search schemes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-16 py-2 bg-neutral-100 dark:bg-white/5 border border-transparent focus:border-primary-500 rounded-xl text-sm outline-none transition-all dark:text-white"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-white/10">
                Clear
              </button>
            ) : null}
          </div>
          <div className="flex gap-2 items-center overflow-x-auto no-scrollbar pb-1 max-w-full">
            {/* One-Click Hide 0 Balance */}
            <button
              onClick={handleToggleHideZero}
              title={hideZeroBalance ? "Showing active funds (click to show all including 0 balance)" : "Click to hide 0 balance folios/funds"}
              className={`px-3 py-2 border rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm dark:shadow-none shrink-0 ${
                hideZeroBalance
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400"
                  : "bg-neutral-100 dark:bg-white/5 border-transparent text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/10"
              }`}
            >
              {hideZeroBalance ? <EyeOff size={14} className="text-amber-500 shrink-0" /> : <Eye size={14} className="shrink-0" />}
              <span>{hideZeroBalance ? "0 Bal Hidden" : "Hide 0 Bal"}</span>
              {zeroBalanceCount > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  hideZeroBalance
                    ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                    : "bg-neutral-200 dark:bg-white/10 text-neutral-600 dark:text-neutral-400"
                }`}>
                  {zeroBalanceCount}
                </span>
              )}
            </button>

            {/* BUG-036: show only zero-value funds, to find old entries to delete */}
            <button
              onClick={handleToggleShowOnlyZero}
              aria-pressed={showOnlyZero}
              title={showOnlyZero ? "Showing only 0-value funds (click to show all)" : "Show only 0-value funds, to clean up old entries"}
              className={`px-3 py-2 border rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm dark:shadow-none shrink-0 ${
                showOnlyZero
                  ? "bg-primary-600/10 border-primary-600/30 text-primary-700 dark:text-primary-400"
                  : "bg-neutral-100 dark:bg-white/5 border-transparent text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/10"
              }`}
            >
              <span>{showOnlyZero ? "Only 0 Bal" : "Show only 0 Bal"}</span>
              {zeroBalanceCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-200 dark:bg-white/10 text-neutral-600 dark:text-neutral-400">
                  {zeroBalanceCount}
                </span>
              )}
            </button>

            {/* View Mode Toggle: Segmented Control */}
            <div className="flex items-center p-0.5 bg-neutral-100 dark:bg-white/5 border border-neutral-200/80 dark:border-white/10 rounded-xl text-xs font-semibold shrink-0">
              <button
                type="button"
                onClick={() => setViewMode("detailed")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all ${
                  viewMode === "detailed"
                    ? "bg-white dark:bg-white/15 text-neutral-900 dark:text-white shadow-xs font-bold"
                    : "text-neutral-500 hover:text-neutral-800 dark:hover:text-white"
                }`}
                title="Cards view"
              >
                <LayoutGrid size={13} />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("compact")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all ${
                  viewMode === "compact"
                    ? "bg-white dark:bg-white/15 text-neutral-900 dark:text-white shadow-xs font-bold"
                    : "text-neutral-500 hover:text-neutral-800 dark:hover:text-white"
                }`}
                title="Compact list view"
              >
                <List size={13} />
                <span>Compact</span>
              </button>
            </div>

            {/* Tax Report Download */}
            <div className="flex items-center gap-1 bg-neutral-100 dark:bg-white/5 border border-transparent rounded-xl px-2.5 py-0.5">
              <Select
                value={selectedFy}
                onChange={(e) => setSelectedFy(e.target.value)}
                aria-label="Financial Year"
                className="bg-transparent border-none text-neutral-600 dark:text-neutral-300 text-xs font-medium focus:ring-0 outline-none pr-1 py-1"
              >
                <option value="2026-27" className="dark:bg-surface text-neutral-900 dark:text-white">FY 26-27</option>
                <option value="2025-26" className="dark:bg-surface text-neutral-900 dark:text-white">FY 25-26</option>
                <option value="2024-25" className="dark:bg-surface text-neutral-900 dark:text-white">FY 24-25</option>
                <option value="2023-24" className="dark:bg-surface text-neutral-900 dark:text-white">FY 23-24</option>
              </Select>
              <button
                onClick={handleDownloadTaxReport}
                title="Download Tax Report (LTCG / STCG CSV)"
                disabled={isDownloadingReport}
                className="p-1 text-neutral-600 dark:text-neutral-300 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors flex items-center justify-center"
              >
                {isDownloadingReport ? (
                  <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-primary-500 border-t-transparent" />
                ) : (
                  <Download size={14} />
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <Select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as MfSortKey)}
                aria-label="Sort schemes"
                className="px-3 py-2 bg-neutral-100 dark:bg-white/5 border border-transparent focus:border-primary-500 rounded-xl text-xs font-medium text-neutral-600 dark:text-neutral-300 outline-none cursor-pointer">
                <option value="xirr">Sort: XIRR (%)</option>
                <option value="dayChangePct">Sort: Daily Change (%)</option>
                <option value="dayChange">Sort: Daily P&amp;L (₹)</option>
                <option value="gains">Sort: Overall Return (%)</option>
                <option value="profit">Sort: Overall Profit (₹)</option>
                <option value="value">Sort: Current Value</option>
                <option value="invested">Sort: Invested</option>
                <option value="name">Sort: Name (A-Z)</option>
                <option value="categoryRank">Sort: Category Rank</option>
                <option value="overallRank">Sort: Overall Rank</option>
              </Select>

              <button
                onClick={() => setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
                title={sortOrder === "desc" ? "Descending (Highest first)" : "Ascending (Lowest first)"}
                className="p-2 bg-neutral-100 dark:bg-white/5 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl text-neutral-600 dark:text-neutral-300 hover:text-primary-600 dark:hover:text-primary-400 transition-colors flex items-center justify-center gap-1 text-xs font-medium"
              >
                <ArrowDownUp size={14} className={sortOrder === "desc" ? "text-primary-600 dark:text-primary-400" : "text-neutral-500 rotate-180 transition-transform"} />
                <span className="hidden sm:inline text-[11px] font-semibold">{sortOrder === "desc" ? "High to Low" : "Low to High"}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {/* BUG-035: filter chips. Saved with the list view so they stay after navigating away. */}
          <div className="flex flex-wrap items-center gap-2 mb-3">
            {MF_CATEGORY_OPTIONS.map((opt) => {
              const on = mfFilters.categories.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setMfFilters((f) => ({
                      ...f,
                      categories: on ? f.categories.filter((c) => c !== opt.value) : [...f.categories, opt.value],
                    }))
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    on
                      ? "bg-primary-600 text-white border-primary-600"
                      : "bg-neutral-100 dark:bg-white/5 text-neutral-600 dark:text-neutral-300 border-transparent"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
            <Select
              value={mfFilters.plan}
              onChange={(e) => setMfFilters((f) => ({ ...f, plan: e.target.value as MfFilterState["plan"] }))}
              aria-label="Filter by plan"
              className="px-2.5 py-1 bg-neutral-100 dark:bg-white/5 rounded-lg text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 outline-none cursor-pointer"
            >
              <option value="ALL">Direct and Regular</option>
              <option value="DIRECT">Direct only</option>
              <option value="REGULAR">Regular only</option>
            </Select>
            <button
              type="button"
              aria-pressed={mfFilters.sifOnly}
              onClick={() => setMfFilters((f) => ({ ...f, sifOnly: !f.sifOnly }))}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                mfFilters.sifOnly
                  ? "bg-primary-600 text-white border-primary-600"
                  : "bg-neutral-100 dark:bg-white/5 text-neutral-600 dark:text-neutral-300 border-transparent"
              }`}
            >
              SIF only
            </button>
            {isMfFilterActive(mfFilters) && (
              <button
                type="button"
                onClick={() => setMfFilters(EMPTY_MF_FILTERS)}
                className="text-[11px] font-semibold text-primary-600 dark:text-primary-400 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          {filteredSchemes.length > 0 ? (
            viewMode === "compact" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="sm:hidden text-[11px] font-medium text-primary-700 dark:text-primary-300">⇄ Swipe for more</span>
                  {activeProfileId === "all" && (
                    <HoldersLegend holders={Array.from(new Set(filteredSchemes.flatMap((s) => (s.profile_breakdown || []).map((pb: any) => pb.profile_id as number))))
                      .map((id) => ({ id, name: profiles.find((pr) => pr.id === id)?.name ?? "Member", relation: getRelationForProfile(id) }))} />
                  )}
                  <ColumnPicker columns={MF_COLUMNS} hidden={hiddenCols} onToggle={toggleCol} onReset={resetCols} />
                </div>

                <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-thin">
                  <table className="w-full text-xs sm:text-[13px] tabular-nums bg-white dark:bg-surface border border-neutral-200/80 dark:border-white/[0.06] rounded-2xl border-separate border-spacing-0 overflow-hidden">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wider text-neutral-400 bg-neutral-50/70 dark:bg-white/[0.02]">
                        {[{ key: "name" as MfSortKey, label: "Fund" }, ...MF_COLUMNS.filter((c) => !hiddenCols.includes(c.key))].map((c) => (
                          <SortHeader key={c.key} label={c.label} active={sortBy === c.key}
                            // "name" sorts A-Z when the order is "desc" (see the sort above)
                            ascending={c.key === "name" ? sortOrder === "desc" : sortOrder === "asc"}
                            onClick={() => toggleSort(c.key)} sticky={c.key === "name"} />
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSchemes.map((scheme) => {
                        const invested = scheme.current - (scheme.profit || 0);
                        const gain = scheme.profit || 0;
                        const tone = (v: number | null | undefined) => (v === null || v === undefined ? "text-neutral-500" : v >= 0 ? "text-emerald-500" : "text-red-500");
                        const signed = (v: number | null | undefined) => (v === null || v === undefined ? "--" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);
                        const inr = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
                        const price = (v: number | null | undefined) => (v === null || v === undefined ? "--" : `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
                        const short = Boolean(scheme.held_under_one_year);
                        const x = scheme.xirr === undefined || scheme.xirr === null ? null : rateToShow(scheme.xirr, scheme.return_pct, short);
                        const cells: Record<string, React.ReactNode> = {
                          nav: price(scheme.nav),
                          units: scheme.units?.toLocaleString("en-IN", { minimumFractionDigits: 3, maximumFractionDigits: 3 }) ?? "--",
                          avg_price: price(scheme.avg_price),
                          invested: <PrivacyMask>{inr(invested)}</PrivacyMask>,
                          value: <span className="font-bold text-neutral-900 dark:text-white"><PrivacyMask>{inr(scheme.current)}</PrivacyMask></span>,
                          profit: <span className={`font-bold ${tone(gain)}`}><PrivacyMask>{gain >= 0 ? "+" : "-"}{inr(Math.abs(gain))}</PrivacyMask></span>,
                          gains: <span className={`font-semibold ${tone(scheme.return_pct)}`}>{signed(scheme.return_pct)}</span>,
                          dayChangePct: <span className={`font-semibold ${tone(scheme.day_change_pct)}`}>{signed(scheme.day_change_pct)}</span>,
                          /* BUG-072: plain return, tagged, when held under a year */
                          xirr: (
                            <span className={`font-semibold ${tone(x)}`} title={short ? UNDER_ONE_YEAR_NOTE : undefined}>
                              {x === null ? "--" : `${x.toFixed(2)}%`}
                              {short && x !== null && <span className="ml-1 px-1 rounded bg-neutral-100 dark:bg-white/10 text-[9px] font-semibold text-neutral-500 dark:text-neutral-400 align-middle">&lt;1y</span>}
                            </span>
                          ),
                        };
                        return (
                          <tr key={scheme.scheme_id} onClick={() => router.push(`/holdings/${scheme.scheme_id}`)}
                            className="group cursor-pointer hover:bg-neutral-50 dark:hover:bg-surface-highlight">
                            <td className="px-3 py-2 sticky left-0 z-10 bg-white dark:bg-surface group-hover:bg-neutral-50 dark:group-hover:bg-surface-highlight border-b border-neutral-100 dark:border-white/5 min-w-[180px] max-w-[300px]">
                              <div className="flex items-center gap-2 min-w-0">
                                <Link href={`/holdings/${scheme.scheme_id}`} onClick={(e) => e.stopPropagation()}
                                  className="font-bold text-neutral-900 dark:text-white hover:text-primary-600 truncate"
                                  title={[scheme.scheme, scheme.amc, scheme.category_label].filter(Boolean).join(" · ")}>
                                  {scheme.scheme}
                                </Link>
                                {activeProfileId === "all" && scheme.profile_breakdown?.length > 0 && (
                                  <HolderDots title={scheme.scheme} holders={scheme.profile_breakdown.map((pb: any) => ({
                                    id: pb.profile_id, name: pb.profile_name, relation: getRelationForProfile(pb.profile_id), value: pb.current_value || 0, qty: pb.units, qtyLabel: "units",
                                  }))} />
                                )}
                              </div>
                            </td>
                            {MF_COLUMNS.filter((c) => !hiddenCols.includes(c.key)).map((c) => (
                              <td key={c.key} className="px-3 py-2 text-right whitespace-nowrap text-neutral-700 dark:text-neutral-300 border-b border-neutral-100 dark:border-white/5">
                                {cells[c.key]}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                    {filteredSchemes.length > 1 && (() => {
                      const tInvested = filteredSchemes.reduce((sum, s) => sum + (s.current || 0) - (s.profit || 0), 0);
                      const tValue = filteredSchemes.reduce((sum, s) => sum + (s.current || 0), 0);
                      const tGain = tValue - tInvested;
                      const tPct = tInvested > 0 ? (tGain / tInvested) * 100 : null;
                      const inr = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
                      const totals: Record<string, React.ReactNode> = {
                        invested: <PrivacyMask>{inr(tInvested)}</PrivacyMask>,
                        value: <PrivacyMask>{inr(tValue)}</PrivacyMask>,
                        profit: <span className={tGain >= 0 ? "text-emerald-500" : "text-red-500"}><PrivacyMask>{tGain >= 0 ? "+" : "-"}{inr(Math.abs(tGain))}</PrivacyMask></span>,
                        gains: tPct === null ? "--" : <span className={tPct >= 0 ? "text-emerald-500" : "text-red-500"}>{tPct >= 0 ? "+" : ""}{tPct.toFixed(2)}%</span>,
                      };
                      return (
                        <tfoot>
                          <tr className="bg-neutral-50/70 dark:bg-white/[0.02] font-bold text-neutral-900 dark:text-white">
                            <td className="px-3 py-2.5 sticky left-0 z-10 bg-neutral-50 dark:bg-surface text-xs">Total <span className="font-medium text-neutral-400">({filteredSchemes.length})</span></td>
                            {MF_COLUMNS.filter((c) => !hiddenCols.includes(c.key)).map((c) => (
                              <td key={c.key} className="px-3 py-2.5 text-right whitespace-nowrap">{totals[c.key] ?? ""}</td>
                            ))}
                          </tr>
                        </tfoot>
                      );
                    })()}
                  </table>
                </div>
                {!hiddenCols.includes("xirr") && filteredSchemes.some((s) => s.held_under_one_year) && (
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 px-1">
                    <span className="px-1 mr-1 rounded bg-neutral-100 dark:bg-white/10 text-[9px] font-semibold">&lt;1y</span>
                    Held under 1 year: XIRR shows the plain return, not a yearly rate.
                  </p>
                )}
              </div>
          ) : (
              filteredSchemes.map((scheme) => (
                <SchemeCard
                  key={scheme.scheme_id}
                  schemeId={scheme.scheme_id}
                  scheme={scheme.scheme}
                  amc={scheme.amc}
                  nav={scheme.nav}
                  avgPrice={scheme.avg_price}
                  units={scheme.units}
                  current={scheme.current}
                  returnPct={scheme.return_pct}
                  xirr={scheme.xirr}
                  cagr={scheme.cagr}
                  heldUnderOneYear={Boolean(scheme.held_under_one_year)}
                  dayChange={scheme.day_change}
                  dayChangePct={scheme.day_change_pct}
                  categoryLabel={scheme.category_label}
                  overallRank={scheme.overall_rank}
                  totalHoldings={scheme.total_holdings}
                  categoryRank={scheme.category_rank}
                  categoryTotal={scheme.category_total}
                  profit={scheme.profit}
                  isSif={scheme.is_sif}
                  giftActionNeeded={!!scheme.gift_action_needed}
                  profileBreakdown={scheme.profile_breakdown}
                  onClick={() => router.push(`/holdings/${scheme.scheme_id}`)}
                  onShare={() =>
                    setSelectedShareStock({
                      symbol: scheme.scheme,
                      pnl_pct: scheme.return_pct,
                      value: scheme.current,
                    })
                  }
                  onEdit={() => {
                    setEditingScheme({ ...scheme });
                    setIsEditModalOpen(true);
                  }}
                  onDelete={() => handleDeleteScheme(scheme.scheme_id)}
                  onBuy={() => {
                    setPrefillSchemeId(scheme.scheme_id);
                    setPrefillMfType("PURCHASE");
                    setShowAddTx(true);
                  }}
                  onSell={() => {
                    setPrefillSchemeId(scheme.scheme_id);
                    setPrefillMfType("REDEMPTION");
                    setShowAddTx(true);
                  }}
                />
              ))
            )
          ) : (
            <div className="text-center py-8 text-neutral-500 dark:text-neutral-400 space-y-2">
              <p>No schemes found. Try clearing search or changing sort.</p>
              <div className="flex items-center justify-center gap-4">
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300">
                    Clear search
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setPrefillSchemeId(null);
                    setPrefillMfType("PURCHASE");
                    setShowAddTx(true);
                  }}
                  className="text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300">
                  Buy / Sell MF
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ShareStockModal
        isOpen={!!selectedShareStock}
        onClose={() => setSelectedShareStock(null)}
        stock={selectedShareStock || { symbol: "", pnl_pct: 0, value: 0 }}
      />

      <AddTransactionModal
        isOpen={showAddTx}
        initialTab={addTxInitialTab}
        onClose={() => {
          setShowAddTx(false);
          setPrefillSchemeId(null);
          setPrefillMfType("PURCHASE");
          setAddTxInitialTab("MANUAL");
        }}
        onSuccess={async (customMsg?: string) => {
          showToast(customMsg || "Transaction saved! Updating portfolio...", "success");
          api.clearPortfolioCache();
          await loadData();
        }}
        initialSchemeId={prefillSchemeId}
        initialTransactionType={prefillMfType}
      />

      {/* Edit Scheme Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingScheme(null);
        }}
        title="Edit Mutual Fund Holding">
        <form onSubmit={handleUpdateScheme} className="space-y-4">
          <Input
            label="Scheme"
            value={editingScheme?.scheme || ""}
            disabled
            className="bg-neutral-100 dark:bg-white/5 opacity-70"
          />
          <Input
            label="Units"
            type="number"
            step="0.0001"
            value={
              editingScheme?.units !== undefined ? editingScheme.units : ""
            }
            onChange={(e) =>
              setEditingScheme({ ...editingScheme, units: e.target.value })
            }
            required
            autoComplete="off"
          />
          <Input
            label="Total Invested Amount (₹)"
            type="number"
            step="0.01"
            value={
              editingScheme?.invested !== undefined
                ? editingScheme.invested
                : ""
            }
            onChange={(e) =>
              setEditingScheme({ ...editingScheme, invested: e.target.value })
            }
            required
            autoComplete="off"
          />
          <AmountHint value={editingScheme?.invested} />
          <Button type="submit" className="w-full">
            Update Mutual Fund
          </Button>
        </form>
      </Modal>
    </div>
  );
}
