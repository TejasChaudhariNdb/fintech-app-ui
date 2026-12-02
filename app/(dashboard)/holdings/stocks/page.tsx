"use client";
import DatePicker, { todayString } from "@/components/ui/DatePicker";

import { useEffect, useState, useMemo, useRef } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { api } from "@/lib/api";
import { analytics } from "@/lib/analytics";
import { useProfile } from "@/context/ProfileContext";

import Card from "@/components/ui/Card";
import BenchmarkCard from "@/components/features/BenchmarkCard";
import AppSkeleton from "@/components/ui/AppSkeleton";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import Input from "@/components/ui/Input";
import Toast from "@/components/ui/Toast";
import PrivacyMask from "@/components/ui/PrivacyMask";
import ShareStockModal from "@/components/features/ShareStockModal";
import {
  FileSpreadsheet,
  Plus,
  Loader2,
  Trash2,
  Pencil,
  TrendingUp,
  TrendingDown,
  Upload,
  FileUp,
  Share2,
  Download,
  Search,
  ChevronRight,
  Grid,
  List,
  LayoutGrid,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  AlertCircle,
  Sparkles,
  BarChart2,
  ShieldCheck,
  ArrowRight,
  Zap,
  Gift,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  SlidersHorizontal,
} from "lucide-react";

import PortfolioAnalysisCard from "@/components/features/PortfolioAnalysisCard";
import StockJourneyChart from "@/components/features/StockJourneyChart";
import TradebookImportModal from "@/components/features/TradebookImportModal";
import CorporateActionModal from "@/components/features/CorporateActionModal";
import FixStockSymbolModal from "@/components/features/FixStockSymbolModal";
import DematReconcileModal from "@/components/features/DematReconcileModal";
import TradeChargesFields, { EMPTY_CHARGES, chargesPayload } from "@/components/features/TradeChargesFields";
import { rateLabel, rateToShow, UNDER_ONE_YEAR_NOTE } from "@/lib/returnsDisplay";
import Select from "@/components/ui/Select";
import AmountHint from "@/components/ui/AmountHint";

type SortKey = "value" | "symbol" | "pnl" | "quantity" | "day_change_pct" | "day_change" | "ltp" | "avg_price" | "invested" | "pnl_amt" | "xirr";
const num = (v: any) => (v === null || v === undefined ? -Infinity : Number(v));
const SORT_VALUE: Record<Exclude<SortKey, "symbol">, (s: any) => number> = {
  value: (s) => s.value || 0,
  pnl: (s) => s.pnl_pct || 0,
  quantity: (s) => s.quantity || 0,
  day_change_pct: (s) => num(s.day_change_pct),
  day_change: (s) => num(s.day_change),
  ltp: (s) => num(s.current_price),
  avg_price: (s) => num(s.avg_price),
  invested: (s) => (s.value || 0) - (s.pnl || 0),
  pnl_amt: (s) => s.pnl || 0,
  xirr: (s) => num(s.xirr),
};
// Dot colours match getProfileBadgeColor's relation colours.
const PROFILE_DOT: Record<string, string> = { SELF: "bg-blue-500", MOTHER: "bg-purple-500", FATHER: "bg-green-500", SPOUSE: "bg-orange-500", CHILD: "bg-yellow-500" };
// Compact table columns; users can hide any of them (saved per device).
const COMPACT_COLUMNS: { key: Exclude<SortKey, "symbol" | "day_change">; label: string }[] = [
  { key: "ltp", label: "LTP" },
  { key: "quantity", label: "Shares" },
  { key: "avg_price", label: "Avg Price" },
  { key: "invested", label: "Invested" },
  { key: "value", label: "Current" },
  { key: "pnl_amt", label: "P&L" },
  { key: "pnl", label: "Returns %" },
  { key: "day_change_pct", label: "Today" },
  { key: "xirr", label: "XIRR" },
];

export default function StocksPage() {
  const { profiles, activeProfileId } = useProfile();
  const [isLoading, setIsLoading] = useState(true);
  // Lifetime XIRR (all trades, sold stocks included). null = cannot be calculated, shown as "--".
  const [portfolioXirr, setPortfolioXirr] = useState<number | null>(null);
  // BUG-042: stock XIRR vs Nifty 50 on the same cash flows
  const [stockBench, setStockBench] = useState<{ portfolio_xirr: number | null; benchmark_xirr: number | null; name: string } | null>(null);

  const getRelationForProfile = (profileId: number) => {
    const found = profiles.find((p) => p.id === profileId);
    return found ? found.relation : "other";
  };

  const getProfileBadgeColor = (relation: string) => {
    const rel = relation.toUpperCase();
    if (rel === "SELF") return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
    if (rel === "MOTHER") return "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20";
    if (rel === "FATHER") return "bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/20";
    if (rel === "SPOUSE") return "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20";
    if (rel === "CHILD") return "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/20";
    return "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20";
  };

  // BUG-104: the class comes from the backend (AMFI's half-yearly list), not a list kept in the app
  const getStockCapTier = (marketCap?: string | null) => {
    if (marketCap === "LARGE_CAP") {
      return { label: "Large Cap", color: "bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-200/50 dark:border-blue-500/20" };
    }
    if (marketCap === "MID_CAP") {
      return { label: "Mid Cap", color: "bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-200/50 dark:border-purple-500/20" };
    }
    if (marketCap === "SMALL_CAP") {
      return { label: "Small Cap", color: "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200/50 dark:border-emerald-500/20" };
    }
    return null; // older backend without market_cap: show no badge rather than a guess
  };

  const [targetProfileId, setTargetProfileId] = useState<string>(() => {
    if (activeProfileId && activeProfileId !== "all") return activeProfileId;
    return profiles[0]?.id ? String(profiles[0].id) : "";
  });

  // BUG-042: stock XIRR vs Nifty 50 on the same cash flows (profile-scoped)
  useEffect(() => {
    let cancelled = false;
    api
      .getStockBenchmarkXirr()
      .then((res: any) => {
        if (!cancelled) setStockBench(res ?? null);
      })
      .catch(() => {
        if (!cancelled) setStockBench(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeProfileId]);

  useEffect(() => {
    if (profiles.length > 0) {
      if (activeProfileId && activeProfileId !== "all") {
        setTargetProfileId(activeProfileId);
      } else if (!targetProfileId) {
        setTargetProfileId(String(profiles[0].id));
      }
    }
  }, [profiles, activeProfileId]);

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
  const [manualStocks, setManualStocks] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("value");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  // Click a column header: same column flips the order, a new column starts High to Low (A-Z for names).
  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    else { setSortBy(key); setSortOrder(key === "symbol" ? "asc" : "desc"); }
  };
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);
  const colPickerRef = useRef<HTMLDetailsElement>(null);
  // Holder popover in the compact table; fixed-positioned so the scrolling table can't clip it.
  const [holders, setHolders] = useState<{ stock: any; top: number; bottom: number; left: number } | null>(null);
  useEffect(() => {
    if (!holders) return;
    const close = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest("[data-holders]"))) setHolders(null);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    return () => { document.removeEventListener("mousedown", close); window.removeEventListener("scroll", close, true); };
  }, [holders]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (colPickerRef.current?.open && !colPickerRef.current.contains(e.target as Node)) colPickerRef.current.open = false;
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  useEffect(() => {
    try { setHiddenCols(JSON.parse(localStorage.getItem("stocks_compact_hidden_cols") || "[]")); } catch { /* bad value: show all */ }
  }, []);
  const toggleCol = (key: string) => {
    const next = hiddenCols.includes(key) ? hiddenCols.filter((k) => k !== key) : [...hiddenCols, key];
    setHiddenCols(next);
    localStorage.setItem("stocks_compact_hidden_cols", JSON.stringify(next));
  };
  const [holdingViewTab, setHoldingViewTab] = useState<"holdings" | "analytics">("holdings");

  useEffect(() => {
    const saved = localStorage.getItem("stock_holding_view_tab");
    if (saved === "holdings" || saved === "analytics") {
      setHoldingViewTab(saved);
    }
  }, []);

  // Stock Modal State (Add/Import)
  const [showStockModal, setShowStockModal] = useState(false);
  const [stockForm, setStockForm] = useState({
    symbol: "",
    quantity: "",
    price: "",
    date: todayString(),
    transaction_type: "BUY" as "BUY" | "SELL",
  });
  const [stockFees, setStockFees] = useState(EMPTY_CHARGES);  // BUG-111
  const [stockModalTab, setStockModalTab] = useState<"MANUAL" | "IMPORT">(
    "MANUAL",
  );
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);
  const abortManualTxRef = useRef<AbortController | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);
  const [showTradebookModal, setShowTradebookModal] = useState(false);
  const [tradebookInitialMode, setTradebookInitialMode] = useState<"HOLDINGS" | "TRADEBOOK">("HOLDINGS");
  const [showDematReconcileModal, setShowDematReconcileModal] = useState(false);
  const [corpActionStock, setCorpActionStock] = useState<any>(null);
  const [fixStock, setFixStock] = useState<React.ComponentProps<typeof FixStockSymbolModal>["stock"]>(null); // BUG-099

  // Import State
  const [importFile, setImportFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [broker, setBroker] = useState("ZERODHA");
  const [importResult, setImportResult] = useState<{
    status: "success" | "partial" | "error";
    total_rows: number;
    added: number;
    failed: number;
    errors: { row: number; symbol: string; reason: string }[];
    warnings?: string[];
  } | null>(null);
  const [showImportResultModal, setShowImportResultModal] = useState(false);
  const [importErrorModalData, setImportErrorModalData] = useState<{
    title: string;
    message: string;
    missing?: string[];
    detected?: string[];
    hint?: string;
  } | null>(null);
  const [showImportErrorModal, setShowImportErrorModal] = useState(false);

  // Search State
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [isValidSymbol, setIsValidSymbol] = useState(false);

  // Share Modal State
  const [selectedShareStock, setSelectedShareStock] = useState<any>(null);

  // Edit Stock State
  const [editingStock, setEditingStock] = useState<any>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Journey Chart State
  const [journeyRange, setJourneyRange] = useState("6M");
  const [journeyHistory, setJourneyHistory] = useState<any[] | null>(null);
  const [journeyMeta, setJourneyMeta] = useState<any>(null);
  const [isJourneyLoading, setIsJourneyLoading] = useState(false);
  const journeyRequestRef = useRef<number>(0);

  // View Mode & Tax Report State
  const [viewMode, setViewMode] = useState<"compact" | "detailed">("detailed");
  const [selectedFy, setSelectedFy] = useState("2025-26");
  const [isDownloadingReport, setIsDownloadingReport] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("holdings_view_mode");
    if (saved === "compact" || saved === "detailed") {
      setViewMode(saved);
    }
  }, []);

  const handleSetViewMode = (mode: "compact" | "detailed") => {
    setViewMode(mode);
    localStorage.setItem("holdings_view_mode", mode);
  };

  const handleToggleViewMode = () => {
    const nextMode = viewMode === "compact" ? "detailed" : "compact";
    setViewMode(nextMode);
    localStorage.setItem("holdings_view_mode", nextMode);
  };

  const handleDownloadTaxReport = async () => {
    setIsDownloadingReport(true);
    try {
      // Was fetch(`${API_URL}/api/reports/...`): no /api prefix on the backend, so it always failed.
      await api.downloadCapitalGainsCSV(selectedFy, "stocks", "summary");
      showToast("Tax report downloaded successfully", "success");
    } catch (e) {
      console.error(e);
      showToast("Failed to download tax report", "error");
    } finally {
      setIsDownloadingReport(false);
    }
  };

  const loadJourneyData = async (range: string) => {
    const requestId = ++journeyRequestRef.current;
    try {
      setIsJourneyLoading(true);
      const res = await api.getEquityJourney(range);
      if (requestId !== journeyRequestRef.current) return;
      setJourneyHistory(res.series || []);
      setJourneyMeta(res.meta || {});
    } catch (err) {
      console.error("Failed to load journey data", err);
    } finally {
      if (requestId === journeyRequestRef.current) {
        setIsJourneyLoading(false);
      }
    }
  };

  useEffect(() => {
    if (manualStocks.length > 0) {
      loadJourneyData(journeyRange);
    }
  }, [manualStocks.length]);

  const handleJourneyRangeChange = (range: string) => {
    setJourneyRange(range);
    loadJourneyData(range);
  };

  const formatCompactCurrency = (value: number) =>
    `₹${Math.round(value).toLocaleString("en-IN")}`;

  const formatPrice = (value?: number | null) =>
    value && value > 0 ? `₹${value.toFixed(2)}` : "Fetching...";

  const formatPercent = (value?: number | null, digits = 2) =>
    `${(value || 0).toFixed(digits)}%`;

  const loadData = async (showSkeleton = true) => {
    try {
      if (showSkeleton) setIsLoading(true);
      const stocksRes = await api.getEquitySummary();
      // stocksRes is { total_value: ..., holdings: [...] }
      setManualStocks(stocksRes.holdings || []);
      setPortfolioXirr(typeof stocksRes.xirr === "number" ? stocksRes.xirr : null);
    } catch (err) {
      console.error(err);
      showToast("Failed to load stocks", "error");
    } finally {
      if (showSkeleton) setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeProfileId]);

  // Stock Statistics Calculation
  const stockStats = useMemo(() => {
    let invested = 0;
    let current = 0;
    manualStocks.forEach((s) => {
      invested += (s.quantity || 0) * (s.avg_price || 0);
      current += s.value || 0;
    });
    const pnl = current - invested;
    const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;
    return { invested, current, pnl, pnlPct };
  }, [manualStocks]);

  const filteredStocks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = manualStocks.filter((stock) => {
      if (!query) return true;
      return (
        String(stock.symbol || "")
          .toLowerCase()
          .includes(query) ||
        String(stock.company_name || "")
          .toLowerCase()
          .includes(query)
      );
    });

    return filtered.sort((a, b) => {
      const direction = sortOrder === "asc" ? 1 : -1;
      if (sortBy === "symbol") {
        return String(a.symbol || "").localeCompare(String(b.symbol || "")) * direction;
      }
      const va = SORT_VALUE[sortBy](a);
      const vb = SORT_VALUE[sortBy](b);
      return (va === vb ? 0 : va - vb) * direction;
    });
  }, [manualStocks, searchQuery, sortBy, sortOrder]);

  // Search Stocks
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (stockForm.symbol.length > 2 && !isValidSymbol) {
        setIsSearching(true);
        try {
          const results = await api.searchStocks(stockForm.symbol);
          setSearchResults(results);
          setShowSearchResults(true);
        } catch (e) {
          console.error("Search failed", e);
        } finally {
          setIsSearching(false);
        }
      } else {
        setShowSearchResults(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [stockForm.symbol, isValidSymbol]);

  const selectStock = (symbol: string) => {
    setStockForm({ ...stockForm, symbol: symbol });
    setIsValidSymbol(true);
    setShowSearchResults(false);
  };

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingManual) return;
    setManualError(null);
    try {
      if (!isValidSymbol) {
        showToast("Please select a valid stock from search", "error");
        return;
      }
      if (!targetProfileId) {
        showToast("Please select a target profile", "error");
        return;
      }
      setIsSubmittingManual(true);
      abortManualTxRef.current?.abort();
      const controller = new AbortController();
      abortManualTxRef.current = controller;

      const isFirst = manualStocks.length === 0;
      await api.addStockTransaction({
        symbol: stockForm.symbol,
        quantity: Number(stockForm.quantity),
        price: Number(stockForm.price),
        date: stockForm.date,
        transaction_type: stockForm.transaction_type,
        ...chargesPayload(stockFees),
      }, targetProfileId, { signal: controller.signal });

      if (isFirst) {
        analytics.track({
          name: "first_stock_added",
          properties: {
            symbol: stockForm.symbol,
            asset_class: "Equity",
          },
        });
        analytics.track({
          name: "portfolio_created",
          properties: {
            source: "manual",
            asset_count: 1,
          },
        });
        analytics.track({
          name: "activation_completed",
          properties: {
            activation_type: "stock",
            source: "manual",
            asset_count: 1,
          },
        });
      }

      showToast("Transaction added successfully", "success");
      closeStockModal();
      await loadData();
    } catch (err: any) {
      if (err?.message !== "Request canceled.") {
        const errorMsg = err?.message || "Failed to add transaction";
        setManualError(errorMsg);
        showToast(errorMsg, "error");
      }
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const closeStockModal = () => {
    abortManualTxRef.current?.abort();
    abortManualTxRef.current = null;
    setIsSubmittingManual(false);
    setManualError(null);
    setShowStockModal(false);
    setStockModalTab("MANUAL");
    setStockFees(EMPTY_CHARGES);
    setStockForm({
      symbol: "",
      quantity: "",
      price: "",
      date: todayString(),
      transaction_type: "BUY",
    });
    setImportFile(null);
    setIsValidSymbol(false);
    setShowSearchResults(false);
    setSearchResults([]);
  };

  const handleImportStocks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) {
      showToast("Please select a CSV file", "error");
      return;
    }
    if (!targetProfileId) {
      showToast("Please select a target profile", "error");
      return;
    }
    setIsImporting(true);
    try {
      const isFirst = manualStocks.length === 0;
      const res = await api.importTrades(importFile, broker, targetProfileId);

      if (isFirst && res.added > 0) {
        analytics.track({
          name: "first_stock_added",
          properties: {
            symbol: "CSV_IMPORT",
            asset_class: "Equity",
          },
        });
        analytics.track({
          name: "portfolio_created",
          properties: {
            source: "csv",
            asset_count: res.added,
          },
        });
        analytics.track({
          name: "activation_completed",
          properties: {
            activation_type: "stock",
            source: "csv",
            asset_count: res.added,
          },
        });
      }

      await loadData();
      closeStockModal();

      setImportResult(res);
      if (res.failed > 0 || (res.errors && res.errors.length > 0)) {
        setShowImportResultModal(true);
      } else {
        showToast(`Successfully imported ${res.added} stock holding${res.added !== 1 ? "s" : ""}!`, "success");
      }
    } catch (err: any) {
      closeStockModal();
      const errData = err.data;
      if (errData && errData.type === "HEADER_MISMATCH") {
        setImportErrorModalData({
          title: "CSV Column Headers Mismatch",
          message: errData.message || "We could not match the required columns in your file.",
          missing: errData.missing || [],
          detected: errData.detected || [],
          hint: errData.hint || "Please make sure your CSV contains columns for Stock/Instrument Name, Quantity, and Average Buy Price."
        });
        setShowImportErrorModal(true);
      } else {
        setImportErrorModalData({
          title: "CSV Upload Error",
          message: err.message || "Failed to process the uploaded CSV file.",
          missing: [],
          detected: [],
          hint: "Please check your CSV format or download our reference template."
        });
        setShowImportErrorModal(true);
      }
    } finally {
      setIsImporting(false);
    }
  };

  const handleDeleteStock = async (holdingId: number) => {
    if (!confirm("Are you sure you want to delete this holding?")) return;
    try {
      await api.deleteHolding(holdingId);
      loadData();
      showToast("Holding deleted", "success");
    } catch (err) {
      showToast("Failed to delete holding", "error");
    }
  };

  const handleUpdateStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStock) return;
    try {
      showToast("Updating stock...", "loading");
      await api.updateHolding(editingStock.id, {
        quantity: Number(editingStock.quantity),
        avg_price: Number(editingStock.avg_price),
        date: editingStock.acquisition_date || null,
      });
      await loadData();
      setIsEditModalOpen(false);
      setEditingStock(null);
      showToast("Stock updated successfully", "success");
    } catch (err: any) {
      showToast("Failed to update stock", "error");
    }
  };


  if (isLoading) {
    return <AppSkeleton />;
  }

  return (
    <div className="px-4 pt-6 pb-24 sm:pb-8 space-y-6">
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
              localStorage.setItem("stock_holding_view_tab", "holdings");
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${holdingViewTab === "holdings"
                ? "bg-white dark:bg-surface text-primary-600 dark:text-primary-400 shadow-sm"
                : "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
              }`}>
            <List size={16} />
            <span>Holdings ({manualStocks.length})</span>
          </button>
          <button
            onClick={() => {
              setHoldingViewTab("analytics");
              localStorage.setItem("stock_holding_view_tab", "analytics");
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${holdingViewTab === "analytics"
                ? "bg-white dark:bg-surface text-primary-600 dark:text-primary-400 shadow-sm"
                : "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
              }`}>
            <BarChart2 size={16} />
            <span>Visual Analytics</span>
          </button>
        </div>
      </div>

      {holdingViewTab === "analytics" && manualStocks.length > 0 && (
        <div className="space-y-6">
          <StockJourneyChart
            data={journeyHistory || undefined}
            coverageStart={journeyMeta?.coverage_start || null}
            coveredStocks={journeyMeta?.covered_stocks || 0}
            onRangeChange={handleJourneyRangeChange}
            selectedRange={journeyRange}
            isRefetching={isJourneyLoading}
          />
          <PortfolioAnalysisCard />
        </div>
      )}

      {/* Manual Stocks Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-lg font-bold text-neutral-900 dark:text-white">
              My Stocks
            </h3>
            {manualStocks.length > 0 && (
              <button
                onClick={async () => {
                  showToast("Refreshing prices...", "loading");
                  try {
                    await api.refreshStockPrices();
                    await new Promise((r) => setTimeout(r, 2000));
                    await loadData();
                    showToast("Prices refreshed", "success");
                  } catch (e) {
                    showToast("Refresh failed", "error");
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-neutral-100 dark:bg-white/5 hover:bg-neutral-200 dark:hover:bg-white/10 border border-neutral-200/80 dark:border-white/10 rounded-lg text-neutral-700 dark:text-neutral-300 text-xs font-semibold transition-all active:scale-95 shadow-2xs"
                title="Refresh stock prices"
              >
                <RefreshCw size={12} className={isLoading ? "animate-spin text-primary-500 shrink-0" : "shrink-0"} />
                <span>Refresh</span>
              </button>
            )}
          </div>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
            {manualStocks.length > 0 ? (
              <>
                Total Value:{" "}
                <PrivacyMask>₹{stockStats.current.toLocaleString()}</PrivacyMask>
              </>
            ) : (
              "Track your equity portfolio with live NSE/BSE quotes, automated XIRR, and capital gains reports."
            )}
          </p>
        </div>
        {manualStocks.length > 0 && (
          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto no-scrollbar py-1 sm:py-0">
            <button
              onClick={() => setShowTradebookModal(true)}
              className="shrink-0 whitespace-nowrap px-3.5 py-2 sm:py-2.5 bg-gradient-to-r from-primary-600 to-primary-700 hover:from-primary-700 hover:to-primary-800 text-white rounded-xl text-xs sm:text-sm font-bold transition-all shadow-sm shadow-primary-500/20 flex items-center justify-center gap-1.5 active:scale-95"
              title="Import Broker Holdings (.xlsx / .csv) or Tradebook">
              <FileSpreadsheet size={15} className="shrink-0" />
              <span>Import Portfolio</span>
            </button>
            <button
              onClick={() => setShowDematReconcileModal(true)}
              className="shrink-0 whitespace-nowrap px-3.5 py-2 sm:py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/25 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 active:scale-95"
              title="Compare with your broker's Demat holdings to find bonus shares, splits and mergers">
              <Gift size={15} className="shrink-0" />
              <span>Demat Reconcile</span>
            </button>
            {/* BUG-097: also for stocks already sold (no card to open it from); symbol is typed in the form */}
            <button
              onClick={() => setCorpActionStock({ symbol: "" })}
              className="shrink-0 whitespace-nowrap px-3.5 py-2 sm:py-2.5 bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-xl text-neutral-700 dark:text-neutral-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-white/10 transition-colors"
              title="Record a bonus, split, demerger or payout for any stock, including ones you have sold">
              <Gift size={15} className="shrink-0" />
              <span>Bonus, Split &amp; more</span>
            </button>
            <button
              onClick={() => {
                setShowStockModal(true);
                setStockModalTab("MANUAL");
              }}
              className="shrink-0 whitespace-nowrap px-3.5 py-2 sm:py-2.5 bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-xl text-neutral-700 dark:text-neutral-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-white/10 transition-colors">
              <Plus size={16} className="shrink-0" />
              <span>+ Buy / Sell</span>
            </button>
          </div>
        )}
      </div>

      {manualStocks.length > 0 && (
        <div className="space-y-6 mb-8">

          {/* Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-4 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 flex flex-col justify-center rounded-2xl">
              <p className="text-xs uppercase tracking-[0.18em] text-neutral-500 mb-2">
                Total Value
              </p>
              <p className="text-lg sm:text-2xl font-bold text-neutral-900 dark:text-white">
                <PrivacyMask>
                  {formatCompactCurrency(stockStats.current)}
                </PrivacyMask>
              </p>
            </Card>
            <Card className="p-4 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 flex flex-col justify-center rounded-2xl">
              <p className="text-xs uppercase tracking-[0.18em] text-neutral-500 mb-2">
                Total Investment
              </p>
              <p className="text-lg sm:text-2xl font-bold text-neutral-900 dark:text-white">
                <PrivacyMask>
                  {formatCompactCurrency(stockStats.invested)}
                </PrivacyMask>
              </p>
            </Card>
            <Card className="p-4 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 flex flex-col justify-center rounded-2xl">
              <p className="text-xs uppercase tracking-[0.18em] text-neutral-500 mb-2">
                Total P&amp;L
              </p>
              <div
                className={`flex items-baseline gap-1.5 flex-wrap ${stockStats.pnl >= 0 ? "text-green-500" : "text-red-500"
                  }`}>
                <p className="text-lg sm:text-2xl font-bold">
                  <PrivacyMask>
                    {stockStats.pnl >= 0 ? "+" : ""}
                    {formatCompactCurrency(Math.abs(stockStats.pnl))}
                  </PrivacyMask>
                </p>
                <p className="text-xs sm:text-sm font-medium">
                  ({stockStats.pnl >= 0 ? "+" : ""}
                  {formatPercent(stockStats.pnlPct)})
                </p>
              </div>
            </Card>
            <Card className="p-4 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 flex flex-col justify-center rounded-2xl">
              {/* Two XIRRs on this page use different trades: this card counts every trade
                  (sold stocks included); the benchmark card below counts current holdings only. */}
              <p className="text-xs uppercase tracking-[0.18em] text-neutral-500 mb-2">
                Lifetime XIRR
              </p>
              <p
                className={`text-lg sm:text-2xl font-bold ${portfolioXirr === null ? "text-neutral-500" : portfolioXirr >= 0 ? "text-green-500" : "text-red-500"
                  }`}>
                {portfolioXirr === null ? "--" : formatPercent(portfolioXirr)}
              </p>
              <p className="text-[10px] sm:text-xs text-neutral-500 mt-1">Incl. sold stocks</p>
            </Card>
          </div>

          {stockBench && stockBench.portfolio_xirr !== null && (
            <BenchmarkCard
              portfolioXirr={stockBench.portfolio_xirr}
              benchmarkXirr={stockBench.benchmark_xirr}
              benchmarkName={stockBench.name || "Nifty 50"}
              portfolioLabel="Your XIRR (current holdings)"
            />
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                size={16}
              />
              <input
                type="text"
                placeholder="Search by symbol or company..."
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
            <div className="flex gap-2 flex-wrap items-center">
              {/* View Toggle: Segmented Control (Cards vs Compact) */}
              <div
                className="flex items-center p-0.5 bg-neutral-100 dark:bg-white/5 border border-neutral-200/80 dark:border-white/10 rounded-xl shadow-xs"
                role="group"
                aria-label="Holdings View Mode"
              >
                <button
                  type="button"
                  onClick={() => handleSetViewMode("detailed")}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${viewMode === "detailed"
                      ? "bg-white dark:bg-white/15 text-primary-600 dark:text-white shadow-xs"
                      : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                    }`}
                  title="Detailed Cards View"
                >
                  <LayoutGrid size={13} className="shrink-0" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetViewMode("compact")}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${viewMode === "compact"
                      ? "bg-white dark:bg-white/15 text-primary-600 dark:text-white shadow-xs"
                      : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                    }`}
                  title="Compact List View"
                >
                  <List size={13} className="shrink-0" />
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

              <Select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="Sort stocks"
                className="px-3 py-2 bg-neutral-100 dark:bg-white/5 border border-transparent focus:border-primary-500 rounded-xl text-xs font-medium text-neutral-600 dark:text-neutral-300 outline-none">
                <option value="value">Sort: Value</option>
                <option value="day_change_pct">Sort: Daily Change (%)</option>
                <option value="day_change">Sort: Daily P&amp;L (₹)</option>
                <option value="pnl">Sort: Overall P&amp;L (%)</option>
                <option value="quantity">Sort: Quantity</option>
                <option value="symbol">Sort: Name</option>
                <option value="ltp">Sort: LTP</option>
                <option value="invested">Sort: Invested</option>
                <option value="pnl_amt">Sort: Overall P&amp;L (₹)</option>
                <option value="xirr">Sort: XIRR</option>
              </Select>
              <Select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as "asc" | "desc")}
                aria-label="Sort order"
                className="px-3 py-2 bg-neutral-100 dark:bg-white/5 border border-transparent focus:border-primary-500 rounded-xl text-xs font-medium text-neutral-600 dark:text-neutral-300 outline-none">
                <option value="desc">{sortBy === "symbol" ? "Z to A" : "High to Low"}</option>
                <option value="asc">{sortBy === "symbol" ? "A to Z" : "Low to High"}</option>
              </Select>
            </div>
          </div>
        </div>
      )}

      {/* Stock List or Clean Zero State */}
      {manualStocks.length === 0 && !isLoading ? (
        <div className="flex flex-col items-center justify-center p-5 sm:p-8 text-center bg-white dark:bg-surface rounded-2xl sm:rounded-3xl border border-neutral-200/80 dark:border-white/5 shadow-xs max-w-xl mx-auto my-3 sm:my-6 space-y-4 sm:space-y-5">
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-primary-50 dark:bg-primary-500/10 text-primary-600 dark:text-primary-400 rounded-2xl flex items-center justify-center shadow-2xs">
            <TrendingUp className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>

          <div className="space-y-1 sm:space-y-1.5 max-w-md">
            <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-white tracking-tight">
              Track Your Stock Portfolio
            </h2>
            <p className="text-neutral-500 dark:text-neutral-400 leading-relaxed text-xs sm:text-sm">
              Import your broker tradebook to automatically sync holdings with live NSE/BSE quotes, money-weighted XIRR, and capital gains tax reports.
            </p>
          </div>

          {/* Supported Brokers Pills */}
          <div className="w-full flex items-center justify-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mr-0.5">
              Supported:
            </span>
            {["Zerodha", "Groww", "Upstox", "Angel One", "ICICI Direct", "Custom CSV"].map((broker) => (
              <span
                key={broker}
                className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-neutral-100 dark:bg-white/5 text-neutral-700 dark:text-neutral-300 border border-neutral-200/70 dark:border-white/10"
              >
                {broker}
              </span>
            ))}
          </div>

          {/* Action Cards */}
          <div className="w-full space-y-2.5">
            {/* Primary Action: Import Broker Tradebook */}
            <button
              onClick={() => setShowTradebookModal(true)}
              className="group w-full flex items-center justify-between p-3.5 sm:p-4 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl transition-all shadow-md shadow-primary-500/20 active:scale-[0.98]"
            >
              <div className="flex items-center gap-3 text-left min-w-0">
                <div className="p-2 sm:p-2.5 bg-white/10 rounded-xl shrink-0">
                  <FileSpreadsheet className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-sm sm:text-base">
                      Upload Broker Statement
                    </span>
                    <span className="text-[9px] sm:text-[10px] font-bold text-emerald-300 bg-emerald-500/20 px-1.5 py-0.5 rounded-md shrink-0">
                      Auto-Import
                    </span>
                  </div>
                  <div className="text-[11px] sm:text-xs text-primary-100/80 mt-0.5 truncate">
                    Drop Zerodha, Groww, Upstox, Angel One CSV
                  </div>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-white/70 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
            </button>

            {/* Secondary Action: Add Manually */}
            <button
              onClick={() => {
                setShowStockModal(true);
                setStockModalTab("MANUAL");
              }}
              className="group w-full flex items-center justify-between p-3.5 sm:p-4 bg-neutral-50 dark:bg-white/[0.03] hover:bg-neutral-100 dark:hover:bg-white/[0.06] border border-neutral-200 dark:border-white/10 rounded-2xl transition-all active:scale-[0.98]"
            >
              <div className="flex items-center gap-3 text-left min-w-0">
                <div className="p-2 sm:p-2.5 bg-neutral-200/60 dark:bg-white/10 rounded-xl text-neutral-700 dark:text-neutral-300 shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-neutral-900 dark:text-white text-sm sm:text-base">
                    Add Single Trade Manually
                  </div>
                  <div className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                    Search 5,000+ stocks with live price auto-fetch
                  </div>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-neutral-400 group-hover:text-neutral-600 dark:group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
            </button>
          </div>

          {/* 3-Step Walkthrough Banner */}
          <div className="w-full p-3 sm:p-3.5 rounded-2xl bg-neutral-50/80 dark:bg-white/[0.02] border border-neutral-200/60 dark:border-white/5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mb-2 text-left sm:text-center">
              How It Works in 3 Steps:
            </p>
            <div className="grid grid-cols-3 gap-2 text-left">
              <div className="space-y-0.5">
                <span className="inline-block w-4 h-4 rounded-full bg-primary-100 dark:bg-primary-500/20 text-primary-700 dark:text-primary-300 text-[10px] font-bold text-center leading-4">
                  1
                </span>
                <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 leading-tight">
                  Export CSV
                </p>
                <p className="text-[10px] text-neutral-400 leading-tight">
                  From your broker
                </p>
              </div>
              <div className="space-y-0.5">
                <span className="inline-block w-4 h-4 rounded-full bg-primary-100 dark:bg-primary-500/20 text-primary-700 dark:text-primary-300 text-[10px] font-bold text-center leading-4">
                  2
                </span>
                <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 leading-tight">
                  Auto-Verify
                </p>
                <p className="text-[10px] text-neutral-400 leading-tight">
                  Skips duplicates
                </p>
              </div>
              <div className="space-y-0.5">
                <span className="inline-block w-4 h-4 rounded-full bg-primary-100 dark:bg-primary-500/20 text-primary-700 dark:text-primary-300 text-[10px] font-bold text-center leading-4">
                  3
                </span>
                <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 leading-tight">
                  Live Insights
                </p>
                <p className="text-[10px] text-neutral-400 leading-tight">
                  P&amp;L, XIRR &amp; Tax
                </p>
              </div>
            </div>
          </div>

          {/* 3 Value Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full text-left">
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-neutral-50/60 dark:bg-white/[0.02] border border-neutral-200/50 dark:border-white/5">
              <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                <BarChart2 size={14} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 truncate">
                  Live NSE/BSE Quotes
                </p>
                <p className="text-[10px] text-neutral-400 truncate">
                  Daily price updates
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-neutral-50/60 dark:bg-white/[0.02] border border-neutral-200/50 dark:border-white/5">
              <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                <TrendingUp size={14} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 truncate">
                  Weighted Avg &amp; XIRR
                </p>
                <p className="text-[10px] text-neutral-400 truncate">
                  Accurate returns
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-neutral-50/60 dark:bg-white/[0.02] border border-neutral-200/50 dark:border-white/5">
              <div className="p-1.5 rounded-lg bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 shrink-0">
                <FileSpreadsheet size={14} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 truncate">
                  Capital Gains Tax
                </p>
                <p className="text-[10px] text-neutral-400 truncate">
                  ITR-ready STCG/LTCG
                </p>
              </div>
            </div>
          </div>

          {/* Footer helper links */}
          <div className="pt-2 border-t border-neutral-100 dark:border-white/5 w-full flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 text-xs text-neutral-400">
            <a
              href="/assets/arthavi_sample_tradebook.csv"
              download
              className="hover:text-primary-600 dark:hover:text-primary-400 flex items-center gap-1 font-semibold transition-colors"
            >
              <Download size={13} />
              <span>Download sample CSV template</span>
            </a>
            <span className="hidden sm:inline opacity-40">•</span>
            <span className="flex items-center gap-1 text-[11px] sm:text-xs">
              <ShieldCheck size={13} className="text-emerald-500 shrink-0" />
              <span>Private &amp; secure (no broker password required)</span>
            </span>
          </div>
        </div>
      ) : (
        <div className="grid gap-4">
          {viewMode === "compact" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="sm:hidden text-[11px] font-medium text-primary-700 dark:text-primary-300">⇄ Swipe for more</span>
                {activeProfileId === "all" && (() => {
                  const ids = Array.from(new Set(filteredStocks.flatMap((st) => (st.profile_breakdown || []).map((pb: any) => pb.profile_id))));
                  if (ids.length < 2) return null;
                  return (
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                      {ids.map((id) => {
                        const p = profiles.find((pr) => pr.id === id);
                        return (
                          <span key={`legend-${id}`} className="inline-flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full ${PROFILE_DOT[getRelationForProfile(id).toUpperCase()] ?? "bg-pink-500"}`} />
                            {p?.name ?? "Member"}
                          </span>
                        );
                      })}
                      <span className="hidden sm:inline text-neutral-400 dark:text-neutral-500">· tap dots for split</span>
                    </div>
                  );
                })()}
                {/* Column picker: users choose which columns the compact table shows */}
                <details ref={colPickerRef} className="relative ml-auto">
                  <summary className="list-none cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-neutral-100 dark:bg-white/5 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-white/10">
                    <SlidersHorizontal size={13} /> Columns
                    {hiddenCols.length > 0 && (
                      <span className="px-1.5 rounded-full bg-primary-600 text-white text-[10px] leading-4">{COMPACT_COLUMNS.length - hiddenCols.length}/{COMPACT_COLUMNS.length}</span>
                    )}
                  </summary>
                  <div className="absolute right-0 z-30 mt-1 w-48 p-2 rounded-xl bg-white dark:bg-surface border border-neutral-200 dark:border-white/10 shadow-lg space-y-0.5">
                    <div className="flex items-center justify-between px-1.5 pb-1 mb-1 border-b border-neutral-100 dark:border-white/5">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-neutral-400">Show columns</span>
                      {hiddenCols.length > 0 && (
                        <button type="button" onClick={() => { setHiddenCols([]); localStorage.removeItem("stocks_compact_hidden_cols"); }}
                          className="text-[11px] font-bold text-primary-600 dark:text-primary-400">Show all</button>
                      )}
                    </div>
                    {COMPACT_COLUMNS.map((c) => (
                      <label key={c.key} className="flex items-center gap-2 px-1.5 py-1 rounded-md text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/5 cursor-pointer">
                        <input type="checkbox" checked={!hiddenCols.includes(c.key)} onChange={() => toggleCol(c.key)} className="accent-primary-600" />
                        {c.label}
                      </label>
                    ))}
                  </div>
                </details>
              </div>

              <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-thin">
                <table className="w-full text-xs sm:text-[13px] tabular-nums bg-white dark:bg-surface border border-neutral-200/80 dark:border-white/[0.06] rounded-2xl border-separate border-spacing-0 overflow-hidden">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-neutral-400 bg-neutral-50/70 dark:bg-white/[0.02]">
                      {[{ key: "symbol" as SortKey, label: "Stock" }, ...COMPACT_COLUMNS.filter((c) => !hiddenCols.includes(c.key))].map((c) => (
                        <th
                          key={c.key}
                          aria-sort={sortBy === c.key ? (sortOrder === "asc" ? "ascending" : "descending") : undefined}
                          className={`px-3 py-2 font-semibold whitespace-nowrap border-b border-neutral-100 dark:border-white/5 ${c.key === "symbol" ? "text-left sticky left-0 bg-neutral-50 dark:bg-surface z-10" : "text-right"}`}>
                          <button type="button" onClick={() => toggleSort(c.key)} title="Sort (click again to reverse)" className={`group/sort inline-flex items-center gap-0.5 uppercase hover:text-neutral-700 dark:hover:text-neutral-200 ${sortBy === c.key ? "text-primary-600 dark:text-primary-400" : ""}`}>
                            {c.label}
                            {sortBy === c.key
                              ? (sortOrder === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} />)
                              : <ArrowUpDown size={11} className="opacity-0 group-hover/sort:opacity-60 transition-opacity" />}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStocks.map((stock) => {
                      const invested = stock.value - (stock.pnl || 0);
                      const gain = stock.pnl || 0;
                      const tone = (v: number | null | undefined) => (v === null || v === undefined ? "text-neutral-500" : v >= 0 ? "text-emerald-500" : "text-red-500");
                      const signed = (v: number | null | undefined) => (v === null || v === undefined ? "--" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);
                      const inr = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
                      const short = Boolean(stock.held_under_one_year);
                      const x = stock.xirr === undefined || stock.xirr === null ? null : rateToShow(stock.xirr, stock.pnl_pct, short);
                      const cells: Record<string, React.ReactNode> = {
                        ltp: (
                          <span title={stock.live_price === false ? "We could not find a live price for this symbol. Value uses the last price we had." : undefined}
                            className={stock.live_price === false ? "text-amber-600 dark:text-amber-400" : ""}>
                            {/* BUG-098: the price job finds no price for this symbol */}
                            ₹{stock.current_price?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            {stock.live_price === false && activeProfileId !== "all" && (
                              <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFixStock(stock); }}
                                className="ml-1.5 text-[11px] font-bold text-primary-600 dark:text-primary-400 underline">Fix</button>
                            )}
                          </span>
                        ),
                        quantity: stock.quantity,
                        avg_price: stock.avg_price == null ? "--" : `₹${stock.avg_price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                        invested: <PrivacyMask>{inr(invested)}</PrivacyMask>,
                        value: <span className="font-bold text-neutral-900 dark:text-white"><PrivacyMask>{inr(stock.value)}</PrivacyMask></span>,
                        pnl_amt: <span className={`font-bold ${tone(gain)}`}><PrivacyMask>{gain >= 0 ? "+" : "-"}{inr(Math.abs(gain))}</PrivacyMask></span>,
                        pnl: <span className={`font-semibold ${tone(stock.pnl_pct)}`}>{signed(stock.pnl_pct)}</span>,
                        day_change_pct: <span className={`font-semibold ${tone(stock.day_change_pct)}`}>{signed(stock.day_change_pct)}</span>,
                        /* BUG-077: plain return, marked, when held under a year */
                        xirr: <span className={`font-semibold ${tone(x)}`} title={short ? UNDER_ONE_YEAR_NOTE : undefined}>{x === null ? "--" : `${x.toFixed(2)}%`}{short && x !== null && <span className="ml-1 px-1 rounded bg-neutral-100 dark:bg-white/10 text-[9px] font-semibold text-neutral-500 dark:text-neutral-400 align-middle">&lt;1y</span>}</span>,
                      };
                      const href = `/holdings/stocks/${encodeURIComponent(stock.symbol)}`;
                      return (
                        <tr key={stock.id || stock.symbol} className="group hover:bg-neutral-50 dark:hover:bg-surface-highlight">
                          <td className="px-3 py-2 sticky left-0 z-10 bg-white dark:bg-surface group-hover:bg-neutral-50 dark:group-hover:bg-surface-highlight border-b border-neutral-100 dark:border-white/5 min-w-[150px] max-w-[240px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <Link href={href} className="font-bold text-neutral-900 dark:text-white hover:text-primary-600 truncate" title={stock.company_name}>
                                {stock.symbol}
                              </Link>
                              {/* Who holds it: one dot per family member (legend above); tap for values */}
                              {activeProfileId === "all" && stock.profile_breakdown?.length > 0 && (
                                <button
                                  type="button"
                                  data-holders
                                  aria-label={`Held by ${stock.profile_breakdown.map((pb: any) => pb.profile_name).join(", ")}`}
                                  onClick={(e) => {
                                    const r = e.currentTarget.getBoundingClientRect();
                                    setHolders(holders?.stock === stock ? null : { stock, top: r.top, bottom: r.bottom, left: r.left });
                                  }}
                                  className="shrink-0 flex items-center gap-1 p-1 -m-1 rounded-full hover:bg-neutral-100 dark:hover:bg-white/10">
                                  {stock.profile_breakdown.map((pb: any, idx: number) => (
                                    <span key={`stock-pb-dot-${pb.profile_id}-${idx}`}
                                      className={`w-2 h-2 rounded-full ${PROFILE_DOT[getRelationForProfile(pb.profile_id).toUpperCase()] ?? "bg-pink-500"}`} />
                                  ))}
                                </button>
                              )}
                            </div>
                          </td>
                          {COMPACT_COLUMNS.filter((c) => !hiddenCols.includes(c.key)).map((c) => (
                            <td key={c.key} className="px-3 py-2 text-right whitespace-nowrap text-neutral-700 dark:text-neutral-300 border-b border-neutral-100 dark:border-white/5">
                              <Link href={href} className="block">{cells[c.key]}</Link>
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                  {filteredStocks.length > 1 && (() => {
                    const tInvested = filteredStocks.reduce((sum, st) => sum + (st.value || 0) - (st.pnl || 0), 0);
                    const tValue = filteredStocks.reduce((sum, st) => sum + (st.value || 0), 0);
                    const tGain = tValue - tInvested;
                    const tPct = tInvested > 0 ? (tGain / tInvested) * 100 : null;
                    const inr = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
                    const totals: Record<string, React.ReactNode> = {
                      invested: <PrivacyMask>{inr(tInvested)}</PrivacyMask>,
                      value: <PrivacyMask>{inr(tValue)}</PrivacyMask>,
                      pnl_amt: <span className={tGain >= 0 ? "text-emerald-500" : "text-red-500"}><PrivacyMask>{tGain >= 0 ? "+" : "-"}{inr(Math.abs(tGain))}</PrivacyMask></span>,
                      pnl: tPct === null ? "--" : <span className={tPct >= 0 ? "text-emerald-500" : "text-red-500"}>{tPct >= 0 ? "+" : ""}{tPct.toFixed(2)}%</span>,
                    };
                    return (
                      <tfoot>
                        <tr className="bg-neutral-50/70 dark:bg-white/[0.02] font-bold text-neutral-900 dark:text-white">
                          <td className="px-3 py-2.5 sticky left-0 z-10 bg-neutral-50 dark:bg-surface text-xs">Total <span className="font-medium text-neutral-400">({filteredStocks.length})</span></td>
                          {COMPACT_COLUMNS.filter((c) => !hiddenCols.includes(c.key)).map((c) => (
                            <td key={c.key} className="px-3 py-2.5 text-right whitespace-nowrap">{totals[c.key] ?? ""}</td>
                          ))}
                        </tr>
                      </tfoot>
                    );
                  })()}
                </table>
              </div>
              {/* Portal to <body>: an animated (transformed) parent would otherwise move a fixed popover */}
              {holders && createPortal(
                <>
                  {/* Phones: bottom sheet with a backdrop; larger screens: popover next to the dots */}
                  <div data-holders className="sm:hidden fixed inset-0 z-[60] bg-black/30" onClick={() => setHolders(null)} />
                  <div data-holders role="dialog" aria-label={`${holders.stock.symbol} holders`}
                    style={window.innerWidth >= 640 ? {
                      left: Math.max(8, Math.min(holders.left, window.innerWidth - 248)),
                      ...(holders.bottom + 180 > window.innerHeight ? { bottom: window.innerHeight - holders.top + 6 } : { top: holders.bottom + 6 }),
                    } : undefined}
                    className="fixed z-[61] inset-x-0 bottom-0 sm:inset-x-auto sm:bottom-auto sm:w-60 p-4 sm:p-3 rounded-t-2xl sm:rounded-xl bg-white dark:bg-surface border border-neutral-200 dark:border-white/10 shadow-xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-3">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-neutral-400">{holders.stock.symbol} · held by</p>
                      <button type="button" onClick={() => setHolders(null)} aria-label="Close"
                        className="-m-1 p-1 rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
                        <XCircle size={14} />
                      </button>
                    </div>
                    <div className="space-y-2 sm:space-y-1.5">
                      {holders.stock.profile_breakdown.map((pb: any, idx: number) => {
                        const share = holders.stock.value > 0 ? (pb.value / holders.stock.value) * 100 : 0;
                        return (
                          <div key={`pop-${pb.profile_id}-${idx}`} className="flex items-center gap-2 text-sm sm:text-xs">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${PROFILE_DOT[getRelationForProfile(pb.profile_id).toUpperCase()] ?? "bg-pink-500"}`} />
                            <span className="flex-1 truncate text-neutral-700 dark:text-neutral-300">{pb.profile_name}</span>
                            <span className="font-semibold tabular-nums text-neutral-900 dark:text-white">
                              <PrivacyMask>₹{Math.round(pb.value).toLocaleString("en-IN")}</PrivacyMask>
                            </span>
                            <span className="w-9 text-right tabular-nums text-neutral-400">{share.toFixed(0)}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>,
                document.body,
              )}
              {!hiddenCols.includes("xirr") && filteredStocks.some((st) => st.held_under_one_year) && (
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 px-1">
                  <span className="px-1 mr-1 rounded bg-neutral-100 dark:bg-white/10 text-[9px] font-semibold">&lt;1y</span>
                  Held under 1 year: XIRR shows the plain return, not a yearly rate.
                </p>
              )}
            </div>
          ) : (
            filteredStocks.map((stock) => (
              <Card
                key={stock.id || stock.symbol}
                className="p-4 bg-white dark:bg-surface border border-neutral-200 dark:border-white/5 flex flex-col gap-3.5 group hover:border-primary-500/20 hover:shadow-lg hover:shadow-black/5 dark:hover:shadow-black/20 transition-all rounded-3xl overflow-hidden">
                <Link
                  href={`/holdings/stocks/${encodeURIComponent(stock.symbol)}`}
                  className="flex items-start justify-between gap-3 group/header cursor-pointer">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <h3 className="text-xl font-black tracking-tight text-neutral-900 dark:text-white group-hover/header:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                        {stock.symbol}
                      </h3>
                      {(() => {
                        const cap = getStockCapTier(stock.market_cap);
                        if (!cap) return null;
                        return (
                          <span className={`px-2 py-0.5 rounded-md text-[9px] font-semibold border ${cap.color} shrink-0`}>
                            {cap.label}
                          </span>
                        );
                      })()}
                      {stock.sector && (
                        <span className="px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-white/10 text-[9px] font-semibold uppercase tracking-[0.12em] text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-white/5 max-w-[120px] truncate">
                          {stock.sector}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate pr-2">
                      {stock.company_name !== stock.symbol
                        ? stock.company_name
                        : "Equity Share"}
                    </p>
                    {stock.profile_breakdown && stock.profile_breakdown.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {stock.profile_breakdown.map((pb: any, idx: number) => {
                          const relation = getRelationForProfile(pb.profile_id);
                          const formattedValue = pb.value >= 100000
                            ? `₹${(pb.value / 100000).toFixed(2)}L`
                            : `₹${pb.value.toLocaleString("en-IN")}`;
                          return (
                            <span
                              key={`stock-pb-card-${pb.profile_id}-${idx}`}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${getProfileBadgeColor(
                                relation
                              )}`}
                            >
                              <span className="truncate max-w-[80px]">{pb.profile_name}</span>
                              <span className="opacity-60">•</span>
                              <span>{formattedValue}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex items-start gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-xl font-bold text-neutral-900 dark:text-white leading-none mb-1.5">
                        <PrivacyMask>
                          {stock.value > 0 ? (
                            formatCompactCurrency(stock.value)
                          ) : stock.quantity > 0 ? (
                            <span className="text-sm font-medium text-yellow-600 dark:text-yellow-500 flex items-center gap-1">
                              <Loader2 size={12} className="animate-spin" />
                              Updating...
                            </span>
                          ) : (
                            "₹0"
                          )}
                        </PrivacyMask>
                      </div>
                      <div className="text-[10px] font-medium uppercase tracking-[0.1em] text-neutral-500">
                        Avg {formatPrice(stock.avg_price)}
                      </div>
                    </div>
                    <ChevronRight
                      className="mt-0.5 text-neutral-300 dark:text-neutral-600 group-hover/header:text-primary-500 group-hover/header:translate-x-1 transition-all shrink-0"
                      size={18}
                    />
                  </div>
                </Link>

                <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                  <div className="rounded-2xl bg-neutral-50 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/5 px-2.5 py-2">
                    <p className="text-[9px] uppercase tracking-[0.12em] text-neutral-500 mb-0.5">
                      Quantity
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-white truncate">
                      {stock.quantity} shares
                    </p>
                  </div>
                  <div className="rounded-2xl bg-neutral-50 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/5 px-2.5 py-2">
                    <p
                      className={`text-[9px] uppercase tracking-[0.12em] mb-0.5 ${stock.live_price === false ? "text-amber-600 dark:text-amber-400" : "text-neutral-500"}`}
                      title={stock.live_price === false ? "We could not find a live price for this symbol. Value uses the last price we had." : undefined}>
                      {stock.live_price === false ? "Not live" : "LTP"}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-white truncate">
                      {formatPrice(stock.current_price)}
                    </p>
                    {/* BUG-099 */}
                    {stock.live_price === false && activeProfileId !== "all" && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setFixStock(stock); }}
                                  className="text-[10px] font-bold text-primary-600 dark:text-primary-400 underline">
                                  Fix
                                </button>
                              )}
                  </div>
                  <div className="rounded-2xl bg-neutral-50 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/5 px-2.5 py-2 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.12em] text-neutral-500 mb-0.5">
                      <span>Day Change</span>
                      {stock.day_change_pct !== undefined && stock.day_change_pct !== null && (
                        <span
                          className={`font-semibold ${(stock.day_change || 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                            }`}
                        >
                          {(stock.day_change || 0) >= 0 ? "+" : ""}{stock.day_change_pct?.toFixed(2)}%
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs sm:text-sm font-semibold truncate ${(stock.day_change || 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                        }`}>
                      {(stock.day_change || 0) >= 0 ? "+" : "-"}₹{Math.abs(stock.day_change || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-neutral-50 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/5 px-2.5 py-2 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.12em] text-neutral-500 mb-0.5">
                      <span>P&amp;L</span>
                      <span
                        className={`font-bold ${(stock.pnl || 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                          }`}
                      >
                        {stock.pnl >= 0 ? "+" : ""}
                        {formatPercent(stock.pnl_pct)}
                      </span>
                    </div>
                    <p
                      className={`text-xs sm:text-sm font-bold truncate ${(stock.pnl || 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                        }`}>
                      <PrivacyMask>
                        {(stock.pnl || 0) >= 0 ? "+" : "-"}₹{Math.abs(stock.pnl || 0).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </PrivacyMask>
                    </p>
                  </div>
                  <div className="rounded-2xl bg-neutral-50 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/5 px-2.5 py-2">
                    {/* BUG-077: plain return, labelled, when held under a year */}
                    {(() => {
                      const short = Boolean(stock.held_under_one_year);
                      const x = stock.xirr === undefined || stock.xirr === null ? null : rateToShow(stock.xirr, stock.pnl_pct, short);
                      return (
                        <>
                          <p
                            className="text-[9px] uppercase tracking-[0.12em] text-neutral-500 mb-0.5"
                            title={short ? UNDER_ONE_YEAR_NOTE : undefined}>
                            {rateLabel("XIRR", short)}
                          </p>
                          <p
                            className={`text-xs sm:text-sm font-semibold truncate ${(x || 0) >= 0 ? "text-green-500" : "text-red-500"
                              }`}>
                            {x !== null ? formatPercent(x) : "--"}
                          </p>
                        </>
                      );
                    })()}
                  </div>
                  <div className="rounded-2xl bg-neutral-50 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/5 px-2.5 py-2">
                    <p className="text-[9px] uppercase tracking-[0.12em] text-neutral-500 mb-0.5">
                      Invested
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-white truncate">
                      <PrivacyMask>
                        {formatCompactCurrency(stock.value - (stock.pnl || 0))}
                      </PrivacyMask>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-neutral-100 dark:border-white/5 flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      setShowStockModal(true);
                      setStockModalTab("MANUAL");
                      setStockForm({
                        symbol: stock.symbol || "",
                        quantity: "",
                        price: stock.current_price
                          ? String(stock.current_price)
                          : "",
                        date: todayString(),
                        transaction_type: "BUY",
                      });
                      setIsValidSymbol(true);
                      setShowSearchResults(false);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-neutral-50 dark:bg-white/[0.04] text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors">
                    <TrendingUp size={14} /> Buy
                  </button>
                  <button
                    onClick={() => {
                      setShowStockModal(true);
                      setStockModalTab("MANUAL");
                      setStockForm({
                        symbol: stock.symbol || "",
                        quantity: "",
                        price: stock.current_price
                          ? String(stock.current_price)
                          : "",
                        date: todayString(),
                        transaction_type: "SELL",
                      });
                      setIsValidSymbol(true);
                      setShowSearchResults(false);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-neutral-50 dark:bg-white/[0.04] text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors">
                    <TrendingDown size={14} /> Sell
                  </button>
                  <button
                    onClick={() => setCorpActionStock(stock)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-neutral-50 dark:bg-white/[0.04] text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors"
                    title="Record a bonus, stock split, demerger, payout or Demat balance fix">
                    <Gift size={14} /> Bonus, Split &amp; more
                  </button>
                  <button
                    onClick={() => {
                      setEditingStock({ ...stock });
                      setIsEditModalOpen(true);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-neutral-50 dark:bg-white/[0.04] text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-primary-500 hover:bg-primary-50 dark:hover:bg-primary-500/10 transition-colors">
                    <Pencil size={14} /> Edit
                  </button>
                  <button
                    onClick={() => handleDeleteStock(stock.id)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-neutral-50 dark:bg-white/[0.04] text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors">
                    <Trash2 size={14} /> Delete
                  </button>
                  <button
                    onClick={() => setSelectedShareStock(stock)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-neutral-50 dark:bg-white/[0.04] text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors">
                    <Share2 size={14} /> Share
                  </button>
                </div>
              </Card>
            ))
          )}
          {manualStocks.length > 0 &&
            filteredStocks.length === 0 &&
            !isLoading && (
              <div className="text-center py-10 text-neutral-500 space-y-2">
                <p>No stocks match your search.</p>
                <div className="flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300">
                    Clear search
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowStockModal(true);
                      setStockModalTab("MANUAL");
                    }}
                    className="text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300">
                    Add New Stock
                  </button>
                </div>
              </div>
            )}
        </div>
      )}

      {/* Manual Stock/Import Modal */}
      <Modal
        isOpen={showStockModal}
        onClose={closeStockModal}
        title={
          stockModalTab === "MANUAL" ? "Buy / Sell Stock" : "Import Stocks"
        }>
        <div className="flex border-b border-neutral-200 dark:border-white/10 mb-6">
          <button
            onClick={() => setStockModalTab("MANUAL")}
            className={`flex-1 pb-3 text-sm font-medium border-b-2 transition-colors ${stockModalTab === "MANUAL"
                ? "border-primary-500 text-primary-600 dark:text-primary-400"
                : "border-transparent text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
              }`}>
            Enter Manually
          </button>
          {/* BUG-057: opens the tradebook import with preview and split/bonus confirmation,
              not the old direct import (which saved trades without either). */}
          <button
            type="button"
            onClick={() => {
              closeStockModal();
              setTradebookInitialMode("TRADEBOOK");
              setShowTradebookModal(true);
            }}
            className="flex-1 pb-3 text-sm font-medium border-b-2 border-transparent text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 transition-colors flex items-center justify-center gap-1.5">
            <FileSpreadsheet size={15} />
            <span>Upload Tradebook</span>
          </button>
        </div>

        {/* Target Profile Selector */}
        <div className="mb-6">
          <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">
            Target Profile
          </label>
          <Select
            value={targetProfileId}
            onChange={(e) => setTargetProfileId(e.target.value)}
            required
            className="w-full bg-neutral-50 dark:bg-black/20 border border-transparent focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm font-semibold outline-none transition-all dark:text-white"
          >
            <option value="" disabled>Select Profile</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.relation})
              </option>
            ))}
          </Select>
        </div>

        {stockModalTab === "MANUAL" ? (
          <form onSubmit={handleAddStock} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 bg-neutral-100 dark:bg-white/5 p-1 rounded-lg">
              <button
                type="button"
                onClick={() =>
                  setStockForm({ ...stockForm, transaction_type: "BUY" })
                }
                className={`px-3 py-2 text-sm font-medium rounded-md transition-colors ${stockForm.transaction_type === "BUY"
                    ? "bg-white dark:bg-surface text-primary-600 dark:text-primary-400 shadow-sm"
                    : "text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white"
                  }`}>
                Buy
              </button>
              <button
                type="button"
                onClick={() =>
                  setStockForm({ ...stockForm, transaction_type: "SELL" })
                }
                className={`px-3 py-2 text-sm font-medium rounded-md transition-colors ${stockForm.transaction_type === "SELL"
                    ? "bg-white dark:bg-surface text-primary-600 dark:text-primary-400 shadow-sm"
                    : "text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white"
                  }`}>
                Sell
              </button>
            </div>

            <div className="relative">
              <Input
                label="Stock Symbol"
                value={stockForm.symbol}
                onChange={(e) => {
                  setStockForm({
                    ...stockForm,
                    symbol: e.target.value.toUpperCase(),
                  });
                  setIsValidSymbol(false);
                }}
                placeholder="search (e.g. RELIANCE)"
                required
              />
              {isSearching && (
                <div className="absolute right-3 top-[38px]">
                  <Loader2
                    size={16}
                    className="animate-spin text-neutral-400"
                  />
                </div>
              )}
              {showSearchResults && searchResults.length > 0 && (
                <div className="absolute z-50 w-full bg-white dark:bg-surface border border-neutral-200 dark:border-white/10 rounded-lg shadow-xl mt-1 max-h-60 overflow-y-auto">
                  {searchResults.map((result) => (
                    <button
                      key={result.symbol}
                      type="button"
                      onClick={() => selectStock(result.symbol)}
                      className="w-full text-left px-4 py-3 hover:bg-neutral-50 dark:hover:bg-white/5 border-b border-neutral-100 dark:border-white/5 last:border-0 flex justify-between items-center group">
                      <div>
                        <p className="font-semibold text-neutral-900 dark:text-white group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                          {result.symbol}
                        </p>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate max-w-[200px]">
                          {result.name}
                        </p>
                      </div>
                      <span className="text-xs font-mono bg-neutral-100 dark:bg-white/10 px-2 py-1 rounded text-neutral-600 dark:text-neutral-300">
                        NSE
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-1.5 ml-1 text-xs text-neutral-500 dark:text-neutral-400">
                {isValidSymbol
                  ? `Selected: ${stockForm.symbol}`
                  : stockForm.symbol.length > 2
                    ? isSearching
                      ? "Searching symbols..."
                      : searchResults.length > 0
                        ? "Select one symbol from the list."
                        : "No symbol found. Try company name or NSE symbol."
                    : "Type at least 3 letters to search (example: REL)."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Quantity"
                type="number"
                value={stockForm.quantity}
                onChange={(e) =>
                  setStockForm({ ...stockForm, quantity: e.target.value })
                }
                required
              />
              <div>
              <Input
                label={
                  stockForm.transaction_type === "SELL"
                    ? "Sell Price"
                    : "Buy Price"
                }
                type="number"
                value={stockForm.price}
                onChange={(e) =>
                  setStockForm({ ...stockForm, price: e.target.value })
                }
                required
              />
              <AmountHint value={stockForm.price} />
              </div>
            </div>
            <TradeChargesFields value={stockFees} onChange={setStockFees} />
            <DatePicker
              label="Date"
              value={stockForm.date}
              onChange={(v) =>
                setStockForm({ ...stockForm, date: v })
              }
              max={todayString()}
              required
            />
            {manualError && (
              <div className="p-3 text-xs rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-400 flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span className="leading-relaxed">{manualError}</span>
              </div>
            )}
            <Button
              type="submit"
              className="w-full"
              variant={stockForm.transaction_type === "SELL" ? "danger" : "primary"}
              isLoading={isSubmittingManual}
              disabled={
                !isValidSymbol || !stockForm.quantity || !stockForm.price
              }>
              {stockForm.transaction_type === "SELL"
                ? "Add Sell Transaction"
                : "Add Buy Transaction"}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleImportStocks} className="space-y-4">
            <div className="bg-blue-50/80 dark:bg-blue-500/10 p-3.5 rounded-xl text-blue-900 dark:text-blue-100 flex flex-col sm:flex-row justify-between sm:items-center gap-3 border border-blue-200/50 dark:border-blue-500/20">
              <div>
                <p className="font-semibold text-xs sm:text-sm flex items-center gap-1.5 text-blue-950 dark:text-blue-100">
                  <Sparkles size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />
                  Upload Broker Tradebook CSV
                </p>
                <p className="text-xs text-blue-700 dark:text-blue-300 mt-0.5">
                  Supports <b>Zerodha, Groww, AngelOne</b>, or custom sheets (needs <b>Instrument, Qty, Avg Cost</b>; optional <b>Purchase Date, Exchange</b>).
                </p>
              </div>
              <a
                href="/assets/stock_upload_sheet.csv"
                download="stock_upload_sheet.csv"
                className="flex items-center justify-center gap-1.5 text-xs font-semibold bg-white dark:bg-white/10 border border-blue-200 dark:border-blue-500/30 px-3 py-2 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-500/20 transition-colors shrink-0 shadow-xs">
                <Download size={13} />
                Sample CSV
              </a>
            </div>

            <div className="border-2 border-dashed border-neutral-300 dark:border-white/20 rounded-xl p-8 flex flex-col items-center justify-center bg-neutral-50 dark:bg-white/5 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors cursor-pointer relative">
              <input
                type="file"
                accept=".csv"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              {importFile ? (
                <div className="text-center">
                  <FileSpreadsheet className="w-10 h-10 text-green-500 mx-auto mb-2" />
                  <p className="font-medium text-neutral-900 dark:text-white">
                    {importFile.name}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {(importFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              ) : (
                <div className="text-center">
                  <Upload className="w-10 h-10 text-neutral-400 mx-auto mb-2" />
                  <p className="font-medium text-neutral-900 dark:text-white">
                    Click to upload CSV
                  </p>
                  <p className="text-xs text-neutral-500">
                    or drag and drop here
                  </p>
                </div>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isImporting}>
              {isImporting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Importing & Validating...
                </>
              ) : (
                "Import Stocks"
              )}
            </Button>
          </form>
        )}
      </Modal>

      {/* Import Result Feedback Modal */}
      <Modal
        isOpen={showImportResultModal}
        onClose={() => setShowImportResultModal(false)}
        title="CSV Import Summary">
        {importResult && (
          <div className="space-y-5">
            {/* Status Header */}
            <div
              className={`p-4 rounded-xl flex items-start gap-3 border ${importResult.status === "success"
                  ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-900 dark:text-emerald-200"
                  : importResult.status === "partial"
                    ? "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-900 dark:text-amber-200"
                    : "bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20 text-red-900 dark:text-red-200"
                }`}>
              {importResult.status === "success" ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : importResult.status === "partial" ? (
                <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <h4 className="font-semibold text-sm sm:text-base">
                  {importResult.status === "success"
                    ? "All Stocks Imported Successfully!"
                    : importResult.status === "partial"
                      ? `Imported ${importResult.added} stocks with ${importResult.failed} issue${importResult.failed !== 1 ? "s" : ""
                      }`
                      : "Failed to Import CSV Rows"}
                </h4>
                <p className="text-xs sm:text-sm mt-0.5 opacity-90">
                  {importResult.status === "success"
                    ? `All ${importResult.added} holdings have been added/synced to your portfolio.`
                    : `${importResult.added} out of ${importResult.total_rows} rows were imported. Please review the skipped rows below.`}
                </p>
              </div>
            </div>

            {/* Metrics Pills */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
              <div className="p-3 bg-neutral-50 dark:bg-white/5 rounded-xl border border-neutral-200/60 dark:border-white/10">
                <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">Total Rows</div>
                <div className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-white mt-0.5">
                  {importResult.total_rows}
                </div>
              </div>
              <div className="p-3 bg-emerald-50/60 dark:bg-emerald-500/10 rounded-xl border border-emerald-200/60 dark:border-emerald-500/20">
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Imported</div>
                <div className="text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                  {importResult.added}
                </div>
              </div>
              <div className="p-3 bg-red-50/60 dark:bg-red-500/10 rounded-xl border border-red-200/60 dark:border-red-500/20">
                <div className="text-xs text-red-600 dark:text-red-400 font-medium">Skipped</div>
                <div className="text-lg sm:text-xl font-bold text-red-700 dark:text-red-300 mt-0.5">
                  {importResult.failed}
                </div>
              </div>
            </div>

            {/* Error Breakdown List */}
            {importResult.errors && importResult.errors.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  <span>Issues Breakdown ({importResult.errors.length})</span>
                  <span className="text-neutral-500">Row & Details</span>
                </div>
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1 rounded-xl border border-neutral-200 dark:border-white/10 p-2.5 bg-neutral-50/50 dark:bg-white/[0.02]">
                  {importResult.errors.map((err, i) => (
                    <div
                      key={i}
                      className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-white/10 rounded-lg p-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 shadow-sm">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 rounded font-mono font-bold text-[11px]">
                          Row {err.row}
                        </span>
                        <span className="font-semibold text-neutral-900 dark:text-white">
                          {err.symbol || "Unknown Stock"}
                        </span>
                      </div>
                      <div className="text-neutral-600 dark:text-neutral-400 text-[11px] sm:text-xs">
                        {err.reason}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <a
                href="/assets/stock_upload_sheet.csv"
                download="stock_upload_sheet.csv"
                className="flex items-center justify-center gap-1.5 text-xs font-semibold border border-neutral-200 dark:border-white/10 px-4 py-2.5 rounded-xl hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors text-neutral-700 dark:text-neutral-300">
                <Download size={14} />
                Download Reference Template
              </a>
              <Button
                onClick={() => setShowImportResultModal(false)}
                className="w-full sm:flex-1">
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Import Error / Header Mismatch Modal */}
      <Modal
        isOpen={showImportErrorModal}
        onClose={() => setShowImportErrorModal(false)}
        title={importErrorModalData?.title || "CSV Upload Error"}>
        {importErrorModalData && (
          <div className="space-y-5">
            {/* Error Banner */}
            <div className="p-4 rounded-xl flex items-start gap-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-900 dark:text-red-200">
              <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <h4 className="font-semibold text-sm sm:text-base">
                  {importErrorModalData.title}
                </h4>
                <p className="text-xs sm:text-sm mt-0.5 opacity-90 leading-relaxed">
                  {importErrorModalData.message}
                </p>
              </div>
            </div>

            {/* Missing Columns Section */}
            {importErrorModalData.missing && importErrorModalData.missing.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-red-700 dark:text-red-400 flex items-center gap-1.5">
                  <XCircle size={14} />
                  <span>Missing Required Columns ({importErrorModalData.missing.length}):</span>
                </div>
                <div className="space-y-1.5">
                  {importErrorModalData.missing.map((col, i) => (
                    <div
                      key={i}
                      className="px-3 py-2 bg-red-50/70 dark:bg-red-500/10 border border-red-200/60 dark:border-red-500/20 rounded-lg text-xs font-medium text-red-800 dark:text-red-300 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                      <span>{col}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Detected Headers in Uploaded File */}
            {importErrorModalData.detected && importErrorModalData.detected.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 flex items-center justify-between">
                  <span>Columns Detected in Your File ({importErrorModalData.detected.length}):</span>
                </div>
                <div className="flex flex-wrap gap-1.5 p-3 rounded-xl bg-neutral-50 dark:bg-white/5 border border-neutral-200 dark:border-white/10">
                  {importErrorModalData.detected.map((h, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-md border border-neutral-200 dark:border-neutral-700 font-mono text-xs shadow-xs">
                      {h}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Helpful Hint */}
            <div className="p-3 bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/20 rounded-xl text-xs text-blue-800 dark:text-blue-300 leading-relaxed flex items-start gap-2">
              <Sparkles size={15} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold mb-0.5">Quick Solution:</p>
                <p>
                  Ensure your column header names match standard formats (e.g. <b>Instrument</b>, <b>Qty</b>, <b>Avg. cost</b>; optional <b>Purchase Date, Exchange</b>), or download our sample template below and paste your values into it.
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <a
                href="/assets/stock_upload_sheet.csv"
                download="stock_upload_sheet.csv"
                className="flex items-center justify-center gap-1.5 text-xs font-semibold bg-blue-50 dark:bg-blue-500/20 border border-blue-200 dark:border-blue-500/30 px-4 py-2.5 rounded-xl hover:bg-blue-100 dark:hover:bg-blue-500/30 transition-colors text-blue-700 dark:text-blue-200">
                <Download size={14} />
                Download Sample Template
              </a>
              <Button
                onClick={() => {
                  setShowImportErrorModal(false);
                  setTradebookInitialMode("TRADEBOOK");
                  setShowTradebookModal(true);
                }}
                className="w-full sm:flex-1">
                Upload Corrected File
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Stock Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingStock(null);
        }}
        title="Edit Stock Holding">
        <form onSubmit={handleUpdateStock} className="space-y-4">
          <Input
            label="Stock Symbol"
            value={editingStock?.symbol || ""}
            disabled
            className="bg-neutral-100 dark:bg-white/5 opacity-70"
          />
          <Input
            label="Quantity"
            type="number"
            value={editingStock?.quantity || ""}
            onChange={(e) =>
              setEditingStock({ ...editingStock, quantity: e.target.value })
            }
            required
            autoComplete="off"
          />
          <Input
            label="Average Buy Price (₹)"
            type="number"
            value={editingStock?.avg_price || ""}
            onChange={(e) =>
              setEditingStock({ ...editingStock, avg_price: e.target.value })
            }
            required
            autoComplete="off"
          />
          <AmountHint value={editingStock?.avg_price || ""} />
          <DatePicker
            label="Investment Date"
            value={editingStock?.acquisition_date || ""}
            onChange={(v) =>
              setEditingStock({ ...editingStock, acquisition_date: v })
            }
            required
            max={todayString()}
          />
          <Button type="submit" className="w-full">
            Update Holding
          </Button>
        </form>
      </Modal>

      <ShareStockModal
        isOpen={!!selectedShareStock}
        onClose={() => setSelectedShareStock(null)}
        stock={selectedShareStock}
      />

      <TradebookImportModal
        isOpen={showTradebookModal}
        initialMode={tradebookInitialMode}
        onClose={() => {
          setShowTradebookModal(false);
          setTradebookInitialMode("HOLDINGS");
        }}
        onOpenDematReconcile={() => setShowDematReconcileModal(true)}
        onSuccess={() => {
          loadData(false);
          showToast("Broker tradebook imported successfully!", "success");
        }}
      />

      <DematReconcileModal
        isOpen={showDematReconcileModal}
        onClose={() => setShowDematReconcileModal(false)}
        onSuccess={() => {
          loadData(false);
          showToast("Holdings reconciled with Demat successfully!", "success");
        }}
      />

      <FixStockSymbolModal
        stock={fixStock}
        onClose={() => setFixStock(null)}
        onFixed={(symbol) => {
          setFixStock(null);
          loadData(false);
          showToast(`Fixed: now tracking ${symbol} with a live price`, "success");
        }}
      />

      <CorporateActionModal
        isOpen={!!corpActionStock}
        onClose={() => setCorpActionStock(null)}
        initialSymbol={corpActionStock?.symbol || ""}
        currentHolding={
          corpActionStock?.quantity
            ? {
              quantity: corpActionStock.quantity,
              avg_price: corpActionStock.avg_price,
              value: corpActionStock.value,
            }
            : undefined
        }
        onSuccess={() => {
          setCorpActionStock(null);
          loadData(false);
          showToast("Corporate action applied successfully!", "success");
        }}
      />
    </div>
  );
}
