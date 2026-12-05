"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppSkeleton from "@/components/ui/AppSkeleton";
import { api } from "@/lib/api";
import { analytics } from "@/lib/analytics";
import { useProfile } from "@/context/ProfileContext";

import NetWorthCard from "@/components/features/NetWorthCard";
import PortfolioSummary from "@/components/features/PortfolioSummary";
import FamilyPortfolioSummary from "@/components/features/FamilyPortfolioSummary";
import BenchmarkGrowthCard from "@/components/features/BenchmarkGrowthCard";
import GoalCard from "@/components/features/GoalCard";
import TopHoldingsCard from "@/components/features/TopHoldingsCard";
import Button from "@/components/ui/Button";
import Toast, { ToastType } from "@/components/ui/Toast";
import OnboardingWizard from "@/components/features/OnboardingWizard";
import {
  FileText,
  AlertTriangle,
  ArrowRight,
  Gift,
  Loader2,
  TrendingUp,
  LineChart,
  Users,
  Plus,
  ShieldCheck,
  Target,
} from "lucide-react";

import InsightsCard from "@/components/features/InsightsCard";
import PortfolioHealthCard from "@/components/features/PortfolioHealthCard";
import BenchmarkCard from "@/components/features/BenchmarkCard";
import AssetAllocationCard from "@/components/features/AssetAllocationCard";
import MarketCapAllocationCard from "@/components/features/MarketCapAllocationCard";
import CustomizeAssetsModal from "@/components/features/CustomizeAssetsModal";
import {
  useAssetPreferences,
  countActiveAssets,
  syncPreferencesFromBackend,
} from "@/lib/assetPreferences";

export default function HomePage() {
  const router = useRouter();
  const { activeProfileId, profiles, loading: profileLoading, refreshProfiles, changeActiveProfile } = useProfile();
  const [netWorth, setNetWorth] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [familySummary, setFamilySummary] = useState<any>(null);
  const [marketCapData, setMarketCapData] = useState<any>(null);
  const [goals, setGoals] = useState<any[]>([]);
  const [topHoldings, setTopHoldings] = useState<any[]>([]);
  const [insights, setInsights] = useState<any[]>([]); // New State
  const [userProfile, setUserProfile] = useState<any>(null); // New State

  const [benchmark, setBenchmark] = useState<any>(null); // New State
  const [insuranceData, setInsuranceData] = useState<any>(null);
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);
  const { preferences: assetPrefs, updatePreferences: setAssetPrefs } = useAssetPreferences(activeProfileId);
  const [loading, setLoading] = useState(true);
  const [isBackgroundRefreshing, setIsBackgroundRefreshing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>("");

  // Toast State
  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: ToastType;
  }>({ show: false, message: "", type: "info" });

  const showToast = (message: string, type: ToastType) => {
    setToast({ show: true, message, type });
  };

  // 1. One-time mount effect for UTM Analytics
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const utmCampaign = urlParams.get("utm_campaign");
      const utmSource = urlParams.get("utm_source");
      const utmMedium = urlParams.get("utm_medium");

      if (
        utmCampaign === "weekly_summary" ||
        utmSource === "weekly_summary" ||
        urlParams.get("ref") === "weekly_summary"
      ) {
        analytics.track({
          name: "weekly_summary_clicked",
          properties: {
            medium: (utmMedium as "email" | "push") || "email",
            cohort_week: urlParams.get("cohort_week") || "unknown",
          },
        });
      }
    }
  }, []);

  // 2. Profile-aware data loading
  useEffect(() => {
    loadData();
  }, [activeProfileId]);

  const loadData = async () => {
    try {
      console.log("Loading dashboard data directly via API...", activeProfileId);
      setError("");
      setLoading(true);

      const userEmail = typeof window !== "undefined" ? localStorage.getItem("user_email") || "anonymous" : "anonymous";

      if (activeProfileId === "all") {
        // 1. Clear individual-only state
        setNetWorth(null);
        setInsights([]);
        setBenchmark(null);

        // 2. Fetch Fresh Family Data directly from API
        const [famData, g, up, ps, topH, xirrData, mcData, insPolicies] = await Promise.all([
          api.getFamilySummary().catch((err) => {
            console.error("Family summary error:", err);
            return null;
          }),
          api.getGoals().catch((err) => {
            console.error("Goals error:", err);
            return [];
          }),
          api.getUserProfile().catch((err) => {
            console.error("Profile error:", err);
            return null;
          }),
          api.getPortfolioSummary().catch((err) => {
            console.error("Portfolio summary (family) error:", err);
            return null;
          }),
          api.getFamilyTopHoldings(5).catch((err) => {
            console.error("Top holdings error:", err);
            return { holdings: [] };
          }),
          api.getXIRR().catch((err) => {
            console.error("Family XIRR error:", err);
            return {
              // XIRR could not be loaded: show "--", not 0%
              xirr: null,
              lifetime_xirr: null,
              mf_xirr: null,
              mf_lifetime_xirr: null,
              stock_xirr: null,
              stock_lifetime_xirr: null,
            };
          }),
          api.getMarketCapAllocation().catch((err) => {
            console.error("Market cap allocation (family) error:", err);
            return null;
          }),
          api.getInsurancePolicies().catch((err) => {
            console.error("Insurance policies (family) error:", err);
            return null;
          }),
        ]);

        if (famData) setFamilySummary(famData);
        if (mcData) setMarketCapData(mcData);
        if (insPolicies) setInsuranceData(insPolicies);
        setGoals(g || []);
        if (ps) {
          setSummary({
            ...ps,
            // null from /portfolio/xirr means "cannot be calculated" (shown as "--"); keep it.
            xirr: xirrData ? xirrData.xirr : ps.xirr,
            lifetime_xirr: xirrData ? xirrData.lifetime_xirr : ps.lifetime_xirr,
            mf_xirr: xirrData ? xirrData.mf_xirr : ps.mf_xirr,
            mf_lifetime_xirr: xirrData ? xirrData.mf_lifetime_xirr : ps.mf_lifetime_xirr,
            stock_xirr: xirrData ? xirrData.stock_xirr : ps.stock_xirr,
            stock_lifetime_xirr: xirrData ? xirrData.stock_lifetime_xirr : ps.stock_lifetime_xirr,
            // BUG-065: which asset classes the Portfolio XIRR covers (shown behind the info button)
            included_assets: xirrData?.included_assets ?? [],
            excluded_assets: xirrData?.excluded_assets ?? [],
            fixed_income_xirr: xirrData?.fixed_income_xirr ?? null,
            gold_xirr: xirrData?.gold_xirr ?? null,
            real_estate_xirr: xirrData?.real_estate_xirr ?? null,
            ulip_xirr: xirrData?.ulip_xirr ?? null,
            nps_xirr: xirrData?.nps_xirr ?? null,
            alt_xirr: xirrData?.alt_xirr ?? null,
          });
        }
        if (topH) setTopHoldings(topH.holdings || []);
        if (up) {
          setUserProfile(up);
          if (up.asset_preferences) {
            syncPreferencesFromBackend(up.asset_preferences, up.asset_preferences_by_profile);
          }
          analytics.identifyUser(up.email || up.id, up.email, {
            full_name: up.full_name,
            phone_number: up.phone_number,
            signup_source: up.signup_source,
          });
        }
      } else {
        // --- INDIVIDUAL PROFILE DASHBOARD LOAD ---
        // 1. Clear family-only state
        setFamilySummary(null);
        setTopHoldings([]);

        // 2. Fetch Fresh Data directly from API
        const [nw, ps, g, xirrData, ins, bm, up, mcData, insPolicies] = await Promise.all([
          api.getNetWorth().catch((err) => {
            console.error("Net worth error:", err);
            return {
              net_worth: 0,
              mutual_funds: 0,
              stocks: 0,
              fixed_income: 0,
              gold: 0,
              real_estate: 0,
            };
          }),
          api.getPortfolioSummary().catch((err) => {
            console.error("Portfolio summary error:", err);
            return {
              invested: 0,
              current: 0,
              profit: 0,
              return_pct: 0,
              day_change: 0,
              day_change_pct: 0,
            };
          }),
          api.getGoals().catch((err) => {
            console.error("Goals error:", err);
            return [];
          }),
          api.getXIRR().catch((err) => {
            console.error("XIRR error:", err);
            return {
              // XIRR could not be loaded: show "--", not 0%
              xirr: null,
              lifetime_xirr: null,
              mf_xirr: null,
              mf_lifetime_xirr: null,
              stock_xirr: null,
              stock_lifetime_xirr: null,
            };
          }),
          api.getInsights().catch((err) => {
            console.error("Insights error:", err);
            return [];
          }),
          api.getBenchmarkXirr().catch((err) => {
            console.error("Benchmark error:", err);
            return null;
          }),
          api.getUserProfile().catch((err) => {
            console.error("Profile error:", err);
            return null;
          }),
          api.getMarketCapAllocation().catch((err) => {
            console.error("Market cap allocation error:", err);
            return null;
          }),
          api.getInsurancePolicies(activeProfileId).catch((err) => {
            console.error("Insurance policies error:", err);
            return null;
          }),
        ]);

        setNetWorth(nw);
        if (mcData) setMarketCapData(mcData);
        if (insPolicies) setInsuranceData(insPolicies);
        setSummary({
          ...ps,
          // null means "cannot be calculated" and is shown as "--", not 0%
          xirr: xirrData?.xirr ?? null,
          lifetime_xirr: xirrData?.lifetime_xirr ?? null,
          mf_xirr: xirrData?.mf_xirr ?? null,
          mf_lifetime_xirr: xirrData?.mf_lifetime_xirr ?? null,
          stock_xirr: xirrData?.stock_xirr ?? null,
          stock_lifetime_xirr: xirrData?.stock_lifetime_xirr ?? null,
          included_assets: xirrData?.included_assets ?? [],
          excluded_assets: xirrData?.excluded_assets ?? [],
          fixed_income_xirr: xirrData?.fixed_income_xirr ?? null,
          gold_xirr: xirrData?.gold_xirr ?? null,
          real_estate_xirr: xirrData?.real_estate_xirr ?? null,
          ulip_xirr: xirrData?.ulip_xirr ?? null,
          nps_xirr: xirrData?.nps_xirr ?? null,
          alt_xirr: xirrData?.alt_xirr ?? null,
        });
        setGoals(g || []);
        setInsights(ins || []);
        setBenchmark(bm);
        if (up) {
          setUserProfile(up);
          if (up.asset_preferences) {
            syncPreferencesFromBackend(up.asset_preferences, up.asset_preferences_by_profile);
          }
          analytics.identifyUser(up.email || up.id, up.email, {
            full_name: up.full_name,
            phone_number: up.phone_number,
            signup_source: up.signup_source,
          });
        }
      }
    } catch (err: any) {
      console.error("Failed to load dashboard data:", err);
      setError(err?.message || "Failed to load dashboard data");
    } finally {
      setLoading(false);
      setIsBackgroundRefreshing(false);
    }
  };

  const handleRefreshNAVs = async () => {
    if (refreshing) return;

    try {
      setRefreshing(true);
      showToast("Updating portfolio values...", "loading");

      const isFamilyView = activeProfileId === "all";

      // 1. Capture current "last updated" time (to compare against)
      const currentTimestamp = isFamilyView
        ? familySummary?.last_updated
        : netWorth?.last_updated;

      const initialLastUpdated = currentTimestamp
        ? new Date(currentTimestamp).getTime()
        : 0;

      // 2. Trigger Background Task and clear client cache
      api.clearPortfolioCache();
      await api.refreshNAVs();

      // 3. Poll for completion. Each check waits for the previous one to
      // finish, then 2s. A setInterval here fired regardless, so on a slow
      // backend up to 15 checks piled up at once and added to the load.
      const POLL_DELAY_MS = 2000;
      const POLL_WINDOW_MS = 30000; // stop after ~30 seconds
      const pollStarted = Date.now();
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

      while (Date.now() - pollStarted < POLL_WINDOW_MS) {
        await wait(POLL_DELAY_MS);
        try {
          api.clearPortfolioCache();
          let newLastUpdated = 0;
          if (isFamilyView) {
            const latestFam = await api.getFamilySummary();
            newLastUpdated = latestFam?.last_updated
              ? new Date(latestFam.last_updated).getTime()
              : 0;
          } else {
            const latestNetWorth = await api.getNetWorth();
            newLastUpdated = latestNetWorth?.last_updated
              ? new Date(latestNetWorth.last_updated).getTime()
              : 0;
          }

          // If timestamp is NEWER than what we started with, it's done!
          if (newLastUpdated > initialLastUpdated) {
            await loadData(); // Reload full dashboard
            setRefreshing(false);
            showToast("Portfolio updated successfully", "success");
            return;
          }
        } catch (e) {
          console.error("Polling error", e);
        }
      }

      // Safety timeout: reload whatever is there and stop
      await loadData();
      setRefreshing(false);
    } catch (err: any) {
      console.error("Failed to refresh NAVs:", err);
      showToast("Failed to trigger update", "error");
      setRefreshing(false);
    }
  };

  const renderFamilyDashboard = () => {
    if (!familySummary) return null;

    const familyGoals = goals.filter((g) => g.goal_type === "FAMILY");
    const personalGoals = goals.filter((g) => g.goal_type === "PERSONAL");

    // Dynamic calculations based on enabled asset preferences
    const famAlloc = familySummary.allocation || {};
    const famInvAlloc = familySummary.invested_allocation || {};
    const famGainAlloc = familySummary.gain_allocation || {};

    let effectiveFamNetWorth = 0;
    let effectiveFamInvested = 0;
    if (assetPrefs.mutual_funds) {
      effectiveFamNetWorth += famAlloc.mutual_funds || 0;
      effectiveFamInvested += famInvAlloc.mutual_funds || 0;
    }
    if (assetPrefs.stocks) {
      effectiveFamNetWorth += famAlloc.stocks || 0;
      effectiveFamInvested += famInvAlloc.stocks || 0;
    }
    if (assetPrefs.fixed_income) {
      effectiveFamNetWorth += famAlloc.fixed_income || 0;
      effectiveFamInvested += famInvAlloc.fixed_income || 0;
    }
    if (assetPrefs.gold) {
      effectiveFamNetWorth += famAlloc.gold || 0;
      effectiveFamInvested += famInvAlloc.gold || 0;
    }
    if (assetPrefs.real_estate) {
      effectiveFamNetWorth += famAlloc.real_estate || 0;
      effectiveFamInvested += famInvAlloc.real_estate || 0;
    }
    if (assetPrefs.ulip) {
      effectiveFamNetWorth += famAlloc.ulip || 0;
      effectiveFamInvested += famInvAlloc.ulip || 0;
    }
    if (assetPrefs.nps) {
      effectiveFamNetWorth += famAlloc.nps || 0;
      effectiveFamInvested += famInvAlloc.nps || 0;
    }
    if (assetPrefs.alt) {
      effectiveFamNetWorth += famAlloc.alt || 0;
      effectiveFamInvested += famInvAlloc.alt || 0;
    }

    // Fallbacks if invested_allocation was not in cache or sum is 0 but portfolio total_invested exists
    if (effectiveFamInvested <= 0 && (familySummary.total_invested || 0) > 0) {
      effectiveFamInvested = familySummary.total_invested;
    }
    if (effectiveFamInvested <= 0 && Array.isArray(familySummary.profile_breakdown)) {
      const breakdownInvested = familySummary.profile_breakdown.reduce(
        (acc: number, p: any) => acc + (p.total_invested || 0),
        0
      );
      if (breakdownInvested > 0) effectiveFamInvested = breakdownInvested;
    }

    const effectiveFamGain = effectiveFamNetWorth - effectiveFamInvested;
    const effectiveFamReturnPct = effectiveFamInvested > 0 ? (effectiveFamGain / effectiveFamInvested) * 100 : 0;

    const familyAssetAllocationData = [
      assetPrefs.mutual_funds && {
        category: "Mutual Funds",
        value: famAlloc.mutual_funds || 0,
      },
      assetPrefs.stocks && {
        category: "Stocks",
        value: famAlloc.stocks || 0,
      },
      assetPrefs.fixed_income && {
        category: "Fixed Income",
        value: famAlloc.fixed_income || 0,
      },
      assetPrefs.gold && {
        category: "Gold",
        value: famAlloc.gold || 0,
      },
      assetPrefs.real_estate && {
        category: "Real Estate",
        value: famAlloc.real_estate || 0,
      },
      assetPrefs.ulip && (famAlloc.ulip || 0) > 0 && {
        category: "ULIPs",
        value: famAlloc.ulip || 0,
      },
      assetPrefs.nps && (famAlloc.nps || 0) > 0 && {
        category: "NPS",
        value: famAlloc.nps || 0,
      },
      assetPrefs.alt && (famAlloc.alt || 0) > 0 && {
        category: "PMS & AIF",
        value: famAlloc.alt || 0,
      },
    ]
      .filter((item): item is { category: string; value: number } => Boolean(item))
      .map((item) => ({
        ...item,
        percentage: effectiveFamNetWorth > 0
          ? Math.round((item.value / effectiveFamNetWorth) * 100)
          : 0,
      }));

    return (
      <div className="px-4 pt-8 pb-32 animate-fade-in space-y-6">
        {/* Family Dashboard Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-xs font-bold px-2 py-0.5 rounded-md uppercase tracking-wider bg-primary-500/10 text-primary-500 border border-primary-500/20">
                All Family Summary
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
              Family Portfolio Dashboard<span className="text-primary-600">.</span>
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
              Profiles Tracking: <strong className="text-neutral-800 dark:text-neutral-200">{familySummary.profiles_count}</strong>
            </span>
          </div>
        </div>

        {/* Aggregate Net Worth Card */}
        <NetWorthCard
          netWorth={effectiveFamNetWorth}
          liabilities={summary?.liabilities || 0}
          totalInvested={effectiveFamInvested}
          totalGain={effectiveFamGain}
          totalReturnPct={effectiveFamReturnPct}
          mfValue={familySummary.allocation?.mutual_funds || 0}
          mfInvested={famInvAlloc.mutual_funds || 0}
          mfProfit={famGainAlloc.mutual_funds ?? ((famAlloc.mutual_funds || 0) - (famInvAlloc.mutual_funds || 0))}
          mfReturnPct={(famInvAlloc.mutual_funds || 0) > 0 ? ((famGainAlloc.mutual_funds ?? ((famAlloc.mutual_funds || 0) - (famInvAlloc.mutual_funds || 0))) / famInvAlloc.mutual_funds) * 100 : 0}
          stockValue={familySummary.allocation?.stocks || 0}
          stockInvested={famInvAlloc.stocks || 0}
          stockProfit={famGainAlloc.stocks ?? ((famAlloc.stocks || 0) - (famInvAlloc.stocks || 0))}
          stockReturnPct={(famInvAlloc.stocks || 0) > 0 ? ((famGainAlloc.stocks ?? ((famAlloc.stocks || 0) - (famInvAlloc.stocks || 0))) / famInvAlloc.stocks) * 100 : 0}
          fixedIncomeValue={familySummary.allocation?.fixed_income || 0}
          fiInvested={famInvAlloc.fixed_income || 0}
          fiProfit={famGainAlloc.fixed_income ?? ((famAlloc.fixed_income || 0) - (famInvAlloc.fixed_income || 0))}
          fiReturnPct={(famInvAlloc.fixed_income || 0) > 0 ? ((famGainAlloc.fixed_income ?? ((famAlloc.fixed_income || 0) - (famInvAlloc.fixed_income || 0))) / famInvAlloc.fixed_income) * 100 : 0}
          goldValue={familySummary.allocation?.gold || 0}
          goldInvested={famInvAlloc.gold || 0}
          goldProfit={famGainAlloc.gold ?? ((famAlloc.gold || 0) - (famInvAlloc.gold || 0))}
          goldReturnPct={(famInvAlloc.gold || 0) > 0 ? ((famGainAlloc.gold ?? ((famAlloc.gold || 0) - (famInvAlloc.gold || 0))) / famInvAlloc.gold) * 100 : 0}
          realEstateValue={familySummary.allocation?.real_estate || 0}
          reInvested={famInvAlloc.real_estate || 0}
          reProfit={famGainAlloc.real_estate ?? ((famAlloc.real_estate || 0) - (famInvAlloc.real_estate || 0))}
          reReturnPct={(famInvAlloc.real_estate || 0) > 0 ? ((famGainAlloc.real_estate ?? ((famAlloc.real_estate || 0) - (famInvAlloc.real_estate || 0))) / famInvAlloc.real_estate) * 100 : 0}
          ulipValue={famAlloc.ulip || 0}
          npsValue={famAlloc.nps || 0}
          altValue={famAlloc.alt || 0}
          ulipProfit={famGainAlloc.ulip ?? 0}
          npsProfit={famGainAlloc.nps ?? 0}
          altProfit={famGainAlloc.alt ?? 0}
          ulipReturnPct={(famInvAlloc.ulip || 0) > 0 ? ((famGainAlloc.ulip ?? 0) / famInvAlloc.ulip) * 100 : 0}
          npsReturnPct={(famInvAlloc.nps || 0) > 0 ? ((famGainAlloc.nps ?? 0) / famInvAlloc.nps) * 100 : 0}
          altReturnPct={(famInvAlloc.alt || 0) > 0 ? ((famGainAlloc.alt ?? 0) / famInvAlloc.alt) * 100 : 0}
          showMF={assetPrefs.mutual_funds}
          showStock={assetPrefs.stocks}
          showFixedIncome={assetPrefs.fixed_income}
          showGold={assetPrefs.gold}
          showRealEstate={assetPrefs.real_estate}
          showUlip={assetPrefs.ulip}
          showNps={assetPrefs.nps}
          showAlt={assetPrefs.alt}
          onOpenCustomize={() => setShowCustomizeModal(true)}
          activeAssetsCount={countActiveAssets(assetPrefs).active}
          totalAssetsCount={countActiveAssets(assetPrefs).total}
          onRefresh={handleRefreshNAVs}
          isRefreshing={refreshing}
          dayChangePct={summary?.day_change_pct || 0}
          mfDayChange={summary?.mf_day_change}
          mfDayChangePct={summary?.mf_day_change_pct}
          stockDayChange={summary?.stock_day_change}
          stockDayChangePct={summary?.stock_day_change_pct}
          lastUpdated={familySummary?.last_updated || netWorth?.last_updated}
          xirr={summary?.xirr}
          lifetimeXirr={summary?.lifetime_xirr}
          xirrIncludedAssets={summary?.included_assets}
          xirrExcludedAssets={summary?.excluded_assets}
          fiXirr={summary?.fixed_income_xirr}
          goldXirr={summary?.gold_xirr}
          reXirr={summary?.real_estate_xirr}
          ulipXirr={summary?.ulip_xirr}
          npsXirr={summary?.nps_xirr}
          altXirr={summary?.alt_xirr}
          mfXirr={summary?.mf_xirr}
          mfLifetimeXirr={summary?.mf_lifetime_xirr}
          // Hide the stock XIRR when stocks is switched off, the same as the stock value (BUG-056).
          stockXirr={assetPrefs.stocks ? summary?.stock_xirr : undefined}
          stockLifetimeXirr={assetPrefs.stocks ? summary?.stock_lifetime_xirr : undefined}
          onAddMF={() => router.push("/holdings/mutual-funds")}
          onAddStock={() => router.push("/holdings/stocks")}
          onAddFD={() => router.push("/holdings/fixed-income")}
          onAddGold={() => router.push("/holdings/gold")}
          onAddRealEstate={() => router.push("/holdings/real-estate")}
        />

        {/* Family Protection & Insurance Cover Banner (if toggled on) */}
        {assetPrefs.show_insurance_cover && (
          <section className="animate-fade-in">
            <div className="glass-card rounded-2xl border border-indigo-200/60 dark:border-indigo-500/20 bg-linear-to-r from-indigo-50/70 via-purple-50/50 to-white/70 dark:from-indigo-950/30 dark:via-purple-950/20 dark:to-neutral-900/40 p-4 sm:p-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-neutral-900 dark:text-white">
                        Family Protection &amp; Insurance Cover
                      </h4>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                        {insuranceData?.summary?.active_policies_count || 0} Active Polic{insuranceData?.summary?.active_policies_count === 1 ? "y" : "ies"}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      Life protection cover &amp; health emergency corpus safeguarding your family
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 sm:self-center self-start">
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] text-neutral-400 uppercase font-semibold">Total Protection Cover</p>
                    <p className="text-base sm:text-lg font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                      ₹{(((insuranceData?.summary?.total_life_cover || 0) + (insuranceData?.summary?.total_health_cover || 0))).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <button
                    onClick={() => router.push("/insurance")}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-xs cursor-pointer select-none"
                  >
                    Policy Vault →
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Family Portfolio Summary — per-profile breakdown */}
        {(effectiveFamNetWorth > 0 || (summary && summary.invested > 0)) && (
          <section id="tour-portfolio-summary">
            <FamilyPortfolioSummary
              invested={effectiveFamInvested}
              current={effectiveFamNetWorth}
              profit={effectiveFamGain}
              returnPct={effectiveFamReturnPct}
              dayChange={summary?.day_change || familySummary?.day_change || 0}
              dayChangePct={summary?.day_change_pct || familySummary?.day_change_pct || 0}
              mfDayChange={summary?.mf_day_change}
              mfDayChangePct={summary?.mf_day_change_pct}
              stockDayChange={summary?.stock_day_change}
              stockDayChangePct={summary?.stock_day_change_pct}
              mfProfit={summary?.mf_profit ?? (familySummary?.gain_allocation?.mutual_funds || 0)}
              stockProfit={summary?.stock_profit ?? (familySummary?.gain_allocation?.stocks || 0)}
              fiProfit={summary?.fi_profit ?? (familySummary?.gain_allocation?.fixed_income || 0)}
              goldProfit={summary?.gold_profit ?? (familySummary?.gain_allocation?.gold || 0)}
              reProfit={summary?.re_profit ?? (familySummary?.gain_allocation?.real_estate || 0)}
              mfInvested={familySummary?.invested_allocation?.mutual_funds ?? (summary?.mf_invested || 0)}
              stockInvested={familySummary?.invested_allocation?.stocks ?? (summary?.stock_invested || 0)}
              fiInvested={familySummary?.invested_allocation?.fixed_income ?? (summary?.fi_invested || 0)}
              goldInvested={familySummary?.invested_allocation?.gold ?? (summary?.gold_invested || 0)}
              reInvested={familySummary?.invested_allocation?.real_estate ?? (summary?.re_invested || 0)}
              mfCurrent={familySummary?.allocation?.mutual_funds ?? (summary?.mf_current || 0)}
              stockCurrent={familySummary?.allocation?.stocks ?? (summary?.stock_current || 0)}
              fiCurrent={familySummary?.allocation?.fixed_income ?? (summary?.fi_current || 0)}
              goldCurrent={familySummary?.allocation?.gold ?? (summary?.gold_current || 0)}
              reCurrent={familySummary?.allocation?.real_estate ?? (summary?.re_current || 0)}
              ulipProfit={familySummary?.gain_allocation?.ulip ?? (summary?.ulip_profit || 0)}
              npsProfit={familySummary?.gain_allocation?.nps ?? (summary?.nps_profit || 0)}
              altProfit={familySummary?.gain_allocation?.alt ?? (summary?.alt_profit || 0)}
              ulipInvested={familySummary?.invested_allocation?.ulip ?? (summary?.ulip_invested || 0)}
              npsInvested={familySummary?.invested_allocation?.nps ?? (summary?.nps_invested || 0)}
              altInvested={familySummary?.invested_allocation?.alt ?? (summary?.alt_invested || 0)}
              ulipCurrent={familySummary?.allocation?.ulip ?? (summary?.ulip_current || 0)}
              npsCurrent={familySummary?.allocation?.nps ?? (summary?.nps_current || 0)}
              altCurrent={familySummary?.allocation?.alt ?? (summary?.alt_current || 0)}
              profileBreakdown={familySummary?.profile_breakdown || []}
              assetPrefs={assetPrefs}
            />
          </section>
        )}

        {/* Market Cap Allocation Card */}
        {marketCapData && marketCapData.total_equity_value > 0 && (
          <section>
            <MarketCapAllocationCard data={marketCapData} isLoading={loading} />
          </section>
        )}

        {/* Top Holdings across profiles */}
        {topHoldings && topHoldings.length > 0 && (
          <section>
            <TopHoldingsCard holdings={topHoldings} />
          </section>
        )}

        {/* Benchmark Growth vs Market Indices */}
        {familySummary && familySummary.net_worth > 0 && (
          <section className="animate-fade-in">
            <BenchmarkGrowthCard />
          </section>
        )}

        {/* Global Asset Allocation */}
        <section className="grid gap-6 md:grid-cols-2">
          {effectiveFamNetWorth > 0 && familyAssetAllocationData.length > 0 && (
            <AssetAllocationCard
              data={familyAssetAllocationData}
            />
          )}

          {/* Goal Progress Summary */}
          <section className="glass-card rounded-2xl border border-neutral-200 dark:border-white/5 bg-white/70 dark:bg-[#151A23]/70 backdrop-blur-xl p-6 flex flex-col justify-between shadow-sm">
            <div>
              <h3 className="text-lg font-bold text-neutral-900 dark:text-white mb-4">
                Family Goal Progress
              </h3>
              <div className="flex items-end justify-between mb-2">
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Accumulated Corpus</p>
                  <p className="text-2xl font-black text-neutral-900 dark:text-white">
                    ₹{familySummary.goal_progress.total_current.toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Combined Target</p>
                  <p className="text-lg font-bold text-neutral-700 dark:text-neutral-300">
                    ₹{familySummary.goal_progress.total_target.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>

              {/* Combined Progress Bar */}
              {familySummary.goal_progress.total_target > 0 && (
                <div className="w-full bg-neutral-200 dark:bg-white/5 h-2 rounded-full mb-4 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-linear-to-r from-primary-500 to-indigo-600 transition-all duration-500"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (familySummary.goal_progress.total_current /
                            familySummary.goal_progress.total_target) *
                          100
                        )
                      )}%`,
                    }}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-neutral-200/50 dark:border-white/5">
              <span className="text-xs text-neutral-400 dark:text-neutral-500 font-semibold">
                Tracking {familySummary.goal_progress.total_goals_count} family goals
              </span>
              <button
                onClick={() => router.push("/goals")}
                className="text-xs text-primary-600 dark:text-primary-400 font-bold hover:underline"
              >
                Configure Goals →
              </button>
            </div>
          </section>
        </section>

        {/* Family Goals list preview */}
        <section className="space-y-8">
          {/* Shared Family Goals */}
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Family Shared Goals
              </h3>
              {familyGoals.length > 0 && (
                <button
                  onClick={() => router.push("/goals")}
                  className="text-sm text-primary-600 dark:text-primary-400 font-semibold hover:underline flex items-center gap-1"
                >
                  View All <ArrowRight size={16} />
                </button>
              )}
            </div>

            {familyGoals.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {familyGoals.slice(0, 2).map((goal) => (
                  <div
                    key={goal.id}
                    className="cursor-pointer"
                    onClick={() => router.push("/goals")}
                  >
                    <GoalCard
                      goal={goal}
                      onEdit={() => router.push("/goals")}
                      onDelete={() => router.push("/goals")}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <button
                onClick={() => router.push("/goals")}
                className="w-full flex flex-col items-center justify-center p-8 border border-dashed border-neutral-200 dark:border-white/10 rounded-2xl hover:border-primary-500 dark:hover:border-primary-400/50 hover:bg-neutral-50 dark:hover:bg-white/5 transition-all group gap-3"
              >
                <div className="p-3 bg-neutral-100 dark:bg-white/5 rounded-full group-hover:bg-primary-500/10 transition-colors">
                  <Users className="text-neutral-400 dark:text-neutral-500 group-hover:text-primary-500 h-6 w-6" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-neutral-900 dark:text-white">
                    No Joint Goals Defined
                  </p>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    Link investments from multiple family members into a joint goal
                  </p>
                </div>
              </button>
            )}
          </div>

          {/* Family Members' Personal Goals */}
          {personalGoals.length > 0 && (
            <div className="space-y-4 pt-6 border-t border-dashed border-neutral-200 dark:border-white/10">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
                  Personal Goals
                </h3>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {personalGoals.slice(0, 2).map((goal) => (
                  <div
                    key={goal.id}
                    className="cursor-pointer"
                    onClick={() => router.push("/goals")}
                  >
                    <GoalCard
                      goal={goal}
                      onEdit={() => router.push("/goals")}
                      onDelete={() => router.push("/goals")}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    );
  };

  if (loading || profileLoading) {
    return <AppSkeleton />;
  }

  // ✅ UX: Onboarding / Empty State
  // If an individual profile genuinely has 0 assets across all asset classes, show OnboardingWizard
  const hasAnyActualAsset =
    (netWorth?.mutual_funds || 0) > 0 ||
    (netWorth?.stocks || 0) > 0 ||
    (netWorth?.fixed_income || 0) > 0 ||
    (netWorth?.gold || 0) > 0 ||
    (netWorth?.real_estate || 0) > 0 ||
    (netWorth?.net_worth || 0) > 0;

  const isProfileEmpty =
    activeProfileId !== "all" &&
    netWorth !== null &&
    !hasAnyActualAsset &&
    (summary?.invested || 0) === 0 &&
    (summary?.current || 0) === 0;

  // If Family view has 0 assets overall across all profiles
  const hasAnyFamilyAsset =
    (familySummary?.net_worth || 0) > 0 ||
    (familySummary?.allocation?.mutual_funds || 0) > 0 ||
    (familySummary?.allocation?.stocks || 0) > 0 ||
    (familySummary?.allocation?.fixed_income || 0) > 0 ||
    (familySummary?.allocation?.gold || 0) > 0 ||
    (familySummary?.allocation?.real_estate || 0) > 0;

  const isFamilyEmpty =
    activeProfileId === "all" &&
    familySummary !== null &&
    !hasAnyFamilyAsset;

  // The view above can be ₹0 for a user who is not new: holdings on another family profile,
  // or asset classes switched off in Customize. Welcome is only for an account with nothing in it.
  const otherProfileHasHoldings = profiles.some(
    (p) => (p.portfolio_count || 0) > 0 || (p.holding_count || 0) > 0,
  );
  const prefSets: (Record<string, boolean> | undefined)[] = [
    userProfile?.asset_preferences,
    ...Object.values(userProfile?.asset_preferences_by_profile || {}),
  ] as (Record<string, boolean> | undefined)[];
  const assetClassSwitchedOff = prefSets.some(
    (prefs) =>
      prefs && Object.entries(prefs).some(([k, v]) => k !== "show_insurance_cover" && v === false),
  );

  const isViewEmpty = isProfileEmpty || isFamilyEmpty;

  if (isViewEmpty && !otherProfileHasHoldings && !assetClassSwitchedOff) {
    return (
      <OnboardingWizard
        userProfile={userProfile}
        onSuccess={async () => {
          api.clearPortfolioCache();
          if (refreshProfiles) {
            try {
              await refreshProfiles();
            } catch (e) {
              console.error("Failed to refresh profiles:", e);
            }
          }
          await loadData();
          router.replace("/holdings/mutual-funds");
        }}
      />
    );
  }

  // Not a new account but this view adds up to ₹0: say why instead of showing a bare zero.
  const ASSET_LABELS: Record<string, string> = {
    mutual_funds: "Mutual Funds",
    stocks: "Stocks",
    fixed_income: "Fixed Income",
    gold: "Gold",
    real_estate: "Real Estate",
    ulip: "ULIPs",
    nps: "NPS",
    alt: "PMS & AIF",
  };
  const assetKeys = Object.keys(ASSET_LABELS);
  const prefsMap = assetPrefs as unknown as Record<string, boolean>;
  const offKeys = assetKeys.filter((k) => prefsMap[k] === false);
  const onLabels = assetKeys.filter((k) => prefsMap[k] !== false).map((k) => ASSET_LABELS[k]);
  // The server zeroes switched-off classes, so only the profile counts tell us they hold something.
  const viewProfiles = activeProfileId === "all" ? profiles : profiles.filter((p) => String(p.id) === activeProfileId);
  const offWithData = offKeys.filter((k) =>
    k === "stocks"
      ? viewProfiles.some((p) => (p.holding_count || 0) > 0)
      : k === "mutual_funds" && viewProfiles.some((p) => (p.portfolio_count || 0) > 0),
  );
  const joinLabels = (keys: string[]) => keys.map((k) => ASSET_LABELS[k]).join(" and ");
  const countedText = onLabels.length
    ? `Only ${onLabels.join(", ")} ${onLabels.length === 1 ? "is" : "are"} counted right now.`
    : "No asset class is counted right now.";
  const activeProfileName = profiles.find((p) => String(p.id) === activeProfileId)?.name;
  const openCustomize = () => setShowCustomizeModal(true);

  const zeroHelp = offWithData.length
    ? {
        icon: AlertTriangle,
        title: `Your total leaves out ${joinLabels(offWithData)}`,
        body: `You hold ${joinLabels(offWithData)}, but ${offWithData.length === 1 ? "this asset class is" : "these asset classes are"} switched off in Customize. ${countedText}`,
        action: "Turn on in Customize",
        onClick: openCustomize,
      }
    : offKeys.length
      ? {
          icon: AlertTriangle,
          title: "Your total is ₹0. Some asset classes are switched off",
          body: `${countedText} If you hold any of the ones below, turn them on to include them.`,
          action: "Open Customize",
          onClick: openCustomize,
        }
      : otherProfileHasHoldings && activeProfileId !== "all"
        ? {
            icon: Users,
            title: `Nothing on ${activeProfileName || "this profile"} yet`,
            body: "Your holdings are on another family member. Switch to All Family to see everything together.",
            action: "Show All Family",
            onClick: () => changeActiveProfile("all"),
          }
        : {
            icon: Plus,
            title: "Nothing added here yet",
            body: "Add a fund, stock, deposit, gold or property to see your net worth.",
            action: "Add a holding",
            onClick: () => router.push("/holdings/mutual-funds"),
          };
  const ZeroIcon = zeroHelp.icon;
  const zeroValueBanner = isViewEmpty ? (
    <div
      role="status"
      className="mx-3 mt-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-4 shadow-sm dark:border-amber-500/20 dark:from-amber-500/10 dark:to-transparent sm:mx-4 sm:p-5 lg:mx-8"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-1 gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
            <ZeroIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-neutral-900 dark:text-white">{zeroHelp.title}</p>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">{zeroHelp.body}</p>
            {offKeys.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Switched off:</span>
                {offKeys.map((k) => (
                  <span
                    key={k}
                    className={
                      offWithData.includes(k)
                        ? "rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-semibold text-white"
                        : "rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-xs text-neutral-600 dark:border-white/10 dark:bg-white/5 dark:text-neutral-300"
                    }
                  >
                    {ASSET_LABELS[k]}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        <Button variant="primary" className="w-full shrink-0 sm:w-auto" onClick={zeroHelp.onClick}>
          {zeroHelp.action}
        </Button>
      </div>
    </div>
  ) : null;

  if (activeProfileId === "all") {
    return (
      <>
        {zeroValueBanner}
        <Toast
          isVisible={toast.show}
          message={toast.message}
          type={toast.type}
          onClose={() => setToast((prev) => ({ ...prev, show: false }))}
        />
        <CustomizeAssetsModal
          isOpen={showCustomizeModal}
          onClose={() => setShowCustomizeModal(false)}
          preferences={assetPrefs}
          scopeLabel="All Family"
          scopeHint="Each family member has their own choice. To change one person, pick them at the top right and open Customize."
          onSave={(newPrefs) => {
            // BUG-061: the server leaves switched-off assets out of net worth, so the numbers on
            // screen were calculated with the old choice. Reload once the server has the new one.
            void setAssetPrefs(newPrefs).then((saved) => {
              if (saved) {
                void loadData();
                showToast("Preferences saved", "success");
              } else {
                showToast("Could not save preferences. Please try again.", "error");
              }
            });
          }}
          values={{
            mutual_funds: familySummary?.allocation?.mutual_funds || 0,
            stocks: familySummary?.allocation?.stocks || 0,
            fixed_income: familySummary?.allocation?.fixed_income || 0,
            gold: familySummary?.allocation?.gold || 0,
            real_estate: familySummary?.allocation?.real_estate || 0,
            ulip: familySummary?.allocation?.ulip || 0,
            nps: familySummary?.allocation?.nps || 0,
            alt: familySummary?.allocation?.alt || 0,
            insurance_cover:
              (insuranceData?.summary?.total_life_cover || 0) +
              (insuranceData?.summary?.total_health_cover || 0),
          }}
        />
        {renderFamilyDashboard()}
      </>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] px-4">
        <div className="glass-card rounded-2xl p-8 text-center max-w-md w-full border border-neutral-200 dark:border-white/5 bg-white/80 dark:bg-[#151A23]/80">
          <div className="flex justify-center mb-4">
            <AlertTriangle className="h-16 w-16 text-red-500" />
          </div>
          <h2 className="text-xl font-bold mb-2 text-neutral-900 dark:text-white">
            Connection Error
          </h2>
          <p className="text-neutral-400 mb-6">{error}</p>
          <Button onClick={loadData} variant="primary" className="w-full">
            Retry Connection
          </Button>
        </div>
      </div>
    );
  }

  // Dynamic calculations for individual view based on active asset preferences
  let effectiveIndNetWorth = 0;
  if (assetPrefs.mutual_funds) effectiveIndNetWorth += netWorth?.mutual_funds || 0;
  if (assetPrefs.stocks) effectiveIndNetWorth += netWorth?.stocks || 0;
  if (assetPrefs.fixed_income) effectiveIndNetWorth += netWorth?.fixed_income || 0;
  if (assetPrefs.gold) effectiveIndNetWorth += netWorth?.gold || 0;
  if (assetPrefs.real_estate) effectiveIndNetWorth += netWorth?.real_estate || 0;
  if (assetPrefs.ulip) effectiveIndNetWorth += netWorth?.ulip || 0;
  if (assetPrefs.nps) effectiveIndNetWorth += netWorth?.nps || 0;
  if (assetPrefs.alt) effectiveIndNetWorth += netWorth?.alt || 0;

  let effectiveIndInvested = 0;
  if (assetPrefs.mutual_funds) effectiveIndInvested += summary?.mf_invested || 0;
  if (assetPrefs.stocks) effectiveIndInvested += summary?.stock_invested || 0;
  if (assetPrefs.fixed_income) effectiveIndInvested += summary?.fi_invested || 0;
  if (assetPrefs.gold) effectiveIndInvested += summary?.gold_invested || 0;
  if (assetPrefs.real_estate) effectiveIndInvested += summary?.re_invested || 0;
  if (assetPrefs.ulip) effectiveIndInvested += summary?.ulip_invested || 0;
  if (assetPrefs.nps) effectiveIndInvested += summary?.nps_invested || 0;
  if (assetPrefs.alt) effectiveIndInvested += summary?.alt_invested || 0;

  const effectiveIndProfit = effectiveIndNetWorth - effectiveIndInvested;
  const effectiveIndReturnPct = effectiveIndInvested > 0 ? (effectiveIndProfit / effectiveIndInvested) * 100 : 0;

  const individualAssetAllocationData = [
    assetPrefs.mutual_funds && { category: "Mutual Funds", value: netWorth?.mutual_funds || 0 },
    assetPrefs.stocks && { category: "Stocks", value: netWorth?.stocks || 0 },
    assetPrefs.fixed_income && { category: "Fixed Income", value: netWorth?.fixed_income || 0 },
    assetPrefs.gold && { category: "Gold", value: netWorth?.gold || 0 },
    assetPrefs.real_estate && { category: "Real Estate", value: netWorth?.real_estate || 0 },
    assetPrefs.ulip && (netWorth?.ulip || 0) > 0 && { category: "ULIPs", value: netWorth?.ulip || 0 },
    assetPrefs.nps && (netWorth?.nps || 0) > 0 && { category: "NPS", value: netWorth?.nps || 0 },
    assetPrefs.alt && (netWorth?.alt || 0) > 0 && { category: "PMS & AIF", value: netWorth?.alt || 0 },
  ]
    .filter((item): item is { category: string; value: number } => Boolean(item))
    .map((item) => ({
      ...item,
      percentage: effectiveIndNetWorth > 0 ? Math.round((item.value / effectiveIndNetWorth) * 100) : 0,
    }));

  return (
    <>
      {zeroValueBanner}
      {/* Toast Notification - Moved outside to escape 'transform' context */}
      <Toast
        isVisible={toast.show}
        message={toast.message}
        type={toast.type}
        onClose={() => setToast((prev) => ({ ...prev, show: false }))}
      />

      <CustomizeAssetsModal
        isOpen={showCustomizeModal}
        onClose={() => setShowCustomizeModal(false)}
        preferences={assetPrefs}
        scopeLabel={activeProfileName || "This profile"}
        scopeHint={
          profiles.length > 1
            ? "Other family members and All Family keep their own choices."
            : undefined
        }
        onSave={(newPrefs) => {
          // BUG-061: the server leaves switched-off assets out of net worth, so the numbers on
          // screen were calculated with the old choice. Reload once the server has the new one.
          void setAssetPrefs(newPrefs).then((saved) => {
            if (saved) {
              void loadData();
              showToast("Preferences saved", "success");
            } else {
              showToast("Could not save preferences. Please try again.", "error");
            }
          });
        }}
        values={{
          mutual_funds: netWorth?.mutual_funds || 0,
          stocks: netWorth?.stocks || 0,
          fixed_income: netWorth?.fixed_income || 0,
          gold: netWorth?.gold || 0,
          real_estate: netWorth?.real_estate || 0,
          ulip: netWorth?.ulip || 0,
          nps: netWorth?.nps || 0,
          alt: netWorth?.alt || 0,
          insurance_cover:
            (insuranceData?.summary?.total_life_cover || 0) +
            (insuranceData?.summary?.total_health_cover || 0),
        }}
      />

      {/* Background Refreshing Snackbar */}
      {isBackgroundRefreshing && (
        <div className="fixed top-20 sm:top-8 left-1/2 -translate-x-1/2 z-[99] animate-in slide-in-from-top-5 fade-in duration-300">
          <div className="bg-neutral-900/95 dark:bg-neutral-800/95 backdrop-blur-xl text-white px-5 py-2.5 rounded-full shadow-2xl flex items-center gap-3 border border-white/10 text-sm font-medium whitespace-nowrap">
            <Loader2 className="w-4 h-4 animate-spin text-primary-400" />
            Syncing fresh data...
          </div>
        </div>
      )}

      <div className="px-4 pt-8 pb-32 animate-fade-in relative">
            {/* Header */}
            <div className="mb-8">
              <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white mb-2">
                Welcome back, {userProfile?.full_name ? userProfile.full_name.split(' ')[0] : 'Investor'}
                <span className="text-primary-600 dark:text-primary-500">.</span>
              </h1>
              <p className="text-neutral-500 dark:text-neutral-400">
                {new Date().toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            </div>

            <div className="space-y-6">
              {/* Net Worth Card */}
              <section>
                <NetWorthCard
                  netWorth={effectiveIndNetWorth}
                  liabilities={summary?.liabilities || 0}
                  totalInvested={effectiveIndInvested}
                  totalGain={effectiveIndProfit}
                  totalReturnPct={effectiveIndReturnPct}
                  mfValue={netWorth?.mutual_funds || 0}
                  mfInvested={summary?.mf_invested || 0}
                  mfProfit={summary?.mf_profit || 0}
                  mfReturnPct={(summary?.mf_invested || 0) > 0 ? ((summary?.mf_profit || 0) / summary.mf_invested) * 100 : 0}
                  stockValue={netWorth?.stocks || 0}
                  stockInvested={summary?.stock_invested || 0}
                  stockProfit={summary?.stock_profit || 0}
                  stockReturnPct={(summary?.stock_invested || 0) > 0 ? ((summary?.stock_profit || 0) / summary.stock_invested) * 100 : 0}
                  fixedIncomeValue={netWorth?.fixed_income || 0}
                  fiInvested={summary?.fi_invested || 0}
                  fiProfit={summary?.fi_profit || 0}
                  fiReturnPct={(summary?.fi_invested || 0) > 0 ? ((summary?.fi_profit || 0) / summary.fi_invested) * 100 : 0}
                  goldValue={netWorth?.gold || 0}
                  goldInvested={summary?.gold_invested || 0}
                  goldProfit={summary?.gold_profit || 0}
                  goldReturnPct={(summary?.gold_invested || 0) > 0 ? ((summary?.gold_profit || 0) / summary.gold_invested) * 100 : 0}
                  realEstateValue={netWorth?.real_estate || 0}
                  reInvested={summary?.re_invested || 0}
                  reProfit={summary?.re_profit || 0}
                  reReturnPct={(summary?.re_invested || 0) > 0 ? ((summary?.re_profit || 0) / summary.re_invested) * 100 : 0}
                  ulipValue={netWorth?.ulip || 0}
                  npsValue={netWorth?.nps || 0}
                  altValue={netWorth?.alt || 0}
                  ulipProfit={summary?.ulip_profit || 0}
                  npsProfit={summary?.nps_profit || 0}
                  altProfit={summary?.alt_profit || 0}
                  ulipReturnPct={(summary?.ulip_invested || 0) > 0 ? ((summary?.ulip_profit || 0) / summary.ulip_invested) * 100 : 0}
                  npsReturnPct={(summary?.nps_invested || 0) > 0 ? ((summary?.nps_profit || 0) / summary.nps_invested) * 100 : 0}
                  altReturnPct={(summary?.alt_invested || 0) > 0 ? ((summary?.alt_profit || 0) / summary.alt_invested) * 100 : 0}
                  showMF={assetPrefs.mutual_funds}
                  showStock={assetPrefs.stocks}
                  showFixedIncome={assetPrefs.fixed_income}
                  showGold={assetPrefs.gold}
                  showRealEstate={assetPrefs.real_estate}
                  showUlip={assetPrefs.ulip}
                  showNps={assetPrefs.nps}
                  showAlt={assetPrefs.alt}
                  onOpenCustomize={() => setShowCustomizeModal(true)}
                  activeAssetsCount={countActiveAssets(assetPrefs).active}
                  totalAssetsCount={countActiveAssets(assetPrefs).total}
                  onRefresh={handleRefreshNAVs}
                  isRefreshing={refreshing}
                  dayChangePct={summary?.day_change_pct || 0}
                  mfDayChange={summary?.mf_day_change}
                  mfDayChangePct={summary?.mf_day_change_pct}
                  stockDayChange={summary?.stock_day_change}
                  stockDayChangePct={summary?.stock_day_change_pct}
                  lastUpdated={netWorth?.last_updated}
                  xirr={summary?.xirr}
                  lifetimeXirr={summary?.lifetime_xirr}
                  xirrIncludedAssets={summary?.included_assets}
                  xirrExcludedAssets={summary?.excluded_assets}
                  fiXirr={summary?.fixed_income_xirr}
                  goldXirr={summary?.gold_xirr}
                  reXirr={summary?.real_estate_xirr}
                  ulipXirr={summary?.ulip_xirr}
                  npsXirr={summary?.nps_xirr}
                  altXirr={summary?.alt_xirr}
                  mfXirr={summary?.mf_xirr}
                  mfLifetimeXirr={summary?.mf_lifetime_xirr}
                  stockXirr={summary?.stock_xirr}
                  stockLifetimeXirr={summary?.stock_lifetime_xirr}
                  onAddMF={() => router.push("/holdings/mutual-funds")}
                  onAddStock={() => router.push("/holdings/stocks")}
                  onAddFD={() => router.push("/holdings/fixed-income")}
                  onAddGold={() => router.push("/holdings/gold")}
                  onAddRealEstate={() => router.push("/holdings/real-estate")}
                />
              </section>

              {/* Family Protection & Insurance Cover Banner (if toggled on) */}
              {assetPrefs.show_insurance_cover && (
                <section className="animate-fade-in">
                  <div className="glass-card rounded-2xl border border-indigo-200/60 dark:border-indigo-500/20 bg-linear-to-r from-indigo-50/70 via-purple-50/50 to-white/70 dark:from-indigo-950/30 dark:via-purple-950/20 dark:to-neutral-900/40 p-4 sm:p-5 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                          <ShieldCheck size={22} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-neutral-900 dark:text-white">
                              Family Protection &amp; Insurance Cover
                            </h4>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                              {insuranceData?.summary?.active_policies_count || 0} Active Polic{insuranceData?.summary?.active_policies_count === 1 ? "y" : "ies"}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                            Life protection cover &amp; health emergency corpus safeguarding your family
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 sm:self-center self-start">
                        <div className="text-left sm:text-right">
                          <p className="text-[10px] text-neutral-400 uppercase font-semibold">Total Protection Cover</p>
                          <p className="text-base sm:text-lg font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                            ₹{(((insuranceData?.summary?.total_life_cover || 0) + (insuranceData?.summary?.total_health_cover || 0))).toLocaleString("en-IN")}
                          </p>
                        </div>
                        <button
                          onClick={() => router.push("/insurance")}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-xs cursor-pointer select-none"
                        >
                          Policy Vault →
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Portfolio Summary */}
              {summary && (
                <section id="tour-portfolio-summary">
                  <PortfolioSummary
                    invested={effectiveIndInvested}
                    current={effectiveIndNetWorth}
                    profit={effectiveIndProfit}
                    returnPct={effectiveIndReturnPct}
                    dayChange={summary.day_change || 0}
                    dayChangePct={summary.day_change_pct || 0}
                    mfDayChange={summary.mf_day_change}
                    mfDayChangePct={summary.mf_day_change_pct}
                    stockDayChange={summary.stock_day_change}
                    stockDayChangePct={summary.stock_day_change_pct}
                    xirr={summary.xirr}
                    mfXirr={summary.mf_xirr ?? null}
                    stockXirr={summary.stock_xirr ?? null}
                    mfProfit={summary.mf_profit || 0}
                    stockProfit={summary.stock_profit || 0}
                    fiProfit={summary.fi_profit || 0}
                    goldProfit={summary.gold_profit || 0}
                    reProfit={summary.re_profit || 0}
                    mfInvested={summary.mf_invested || 0}
                    stockInvested={summary.stock_invested || 0}
                    fiInvested={summary.fi_invested || 0}
                    goldInvested={summary.gold_invested || 0}
                    reInvested={summary.re_invested || 0}
                    mfCurrent={netWorth?.mutual_funds || 0}
                    stockCurrent={netWorth?.stocks || 0}
                    fiCurrent={netWorth?.fixed_income || 0}
                    goldCurrent={netWorth?.gold || 0}
                    reCurrent={netWorth?.real_estate || 0}
                    ulipProfit={summary.ulip_profit || 0}
                    npsProfit={summary.nps_profit || 0}
                    altProfit={summary.alt_profit || 0}
                    ulipInvested={summary.ulip_invested || 0}
                    npsInvested={summary.nps_invested || 0}
                    altInvested={summary.alt_invested || 0}
                    ulipCurrent={netWorth?.ulip || 0}
                    npsCurrent={netWorth?.nps || 0}
                    altCurrent={netWorth?.alt || 0}
                    assetPrefs={assetPrefs}
                  />
                </section>
              )}
              {/* What needs attention first, then goals, then the detail charts (5-second read). */}
          {/* Smart Insights (Nudges) */}
          <InsightsCard insights={insights} />
          {/* Goals Preview */}
          {/* Benchmark Comparison */}
          {benchmark && (
            <section className="animate-fade-in">
              <BenchmarkCard
                portfolioXirr={benchmark?.portfolio_xirr ?? summary?.xirr ?? null}
                benchmarkXirr={benchmark?.benchmark_xirr ?? null}
                benchmarkName={benchmark?.name ?? "Nifty 50"}
              />
            </section>
          )}
          {/* Goals Preview */}
          <section className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold text-neutral-900 dark:text-white">
                Your Goals
              </h3>
              {goals.length > 0 && (
                <button
                  onClick={() => router.push("/goals")}
                  className="text-sm text-primary-600 dark:text-primary-400 font-medium hover:text-primary-500 dark:hover:text-primary-300 transition-colors flex items-center gap-1">
                  View All <ArrowRight size={16} />
                </button>
              )}
            </div>

            {goals.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {goals.map((goal) => (
                  <div
                    key={goal.id}
                    className="cursor-pointer"
                    onClick={() => router.push("/goals")}>
                    <GoalCard
                      goal={goal}
                      onEdit={() => router.push("/goals")}
                      onDelete={() => router.push("/goals")}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <button
                onClick={() => router.push("/goals")}
                className="w-full flex flex-col items-center justify-center p-8 border-2 border-dashed border-neutral-200 dark:border-white/10 rounded-2xl hover:border-primary-500 dark:hover:border-primary-400 hover:bg-neutral-50 dark:hover:bg-white/5 transition-all group gap-3">
                <div className="p-3 bg-neutral-100 dark:bg-white/5 rounded-full group-hover:bg-primary-50 dark:group-hover:bg-primary-500/10 transition-colors">
                  <AlertTriangle className="text-neutral-400 dark:text-neutral-500 group-hover:text-primary-600 dark:group-hover:text-primary-400 h-6 w-6" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-neutral-900 dark:text-white">
                    No Goals Set
                  </p>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    Create your first financial goal to track progress
                  </p>
                </div>
              </button>
            )}
          </section>

              {/* Market Cap Allocation Card */}
              {marketCapData && marketCapData.total_equity_value > 0 && (
                <section className="animate-fade-in">
                  <MarketCapAllocationCard data={marketCapData} isLoading={loading} />
                </section>
              )}
              {/* Benchmark Growth vs Market Indices */}
              {netWorth && (netWorth.mutual_funds > 0 || netWorth.stocks > 0) && (
                <section className="animate-fade-in">
                  <BenchmarkGrowthCard />
                </section>
              )}

              {/* Asset Allocation Chart */}
              {effectiveIndNetWorth > 0 && individualAssetAllocationData.length > 0 && (
                <section className="animate-fade-in">
                  <AssetAllocationCard
                    data={individualAssetAllocationData}
                  />
                </section>
              )}

          {/* Portfolio Health Score */}
          {/* BUG-043: the health score follows the Home tab's asset-class choices. A class switched off counts as zero. */}
          {((assetPrefs.mutual_funds && netWorth?.mutual_funds > 0) || (assetPrefs.stocks && netWorth?.stocks > 0)) && (
            <section className="animate-fade-in">
              <PortfolioHealthCard
                mfValue={assetPrefs.mutual_funds ? netWorth?.mutual_funds || 0 : 0}
                stockValue={assetPrefs.stocks ? netWorth?.stocks || 0 : 0}
                returnPct={summary?.return_pct || 0}
                dayChangePct={summary?.day_change_pct || 0}
              />
            </section>
          )}

          {/* Growth Banner: Refer & Earn */}
          {userProfile && (
            <div
              className="mb-8 bg-linear-to-r from-indigo-600 to-purple-600 rounded-xl p-4 text-white flex items-center justify-between shadow-lg shadow-indigo-500/20 animate-fade-in relative overflow-hidden group cursor-pointer"
              onClick={() => router.push("/profile")}>
              <div className="flex items-center gap-3 relative z-10">
                <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                  <Gift className="text-yellow-300 animate-bounce" size={24} />
                </div>
                <div>
                  <p className="font-bold text-sm sm:text-base">
                    Invite Friends to Arthavi
                  </p>
                  <p className="text-xs sm:text-sm text-indigo-100">
                    Share your referral code &amp; help friends track their wealth.
                  </p>
                </div>
              </div>
              <div className="bg-white/20 p-2 rounded-full group-hover:bg-white/30 transition-colors">
                <ArrowRight className="text-white" size={20} />
              </div>
              {/* Glossy effect */}
              <div className="absolute top-0 right-0 -mr-10 -mt-10 w-32 h-32 bg-white/10 rounded-full blur-2xl group-hover:bg-white/20 transition-all duration-700" />
            </div>
          )}

          {/* Quick Actions */}
          <section className="space-y-4">
            <h3 className="text-lg font-semibold text-neutral-900 dark:text-white">
              Quick Actions
            </h3>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                onClick={() => router.push("/holdings/mutual-funds?import=1")}
                className="glass-card hover:bg-neutral-50 dark:hover:bg-white/10 border border-neutral-200 dark:border-white/5 rounded-2xl p-4 flex flex-col items-center justify-center gap-2 group transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:shadow-primary-500/5 hover:border-primary-500/30">
                <FileText className="h-8 w-8 text-primary-600 dark:text-primary-400 group-hover:scale-110 transition-transform animate-pulse" />
                <span className="font-medium text-neutral-900 dark:text-white group-hover:text-primary-600 dark:group-hover:text-primary-300 text-center text-sm">
                  Upload CAS
                </span>
              </button>

              <button
                onClick={() => router.push("/holdings/mutual-funds")}
                className="glass-card hover:bg-neutral-50 dark:hover:bg-white/10 border border-neutral-200 dark:border-white/5 rounded-2xl p-4 flex flex-col items-center justify-center gap-2 group transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:shadow-emerald-500/5 hover:border-emerald-500/30">
                <TrendingUp className="h-8 w-8 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform" />
                <span className="font-medium text-neutral-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-300 text-center text-sm">
                  Mutual Funds
                </span>
              </button>

              <button
                onClick={() => router.push("/holdings/stocks")}
                className="glass-card hover:bg-neutral-50 dark:hover:bg-white/10 border border-neutral-200 dark:border-white/5 rounded-2xl p-4 flex flex-col items-center justify-center gap-2 group transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:shadow-blue-500/5 hover:border-blue-500/30">
                <LineChart className="h-8 w-8 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform" />
                <span className="font-medium text-neutral-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-300 text-center text-sm">
                  Stocks
                </span>
              </button>

              <button
                onClick={() => router.push("/goals")}
                className="glass-card hover:bg-neutral-50 dark:hover:bg-white/10 border border-neutral-200 dark:border-white/5 rounded-2xl p-4 flex flex-col items-center justify-center gap-2 group transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:shadow-purple-500/5 hover:border-purple-500/30">
                <Target className="h-8 w-8 text-purple-600 dark:text-purple-400 group-hover:scale-110 transition-transform" />
                <span className="font-medium text-neutral-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-300 text-center text-sm">
                  Goals
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
