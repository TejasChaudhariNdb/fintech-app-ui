"use client";

import React, { useState, useEffect } from "react";
import {
  FileText,
  TrendingUp,
  ShieldCheck,
  Download,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
  ExternalLink,
  ArrowRight,
  Plus,
  Copy,
  Check,
  FileSpreadsheet,
  Zap,
  Sparkles,
  Info,
  CreditCard,
  CheckCircle2,
  Loader2,
  Building,
  Landmark,
  Coins,
} from "lucide-react";
import Button from "../ui/Button";
import Card from "../ui/Card";
import Input from "../ui/Input";
import AddTransactionModal from "./AddTransactionModal";
import DeletedFundsNotice, { DeletedFundInfo } from "./DeletedFundsNotice";
import { api } from "@/lib/api";
import { analytics } from "@/lib/analytics";
import { useRouter } from "next/navigation";
import { useProfile } from "@/context/ProfileContext";
import Select from "@/components/ui/Select";

interface OnboardingWizardProps {
  userProfile?: any;
  initialStep?: number;
  onAddTransactionClick?: () => void;
  onClose?: () => void;
  onSuccess?: (profileId?: string) => void;
}

const CAS_GUIDE_URL = "https://arthavi.com/guides/how-to-import-cas-cams-kfintech-nsdl/";
const SUPPORT_WHATSAPP = "https://wa.me/919158110065";

// BUG-124: step-by-step help for the upload errors that leave new users stuck. Matches phrases in
// the backend messages (services/cas_reconciliation.py, routes/portfolio.py import-csv).
function uploadErrorHelp(error: string): { title: string; steps: string[]; guide?: boolean; support?: boolean } | null {
  const e = error.toLowerCase();
  if (e.includes("nsdl / cdsl")) {
    return {
      title: "This is a demat (NSDL / CDSL) statement",
      steps: [
        "Go to camsonline.com → Investors → Statements → CAS – CAMS+KFintech.",
        "Choose Detailed (with transactions) and period Since inception.",
        "Enter your PAN and email, set a password, and submit.",
        "Upload the PDF CAMS emails you, with that password.",
      ],
      guide: true,
    };
  }
  if (e.includes("no folios found")) {
    return {
      title: "This statement has no fund details",
      steps: [
        "Request a new CAS on camsonline.com (CAS – CAMS+KFintech).",
        "Choose Detailed, not Summary, and period Since inception.",
        "Upload the new PDF here without opening and re-saving it.",
      ],
      guide: true,
    };
  }
  if (e.includes("not a cams or kfintech") || e.includes("identify the cas issuer") || e.includes("detailed or summary")) {
    return {
      title: "We can't read this PDF",
      steps: [
        "Arthavi reads the Consolidated Account Statement (CAS) from CAMS or KFintech.",
        "Broker reports, bank statements and MFCentral PDFs won't work. For those, request a Detailed CAS from camsonline.com.",
        "Already uploading a CAMS / KFintech CAS? Send it to us and we'll check it.",
      ],
      guide: true,
      support: true,
    };
  }
  if (e.includes("incorrect pdf password")) {
    return {
      title: "Wrong PDF password",
      steps: [
        "CAMS: the password you typed when you requested the statement.",
        "KFintech: usually your PAN in capitals (e.g. ABCDE1234F).",
        "No spaces before or after. Forgot it? Request a new CAS; it takes 2 minutes.",
      ],
    };
  }
  if (e.includes("missing required 'date' column") || e.includes("missing scheme identifier")) {
    return {
      title: "We couldn't find the right columns",
      steps: [
        "Your CSV needs a header row with at least: Date and Scheme Name (or ISIN / AMFI Code).",
        "Also helpful: Type (Buy / Sell), Units, NAV, Amount, Folio Number.",
        "Rename your columns to match, save as CSV, and upload again. Or import your CAS PDF instead; it's easier.",
      ],
      support: true,
    };
  }
  return null;
}

export default function OnboardingWizard({
  userProfile,
  initialStep = 1,
  onAddTransactionClick,
  onClose,
  onSuccess,
}: OnboardingWizardProps) {
  const router = useRouter();
  const [reimporting, setReimporting] = useState(false); // BUG-031
  const [step, setStep] = useState(initialStep); // 1: Intro, 2: Upload
  const [file, setFile] = useState<File | null>(null);
  const [uploadFormat, setUploadFormat] = useState<"CAS" | "CSV">("CAS");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [instructionTab, setInstructionTab] = useState<"CAMS" | "KFINTECH">("CAMS");
  const [importResult, setImportResult] = useState<{
    status: "success" | "already_imported";
    message?: string;
    new_transactions?: number;
    schemes_count?: number;
    folios_count?: number;
    pan_established?: boolean;
    skipped_deleted?: DeletedFundInfo[];
    restored_with_new_activity?: DeletedFundInfo[];
  } | null>(null);
  const [restoredBackCount, setRestoredBackCount] = useState(0);
  const [signupSource, setSignupSource] = useState("other");
  const [userEmail, setUserEmail] = useState("");
  const [copied, setCopied] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualPan, setManualPan] = useState("");
  const [showManualPanInput, setShowManualPanInput] = useState(false);
  const [panError, setPanError] = useState("");
  // Wrong-statement safeguards: warnings from the backend before anything is imported
  const [riskWarnings, setRiskWarnings] = useState<{
    warnings: { code: string; title: string; message: string }[];
    retry: () => void;
  } | null>(null);

  // A CAS PDF shared from another app ("Share → Arthavi") is parked in Cache Storage by the
  // service worker (public/firebase-messaging-sw.js). Pre-select it once, then forget it.
  useEffect(() => {
    if (typeof window === "undefined" || !("caches" in window)) return;
    (async () => {
      const cache = await caches.open("share-target");
      const res = await cache.match("/shared-file");
      if (!res) return;
      await cache.delete("/shared-file");
      const name = decodeURIComponent(res.headers.get("x-file-name") || "statement.pdf");
      const type = res.headers.get("content-type") || "application/pdf";
      setUploadFormat("CAS");
      setStep(2);
      setFile(new File([await res.blob()], name, { type }));
    })().catch(() => {});
  }, []);

  const resetUploadForm = () => {
    setSuccess(false);
    setFile(null);
    setPassword("");
    setManualPan("");
    setShowManualPanInput(false);
    setPanError("");
    setImportResult(null);
    setRestoredBackCount(0);
    setError("");
    setErrorStatus(null);
    setRiskWarnings(null);
  };

  const handleFinishAndRedirect = () => {
    api.clearPortfolioCache();
    if (onSuccess) {
      onSuccess(selectedProfileId);
    }
    if (onClose) {
      onClose();
    }
    router.replace("/holdings/mutual-funds");
    router.refresh();
  };

  // Track step shown
  useEffect(() => {
    analytics.track({
      name: "onboarding_step_shown",
      properties: {
        step: step,
        step_name: step === 1 ? "choose_method" : "upload_statement",
      },
    });
    if (step === 2) {
      analytics.track({
        name: "import_screen_viewed",
        properties: { source: "onboarding_wizard" },
      });
    }
  }, [step]);

  const [loadedUserProfile, setLoadedUserProfile] = useState<any>(userProfile || null);
  const [internalProfiles, setInternalProfiles] = useState<any[]>([]);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const profile = userProfile || (await api.getUserProfile());
        if (profile) {
          setLoadedUserProfile(profile);
          if (profile?.signup_source) {
            setSignupSource(profile.signup_source);
          }
          if (profile?.email) {
            setUserEmail(profile.email);
          }
        }
      } catch (e) {
        console.error("Failed to load user profile in wizard", e);
      }
    };
    fetchProfile();
  }, [userProfile]);

  const handleCopyEmail = () => {
    if (!userEmail) return;
    navigator.clipboard.writeText(userEmail);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSignupSource = async (value: string) => {
    setSignupSource(value);
    try {
      await api.updateUserProfile({ signup_source: value });
      api.clearCache(["user-profile"]);
    } catch (err) {
      console.error("Failed to update signup source", err);
    }
  };

  const { profiles, activeProfileId, refreshProfiles } = useProfile();

  // If profiles in context is empty (e.g. after tab navigation), fetch them directly
  useEffect(() => {
    if (profiles.length === 0) {
      api.getProfiles().then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setInternalProfiles(data);
        }
      }).catch((err) => console.error("Failed to fetch fallback profiles", err));
    }
  }, [profiles]);

  const effectiveProfiles = profiles.length > 0 ? profiles : internalProfiles;

  const [selectedProfileId, setSelectedProfileId] = useState<string>(() => {
    if (activeProfileId && activeProfileId !== "all") return activeProfileId;
    return effectiveProfiles[0]?.id ? String(effectiveProfiles[0].id) : "";
  });

  // Ensure valid profile is always selected even after cross-tab navigation
  useEffect(() => {
    if (effectiveProfiles.length > 0) {
      const match = effectiveProfiles.find((p) => String(p.id) === String(selectedProfileId));
      if (!selectedProfileId || !match) {
        if (activeProfileId && activeProfileId !== "all" && effectiveProfiles.some((p) => String(p.id) === activeProfileId)) {
          setSelectedProfileId(activeProfileId);
        } else {
          const withPan = effectiveProfiles.find((p) => p.pan?.trim());
          const defaultProf = effectiveProfiles.find((p) => p.is_default);
          const target = defaultProf || withPan || effectiveProfiles[0];
          if (target) {
            setSelectedProfileId(String(target.id));
          }
        }
      }
    }
  }, [effectiveProfiles, activeProfileId, selectedProfileId]);

  const currentProfile = effectiveProfiles.find((p) => String(p.id) === String(selectedProfileId));
  const defaultProfile = effectiveProfiles.find((p) => p.is_default) || effectiveProfiles[0];
  const profileWithPan = effectiveProfiles.find((p) => p.pan?.trim());

  const targetProfileName = currentProfile?.name || defaultProfile?.name || "Selected Profile";
  const availableProfilePan =
    currentProfile?.pan?.trim()?.toUpperCase() ||
    (currentProfile?.is_default && (loadedUserProfile?.pan_card?.trim()?.toUpperCase() || userProfile?.pan_card?.trim()?.toUpperCase())) ||
    defaultProfile?.pan?.trim()?.toUpperCase() ||
    loadedUserProfile?.pan_card?.trim()?.toUpperCase() ||
    userProfile?.pan_card?.trim()?.toUpperCase() ||
    profileWithPan?.pan?.trim()?.toUpperCase() ||
    null;

  const handleApplyPan = async (panValue: string, confirmed = false) => {
    const cleanPan = panValue.trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setPanError("Invalid PAN format. Must be 10 characters (e.g. ABCDE1234F).");
      return;
    }
    setPanError("");
    setManualPan(cleanPan);
    if (!file) {
      setError("Please select your statement file again.");
      return;
    }
    if (uploadFormat === "CAS" && !password) {
      setError("Please re-enter your PDF password.");
      return;
    }
    if (!selectedProfileId) {
      setError("Please select a specific profile to import data into.");
      return;
    }

    setUploading(true);
    setError("");
    setErrorStatus(null);

    analytics.track({
      name: "cas_upload_started",
      properties: {
        format: uploadFormat,
        file_size: file.size,
      },
    });

    try {
      const res = await api.uploadCAS(file, password, selectedProfileId, cleanPan, undefined, undefined, !confirmed);
      if (res?.status === "needs_confirmation") {
        setRiskWarnings({ warnings: res.warnings || [], retry: () => handleApplyPan(panValue, true) });
        setUploading(false);
        return;
      }
      setImportResult(res);

      if (res?.status === "already_imported") {
        analytics.track({
          name: "cas_upload_duplicate",
          properties: {
            format: uploadFormat,
            profile_id: selectedProfileId,
          },
        });
      } else {
        analytics.track({
          name: "cas_upload_succeeded",
          properties: {
            format: uploadFormat,
            new_transactions: res?.new_transactions ?? 0,
            schemes_count: res?.schemes_count ?? 0,
            pan_established: res?.pan_established ?? false,
          },
        });

        analytics.track({
          name: "portfolio_created",
          properties: {
            source: "cams",
            asset_count: res?.schemes_count || 1,
          },
        });

        analytics.track({
          name: "activation_completed",
          properties: {
            activation_type: "mf",
            source: "cams",
          },
        });
      }

      if (res?.pan_established && refreshProfiles) {
        await refreshProfiles();
      }

      analytics.track({
        name: "onboarding_step_completed",
        properties: {
          step: 2,
          method: "cams",
        },
      });

      setUploading(false);
      setSuccess(true);
    } catch (err: any) {
      setErrorStatus(err.status || null);
      const errorMsg =
        err.detail ||
        err.message ||
        "Upload failed. Check your password.";
      setError(errorMsg);
      analytics.track({
        name: "cas_upload_failed",
        properties: {
          format: uploadFormat,
          reason: errorMsg,
          status_code: err.status,
        },
      });
      setUploading(false);
    }
  };

  const handleUpload = async (e?: React.FormEvent, confirmed = false) => {
    e?.preventDefault();
    if (!file) return;
    if (uploadFormat === "CAS" && !password) return;
    if (!selectedProfileId) {
      setError("Please select a specific profile to import data into.");
      return;
    }

    setUploading(true);
    setError("");
    setErrorStatus(null);

    analytics.track({
      name: "cas_upload_started",
      properties: {
        format: uploadFormat,
        file_size: file.size,
      },
    });

    try {
      if (uploadFormat === "CAS") {
        const panToPass = manualPan ? manualPan.trim().toUpperCase() : undefined;
        const res = await api.uploadCAS(file, password, selectedProfileId, panToPass, undefined, undefined, !confirmed);
        if (res?.status === "needs_confirmation") {
          setRiskWarnings({ warnings: res.warnings || [], retry: () => handleUpload(undefined, true) });
          setUploading(false);
          return;
        }
        setImportResult(res);

        if (res?.status === "already_imported") {
          analytics.track({
            name: "cas_upload_duplicate",
            properties: {
              format: uploadFormat,
              profile_id: selectedProfileId,
            },
          });
        } else {
          analytics.track({
            name: "cas_upload_succeeded",
            properties: {
              format: uploadFormat,
              new_transactions: res?.new_transactions ?? 0,
              schemes_count: res?.schemes_count ?? 0,
              pan_established: res?.pan_established ?? false,
            },
          });

          analytics.track({
            name: "portfolio_created",
            properties: {
              source: "cams",
              asset_count: res?.schemes_count || 1,
            },
          });

          analytics.track({
            name: "activation_completed",
            properties: {
              activation_type: "mf",
              source: "cams",
            },
          });
        }
      } else {
        await api.importMFTransactionsCSV(file, selectedProfileId);
        setImportResult({ status: "success", message: "CSV imported successfully" });

        analytics.track({
          name: "cas_upload_succeeded",
          properties: { format: "CSV" },
        });

        analytics.track({
          name: "portfolio_created",
          properties: {
            source: "csv",
            asset_count: 1,
          },
        });

        analytics.track({
          name: "activation_completed",
          properties: {
            activation_type: "mf",
            source: "csv",
          },
        });
      }

      analytics.track({
        name: "onboarding_step_completed",
        properties: {
          step: 2,
          method: uploadFormat === "CAS" ? "cams" : "csv",
        },
      });

      setUploading(false);
      setSuccess(true);
    } catch (err: any) {
      setErrorStatus(err.status || null);
      const errorMsg =
        err.detail ||
        err.message ||
        (uploadFormat === "CAS"
          ? "Upload failed. Check your password."
          : "Upload failed. Check your CSV file format.");
      setError(errorMsg);
      analytics.track({
        name: "cas_upload_failed",
        properties: {
          format: uploadFormat,
          reason: errorMsg,
          status_code: err.status,
        },
      });
      setUploading(false);
    }
  };

  const handleManualSuccess = (customMsg?: string) => {
    analytics.track({
      name: "portfolio_created",
      properties: { source: "manual", asset_count: 1 },
    });
    analytics.track({
      name: "activation_completed",
      properties: { activation_type: "mf", source: "manual" },
    });
    analytics.track({
      name: "onboarding_step_completed",
      properties: { step: 1, method: "manual" },
    });
    setShowManualModal(false);
    api.clearPortfolioCache();
    if (onSuccess) onSuccess(selectedProfileId);
    if (onClose) onClose();
    router.replace("/holdings/mutual-funds");
    router.refresh();
  };

  if (step === 1) {
    return (
      <div className="min-h-[85vh] flex flex-col items-center justify-center p-4 py-8 animate-fade-in text-neutral-900 dark:text-white">
        <div className="max-w-4xl w-full">
          {/* Hero Header */}
          <div className="text-center mb-8 md:mb-10">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary-50 dark:bg-primary-500/10 border border-primary-200 dark:border-primary-500/20 text-primary-700 dark:text-primary-300 text-xs font-bold mb-4 animate-pulse">
              <Sparkles className="w-3.5 h-3.5 text-primary-500" />
              <span>Activation in under 60 seconds</span>
            </div>
            <h1 className="text-3xl md:text-5xl font-extrabold mb-3 tracking-tight">
              Welcome to Arthavi
            </h1>
            <p className="text-base md:text-xl font-medium text-neutral-600 dark:text-neutral-300 max-w-2xl mx-auto leading-relaxed">
              Choose how you want to build your portfolio. You can import your complete history or start by adding a single holding.
            </p>
          </div>

          {/* High Conversion Action Cards */}
          <div className="grid md:grid-cols-3 gap-4 md:gap-5 max-w-4xl mx-auto mb-10">
            {/* Card 1: Instant Quick Search (Fastest) */}
            <div
              onClick={() => {
                if (onAddTransactionClick) {
                  onAddTransactionClick();
                } else {
                  setShowManualModal(true);
                }
              }}
              className="group relative flex flex-col p-6 bg-gradient-to-b from-primary-500/[0.07] to-transparent bg-white dark:bg-[#151A23] border-2 border-primary-500/40 dark:border-primary-500/30 rounded-3xl hover:border-primary-500 hover:shadow-2xl hover:shadow-primary-500/15 transition-all duration-300 cursor-pointer text-left">
              <div className="flex items-start justify-between mb-4 w-full">
                <div className="h-12 w-12 bg-primary-100 dark:bg-primary-500/20 rounded-2xl flex items-center justify-center text-primary-600 dark:text-primary-400 group-hover:scale-110 transition-transform duration-300 shadow-sm">
                  <Zap size={24} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider text-white bg-primary-600 px-2.5 py-1 rounded-full shadow-sm">
                  ⚡ Fastest • 15s
                </span>
              </div>
              <h3 className="text-lg font-bold text-neutral-900 dark:text-white mb-2">
                Add Holding Instantly
              </h3>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs sm:text-sm mb-6 grow leading-relaxed">
                Search any Mutual Fund or Stock by name and see live returns &amp; XIRR immediately.
              </p>
              <div className="w-full flex items-center justify-between font-bold text-primary-600 dark:text-primary-400 text-sm pt-2 border-t border-primary-100 dark:border-white/5">
                <span>Search &amp; Add</span>
                <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            {/* Card 2: CAMS CAS Import */}
            <div
              onClick={() => {
                setStep(2);
                setUploadFormat("CAS");
              }}
              className="group relative flex flex-col p-6 bg-white dark:bg-[#151A23] border border-neutral-200 dark:border-white/5 rounded-3xl hover:border-blue-500/60 dark:hover:border-blue-500/60 hover:shadow-xl hover:shadow-blue-500/10 transition-all duration-300 cursor-pointer text-left">
              <div className="flex items-start justify-between mb-4 w-full">
                <div className="h-12 w-12 bg-blue-50 dark:bg-blue-500/10 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform duration-300">
                  <FileText size={24} />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 px-2.5 py-1 rounded-full">
                  All History
                </span>
              </div>
              <h3 className="text-lg font-bold text-neutral-900 dark:text-white mb-2">
                Import CAS Statement
              </h3>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs sm:text-sm mb-6 grow leading-relaxed">
                Upload your CAMS or KFintech PDF to sync all your mutual funds from day one (supports multiple emails &amp; statements).
              </p>
              <div className="w-full flex items-center justify-between font-bold text-blue-600 dark:text-blue-400 text-sm pt-2 border-t border-neutral-100 dark:border-white/5">
                <span>Upload CAS PDF</span>
                <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            {/* Card 3: Broker CSV / Stocks */}
            <div
              onClick={() => {
                router.push("/holdings/stocks");
              }}
              className="group relative flex flex-col p-6 bg-white dark:bg-[#151A23] border border-neutral-200 dark:border-white/5 rounded-3xl hover:border-emerald-500/60 dark:hover:border-emerald-500/60 hover:shadow-xl hover:shadow-emerald-500/10 transition-all duration-300 cursor-pointer text-left">
              <div className="flex items-start justify-between mb-4 w-full">
                <div className="h-12 w-12 bg-emerald-50 dark:bg-emerald-500/10 rounded-2xl flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform duration-300">
                  <TrendingUp size={24} />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 rounded-full">
                  Equities
                </span>
              </div>
              <h3 className="text-lg font-bold text-neutral-900 dark:text-white mb-2">
                Track Direct Stocks
              </h3>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs sm:text-sm mb-6 grow leading-relaxed">
                Import trades from Zerodha, Groww, INDmoney or add stock transactions manually.
              </p>
              <div className="w-full flex items-center justify-between font-bold text-emerald-600 dark:text-emerald-400 text-sm pt-2 border-t border-neutral-100 dark:border-white/5">
                <span>Add Stocks</span>
                <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </div>

          {/* Alternative Wealth & Real Estate Section */}
          <div className="max-w-4xl mx-auto mb-10">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-px bg-neutral-200 dark:bg-white/10 flex-1" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                Track Real Estate, Fixed Income &amp; Gold
              </span>
              <div className="h-px bg-neutral-200 dark:bg-white/10 flex-1" />
            </div>

            <div className="grid sm:grid-cols-3 gap-4 md:gap-5">
              {/* Real Estate Card */}
              <div
                onClick={() => router.push("/holdings/real-estate")}
                className="group relative flex flex-col p-5 bg-white dark:bg-[#151A23] border border-neutral-200 dark:border-white/5 rounded-3xl hover:border-rose-500/60 dark:hover:border-rose-500/60 hover:shadow-xl hover:shadow-rose-500/10 transition-all duration-300 cursor-pointer text-left">
                <div className="flex items-start justify-between mb-3 w-full">
                  <div className="h-11 w-11 bg-rose-50 dark:bg-rose-500/10 rounded-2xl flex items-center justify-center text-rose-600 dark:text-rose-400 group-hover:scale-110 transition-transform duration-300">
                    <Building size={22} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 rounded-full">
                    Property
                  </span>
                </div>
                <h4 className="text-base font-bold text-neutral-900 dark:text-white mb-1.5">
                  Real Estate Vault
                </h4>
                <p className="text-neutral-500 dark:text-neutral-400 text-xs mb-4 grow leading-relaxed">
                  Track residential &amp; commercial properties, land parcels, rental yields &amp; appreciation.
                </p>
                <div className="w-full flex items-center justify-between font-bold text-rose-600 dark:text-rose-400 text-xs pt-2 border-t border-neutral-100 dark:border-white/5">
                  <span>Add Property</span>
                  <ArrowRight className="h-3.5 w-3.5 transform group-hover:translate-x-1 transition-transform" />
                </div>
              </div>

              {/* Fixed Income Card */}
              <div
                onClick={() => router.push("/holdings/deposits")}
                className="group relative flex flex-col p-5 bg-white dark:bg-[#151A23] border border-neutral-200 dark:border-white/5 rounded-3xl hover:border-cyan-500/60 dark:hover:border-cyan-500/60 hover:shadow-xl hover:shadow-cyan-500/10 transition-all duration-300 cursor-pointer text-left">
                <div className="flex items-start justify-between mb-3 w-full">
                  <div className="h-11 w-11 bg-cyan-50 dark:bg-cyan-500/10 rounded-2xl flex items-center justify-center text-cyan-600 dark:text-cyan-400 group-hover:scale-110 transition-transform duration-300">
                    <Landmark size={22} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-500/15 px-2.5 py-0.5 rounded-full">
                    Fixed Income
                  </span>
                </div>
                <h4 className="text-base font-bold text-neutral-900 dark:text-white mb-1.5">
                  FDs, PPF &amp; Bonds
                </h4>
                <p className="text-neutral-500 dark:text-neutral-400 text-xs mb-4 grow leading-relaxed">
                  Track Bank FDs, PPF, EPF &amp; Corporate Bonds with automatic interest calculation.
                </p>
                <div className="w-full flex items-center justify-between font-bold text-cyan-600 dark:text-cyan-400 text-xs pt-2 border-t border-neutral-100 dark:border-white/5">
                  <span>Add Deposit</span>
                  <ArrowRight className="h-3.5 w-3.5 transform group-hover:translate-x-1 transition-transform" />
                </div>
              </div>

              {/* Gold & Bullion Card */}
              <div
                onClick={() => router.push("/holdings/gold")}
                className="group relative flex flex-col p-5 bg-white dark:bg-[#151A23] border border-neutral-200 dark:border-white/5 rounded-3xl hover:border-amber-500/60 dark:hover:border-amber-500/60 hover:shadow-xl hover:shadow-amber-500/10 transition-all duration-300 cursor-pointer text-left">
                <div className="flex items-start justify-between mb-3 w-full">
                  <div className="h-11 w-11 bg-amber-50 dark:bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform duration-300">
                    <Coins size={22} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 rounded-full">
                    Precious Metals
                  </span>
                </div>
                <h4 className="text-base font-bold text-neutral-900 dark:text-white mb-1.5">
                  Gold &amp; Bullion
                </h4>
                <p className="text-neutral-500 dark:text-neutral-400 text-xs mb-4 grow leading-relaxed">
                  Track SGB, 24K/22K physical jewellery, coins &amp; digital gold with live spot rates.
                </p>
                <div className="w-full flex items-center justify-between font-bold text-amber-600 dark:text-amber-400 text-xs pt-2 border-t border-neutral-100 dark:border-white/5">
                  <span>Add Gold</span>
                  <ArrowRight className="h-3.5 w-3.5 transform group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </div>
          </div>

          {/* Quick Demo Preview Option */}
          <div className="text-center mb-8">
            <button
              type="button"
              onClick={() => {
                analytics.track({ name: "auth_demo_clicked" });
                router.push("/demo");
              }}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-neutral-500 hover:text-primary-600 dark:text-neutral-400 dark:hover:text-primary-400 transition-colors cursor-pointer py-1 px-3 rounded-xl hover:bg-neutral-100 dark:hover:bg-white/5">
              <span>Want to preview first?</span>
              <span className="text-primary-600 dark:text-primary-400 underline font-bold">
                Explore Demo Dashboard with sample data →
              </span>
            </button>
          </div>

          {/* Marketing Attribution Chips */}
          <div className="max-w-xl mx-auto text-center border-t border-neutral-200/60 dark:border-white/5 pt-6">
            <p className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider mb-3">
              How did you hear about Arthavi?
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {[
                { label: "Reddit", value: "reddit" },
                { label: "YouTube", value: "youtube" },
                { label: "Google Search", value: "google" },
                { label: "X / Twitter", value: "twitter" },
                { label: "Friend / Referral", value: "other" },
              ].map((source) => (
                <button
                  key={source.value}
                  type="button"
                  onClick={() => handleSignupSource(source.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all duration-200 active:scale-95 cursor-pointer ${
                    signupSource === source.value
                      ? "bg-primary-600 border-primary-600 text-white shadow-sm"
                      : "border-neutral-200 dark:border-white/10 hover:border-neutral-350 dark:hover:border-white/20 bg-white dark:bg-[#151A23] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/5"
                  }`}>
                  {source.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Inline Manual Add Modal */}
        {showManualModal && (
          <AddTransactionModal
            isOpen={showManualModal}
            onClose={() => setShowManualModal(false)}
            onSuccess={handleManualSuccess}
            initialTab="MANUAL"
          />
        )}
      </div>
    );
  }

  // BUG-031: re-import the same statement to restore funds the user deleted in the app
  const handleForceReimport = async () => {
    if (!file || !selectedProfileId) {
      setError("Please select the statement file and profile again.");
      return;
    }
    setReimporting(true);
    setError("");
    try {
      const res = await api.uploadCAS(file, password, selectedProfileId, manualPan || undefined, true);
      setImportResult(res);
    } catch (err: any) {
      setError(err?.message || "Re-import failed. Please try again.");
    } finally {
      setReimporting(false);
    }
  };

  // Add back funds the user deleted earlier: re-send the same statement with their keys.
  const handleRestoreDeleted = async (keys: string[]) => {
    if (!file || !selectedProfileId) {
      throw new Error("Please select the statement file and profile again.");
    }
    const panToPass = manualPan ? manualPan.trim().toUpperCase() : undefined;
    const res = await api.uploadCAS(file, password, selectedProfileId, panToPass, true, keys);
    setImportResult(res);
    setRestoredBackCount((n) => n + keys.length);
  };

  // SUCCESS STATE: Already Imported (Duplicate File)
  if (success && importResult?.status === "already_imported") {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-4 animate-fade-in text-center max-w-lg mx-auto">
        <div className="h-16 w-16 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mb-5 text-blue-600 dark:text-blue-400">
          <CheckCircle className="h-9 w-9" />
        </div>
        <h2 className="text-2xl font-bold text-neutral-900 dark:text-white mb-2">
          Statement Already Imported
        </h2>
        <p className="text-neutral-600 dark:text-neutral-400 text-sm leading-relaxed mb-6">
          This statement has already been imported for this profile. Your portfolio is up to date and zero duplicates were added.
        </p>

        <div className="w-full bg-neutral-50 dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-2xl p-4 mb-6 text-left space-y-2">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Duplicate check:</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">Verified (Zero duplicates)</span>
          </div>
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>New transactions added:</span>
            <span className="font-semibold text-neutral-900 dark:text-white">0</span>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-2 border-t border-neutral-200/60 dark:border-white/5">
            💡 If you have another statement from a different email address or from KFintech, you can upload it now.
          </p>
        </div>

        <div className="w-full mb-4 text-left">
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-2">
            Funds missing from the portfolio? (For example, a fund you deleted by mistake.) Re-import this statement. Transactions already in your portfolio are not duplicated.
          </p>
          <Button
            type="button"
            onClick={handleForceReimport}
            disabled={reimporting}
            variant="outline"
            className="w-full py-3 text-sm font-semibold"
          >
            {reimporting ? "Re-importing..." : "Re-import this statement"}
          </Button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full">
          <Button
            type="button"
            onClick={resetUploadForm}
            variant="outline"
            className="flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2">
            <Plus size={16} />
            Upload Another CAS
          </Button>
          <Button
            type="button"
            onClick={handleFinishAndRedirect}
            variant="primary"
            className="flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-primary-500/20">
            <span>View Portfolio</span>
            <ArrowRight size={16} />
          </Button>
        </div>
      </div>
    );
  }

  // SUCCESS STATE: New import or merged transactions
  if (success) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-4 animate-fade-in text-center max-w-lg mx-auto">
        <div className="h-16 w-16 bg-emerald-100 dark:bg-emerald-900/30 rounded-full flex items-center justify-center mb-5 text-emerald-600 dark:text-emerald-400 animate-bounce">
          <CheckCircle className="h-9 w-9" />
        </div>
        <h2 className="text-2xl font-bold text-neutral-900 dark:text-white mb-2">
          Import Successful! 🚀
        </h2>
        <p className="text-neutral-600 dark:text-neutral-400 text-sm leading-relaxed mb-6">
          We have reconciled your statement and updated your portfolio values and analytics.
        </p>

        {uploadFormat === "CAS" && importResult && (
          <div className="w-full bg-neutral-50 dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-2xl p-4 mb-6 space-y-3 text-left">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#151A23] border border-neutral-100 dark:border-white/5">
                <p className="text-lg font-bold text-primary-600 dark:text-primary-400">
                  {importResult.new_transactions ?? 0}
                </p>
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Transactions
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#151A23] border border-neutral-100 dark:border-white/5">
                <p className="text-lg font-bold text-neutral-900 dark:text-white">
                  {importResult.schemes_count ?? 0}
                </p>
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Mutual Funds
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#151A23] border border-neutral-100 dark:border-white/5">
                <p className="text-lg font-bold text-neutral-900 dark:text-white">
                  {importResult.folios_count ?? 0}
                </p>
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Folios
                </p>
              </div>
            </div>

            {restoredBackCount > 0 && (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-500/20">
                <Check size={14} className="shrink-0" />
                <span>
                  {restoredBackCount === 1 ? "1 fund added back" : `${restoredBackCount} funds added back`} to your portfolio
                </span>
              </div>
            )}

            {importResult.pan_established && (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-500/20">
                <Check size={14} className="shrink-0" />
                <span>Investor PAN registered and linked to this profile</span>
              </div>
            )}

            <div className="text-xs text-neutral-500 dark:text-neutral-400 pt-2 border-t border-neutral-200/60 dark:border-white/5">
              💡 <strong>Multiple statements?</strong> You can upload another CAS from a different email address or from KFintech — statements sharing your PAN will merge into this single portfolio.
            </div>
          </div>
        )}

        {uploadFormat === "CAS" && importResult && (
          <DeletedFundsNotice
            skipped={importResult.skipped_deleted || []}
            restoredWithNewActivity={importResult.restored_with_new_activity || []}
            onRestore={handleRestoreDeleted}
          />
        )}

        <div className="flex flex-col sm:flex-row gap-3 w-full">
          {uploadFormat === "CAS" && (
            <Button
              type="button"
              onClick={resetUploadForm}
              variant="outline"
              className="flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2">
              <Plus size={16} />
              Upload Another CAS
            </Button>
          )}
          <Button
            type="button"
            onClick={handleFinishAndRedirect}
            variant="primary"
            className="flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-primary-500/20">
            <span>View Portfolio</span>
            <ArrowRight size={16} />
          </Button>
        </div>
      </div>
    );
  }

  // STEP 2: Upload & Instructions
  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center p-4 py-8 animate-fade-in">
      <div className="max-w-4xl w-full">
        {/* Step Navigation Bar */}
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={() => setStep(1)}
            className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-white/5">
            ← Back to Options
          </button>
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400">Prefer manual entry?</span>
            <button
              type="button"
              onClick={() => {
                if (onAddTransactionClick) {
                  onAddTransactionClick();
                } else {
                  setShowManualModal(true);
                }
              }}
              className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1 cursor-pointer">
              <Zap size={12} /> Add in 15 seconds
            </button>
          </div>
        </div>

        {/* Header */}
        <div className="mb-8 text-center md:text-left">
          <h2 className="text-2xl md:text-3xl font-bold text-neutral-900 dark:text-white mb-2">
            Import CAS Statement
          </h2>
          <p className="text-neutral-500 dark:text-neutral-400 mb-6">
            We use the standard Consolidated Account Statement (CAS) from CAMS to securely import your full mutual fund history with zero manual work.
          </p>

          <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/20 rounded-2xl p-4 md:p-6 text-left">
            <div className="flex items-center justify-between text-left font-bold text-blue-900 dark:text-blue-200 mb-3">
              <span className="flex items-center gap-2">
                <ExternalLink size={18} className="text-blue-600 dark:text-blue-400" />
                How to get your free CAS Statement:
              </span>
              <span className="text-xs bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 px-2.5 py-1 rounded-full">
                Takes 60 seconds
              </span>
            </div>

            {/* Multi-statement / Multi-email banner */}
            <div className="mb-4 p-3 bg-blue-100/60 dark:bg-blue-900/30 rounded-xl border border-blue-200/60 dark:border-blue-800/40 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Multiple investments or email accounts?</strong> You can upload another CAS from a different email address or another registrar (CAMS and KFintech). All statements sharing your PAN will merge into this single portfolio without creating duplicates.
              </div>
            </div>

            <div className="space-y-4 text-sm text-neutral-700 dark:text-neutral-300">
              {userEmail && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 bg-blue-100/50 dark:bg-blue-950/40 rounded-xl border border-blue-200/50 dark:border-blue-900/40">
                  <div className="min-w-0">
                    <p className="text-[10px] text-blue-700 dark:text-blue-300 font-bold uppercase tracking-wider">
                      Your registered email for CAS
                    </p>
                    <p className="text-sm font-bold text-blue-950 dark:text-blue-100 truncate mt-0.5">
                      {userEmail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer shrink-0">
                    {copied ? (
                      <>
                        <Check size={14} /> Copied!
                      </>
                    ) : (
                      <>
                        <Copy size={14} /> Copy Email
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Registrar Tabs */}
              <div className="flex items-center gap-2 border-b border-blue-200/60 dark:border-blue-900/40 pb-2">
                <button
                  type="button"
                  onClick={() => setInstructionTab("CAMS")}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    instructionTab === "CAMS"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-white/5"
                  }`}>
                  CAMS Online (HDFC, ICICI, SBI...)
                </button>
                <button
                  type="button"
                  onClick={() => setInstructionTab("KFINTECH")}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    instructionTab === "KFINTECH"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-white/5"
                  }`}>
                  KFintech (Axis, Nippon, UTI, Mirae...)
                </button>
              </div>

              {instructionTab === "CAMS" ? (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="bg-white/80 dark:bg-black/20 p-3.5 rounded-xl border border-blue-100 dark:border-white/5 space-y-2">
                    <p className="text-xs font-bold text-blue-800 dark:text-blue-300 uppercase">
                      Step 1: Open CAMS Online
                    </p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300">
                      Click below to open the official CAMS statement generator page.
                    </p>
                    <a
                      href="https://www.camsonline.com/Investors/Statements/Consolidated-Account-Statement"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 bg-blue-600 hover:bg-blue-700 font-bold text-xs text-white rounded-lg transition-all text-center cursor-pointer shadow-sm">
                      Open CAMS Online <ExternalLink size={12} />
                    </a>
                  </div>

                  <div className="bg-white/80 dark:bg-black/20 p-3.5 rounded-xl border border-blue-100 dark:border-white/5 space-y-2">
                    <p className="text-xs font-bold text-blue-800 dark:text-blue-300 uppercase">
                      Step 2: Select Statement Options
                    </p>
                    <ul className="text-xs space-y-1 text-neutral-600 dark:text-neutral-300">
                      <li>• Select <strong>&quot;Detailed&quot;</strong> (do not select Summary)</li>
                      <li>• Period: <strong>&quot;Specific Period&quot;</strong> (Jan 2000 to Today)</li>
                      <li>• Paste your email and set any password of your choice</li>
                      <li>• Download the PDF from your inbox within 5 mins</li>
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="bg-white/80 dark:bg-black/20 p-3.5 rounded-xl border border-blue-100 dark:border-white/5 space-y-2">
                    <p className="text-xs font-bold text-blue-800 dark:text-blue-300 uppercase">
                      Step 1: Open KFintech Portal
                    </p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300">
                      Click below to open the official KFintech investor portal.
                    </p>
                    <a
                      href="https://mfs.kfintech.com/investor/General/CASBalances"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 bg-blue-600 hover:bg-blue-700 font-bold text-xs text-white rounded-lg transition-all text-center cursor-pointer shadow-sm">
                      Open KFintech Portal <ExternalLink size={12} />
                    </a>
                  </div>

                  <div className="bg-white/80 dark:bg-black/20 p-3.5 rounded-xl border border-blue-100 dark:border-white/5 space-y-2">
                    <p className="text-xs font-bold text-blue-800 dark:text-blue-300 uppercase">
                      Step 2: Select Statement Options
                    </p>
                    <ul className="text-xs space-y-1 text-neutral-600 dark:text-neutral-300">
                      <li>• Select <strong>&quot;Detailed&quot;</strong> Statement</li>
                      <li>• Period: Select entire period up to Today</li>
                      <li>• Enter your registered email and choose password</li>
                      <li>• Download the PDF from your inbox within 5 mins</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Upload Column (Centered) */}
        <div className="max-w-xl mx-auto">
          <Card className="p-6 md:p-8 border border-neutral-200 dark:border-white/5 shadow-xl shadow-neutral-200/50 dark:shadow-none bg-white dark:bg-[#151A23]">
            <form onSubmit={handleUpload} className="space-y-6">
              {/* Format Toggle */}
              <div className="flex bg-neutral-100 dark:bg-white/5 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setUploadFormat("CAS");
                    setFile(null);
                    setError("");
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    uploadFormat === "CAS"
                      ? "bg-white dark:bg-surface text-primary-600 dark:text-primary-400 shadow-sm"
                      : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                  }`}>
                  <FileText className="w-4 h-4" />
                  CAS Statement (PDF)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadFormat("CSV");
                    setFile(null);
                    setError("");
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    uploadFormat === "CSV"
                      ? "bg-white dark:bg-surface text-primary-600 dark:text-primary-400 shadow-sm"
                      : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                  }`}>
                  <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                  Transaction CSV
                </button>
              </div>

              <div className="text-center mb-4">
                <h3 className="text-lg font-bold text-neutral-900 dark:text-white">
                  {uploadFormat === "CAS" ? "Upload Detailed CAS PDF" : "Upload Transaction CSV"}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  {uploadFormat === "CAS"
                    ? "Upload your password-protected CAS statement from CAMS or KFintech"
                    : "Upload mutual fund transactions from spreadsheet or broker export"}
                </p>
              </div>

              {uploadFormat === "CSV" && (
                <div className="bg-emerald-50 dark:bg-emerald-500/10 p-3.5 rounded-xl text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
                  <span>Columns: Date, Scheme Name, Type (Buy/SIP/Sell), Units, NAV, Amount.</span>
                  <a
                    href="/assets/mf_transaction_template.csv"
                    download="mf_transaction_template.csv"
                    className="flex items-center gap-1 font-semibold bg-white dark:bg-white/10 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-500/20 transition-colors shrink-0 shadow-sm">
                    <Download size={12} />
                    Sample CSV
                  </a>
                </div>
              )}

              {riskWarnings && (
                <div className="p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-900 dark:text-amber-200 text-xs rounded-xl space-y-3">
                  <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>Check this statement before importing</span>
                  </div>
                  <ul className="space-y-2">
                    {riskWarnings.warnings.map((w) => (
                      <li key={w.code}>
                        <p className="font-semibold text-amber-900 dark:text-amber-200">{w.title}</p>
                        <p className="leading-relaxed text-neutral-700 dark:text-neutral-300">{w.message}</p>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                    Nothing has been imported yet.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRiskWarnings(null);
                        setFile(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors"
                    >
                      Choose another file
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => {
                        const retry = riskWarnings.retry;
                        setRiskWarnings(null);
                        retry();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-amber-500/40 hover:bg-amber-100 dark:hover:bg-amber-500/10 font-semibold transition-colors disabled:opacity-50"
                    >
                      Import anyway
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="space-y-2">
                  {errorStatus === 409 || error.toLowerCase().includes("legacy") ? (
                    <div className="p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-900 dark:text-amber-200 text-xs rounded-xl space-y-2">
                      <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                        <AlertCircle size={16} className="shrink-0" />
                        <span>Action Required: Legacy Statement Review</span>
                      </div>
                      <p className="leading-relaxed">
                        This profile has legacy statements that require manual review. Please contact support so our team can safely verify your portfolio history before importing new statements.
                      </p>
                      <div className="pt-1 flex items-center gap-3">
                        <a
                          href="https://wa.me/919158110065"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold transition-colors">
                          Contact WhatsApp Support
                        </a>
                        <a
                          href="mailto:arthaviapp@gmail.com"
                          className="underline hover:text-amber-950 dark:hover:text-white font-medium">
                          Email Support
                        </a>
                      </div>
                    </div>
                  ) : error.toLowerCase().includes("does not match profile pan") ? (
                    <div className="p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-300 text-xs rounded-xl space-y-1.5">
                      <div className="flex items-center gap-2 font-bold text-red-800 dark:text-red-300">
                        <AlertCircle size={16} className="shrink-0" />
                        <span>PAN Mismatch</span>
                      </div>
                      <p className="leading-relaxed">{error}</p>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        All CAS statements imported into a single profile must belong to the same investor PAN. If this statement is for a family member, please select or create their profile.
                      </p>
                    </div>
                  ) : error.toLowerCase().includes("another profile owned by this user already uses it") ||
                    error.toLowerCase().includes("already assigned to profile") ? (
                    <div className="p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-300 text-xs rounded-xl space-y-1.5">
                      <div className="flex items-center gap-2 font-bold text-red-800 dark:text-red-300">
                        <AlertCircle size={16} className="shrink-0" />
                        <span>PAN Belongs to Another Profile</span>
                      </div>
                      <p className="leading-relaxed">{error}</p>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        Please select that profile from the &quot;Import Into Profile&quot; dropdown above to upload this statement.
                      </p>
                    </div>
                  ) : error.toLowerCase().includes("no pan found") ? (
                    <div className="p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-900 dark:text-amber-200 text-xs rounded-2xl space-y-3 shadow-sm animate-fade-in">
                      <div className="flex items-start gap-2.5">
                        <div className="p-1.5 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5">
                          <CreditCard size={16} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-amber-900 dark:text-amber-200 text-sm">
                            No PAN Found in CAS Statement
                          </h4>
                          <p className="text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed text-xs">
                            This statement from CAMS/KFintech does not have an investor PAN embedded. To link and organize your portfolio correctly in{" "}
                            <strong>{targetProfileName}</strong>, please provide your 10-character PAN.
                          </p>
                        </div>
                      </div>

                      {/* Option 1: Profile has an existing PAN */}
                      {availableProfilePan && !showManualPanInput ? (
                        <div className="p-3 bg-white/90 dark:bg-black/30 rounded-xl border border-amber-200/80 dark:border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 font-medium shrink-0">
                              Registered PAN:
                            </span>
                            <span className="font-mono font-bold text-xs sm:text-sm tracking-wider px-2.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100 border border-amber-300/60 dark:border-amber-700/50">
                              {availableProfilePan}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              type="button"
                              disabled={uploading}
                              onClick={() => handleApplyPan(availableProfilePan)}
                              variant="primary"
                              className="px-3.5 py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm">
                              {uploading ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <CheckCircle2 size={13} />
                              )}
                              <span>Use this PAN</span>
                            </Button>
                            <button
                              type="button"
                              disabled={uploading}
                              onClick={() => {
                                setManualPan("");
                                setPanError("");
                                setShowManualPanInput(true);
                              }}
                              className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white underline cursor-pointer px-1 py-1">
                              Enter manually
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* Option 2: Enter PAN manually */
                        <div className="p-3 bg-white/90 dark:bg-black/30 rounded-xl border border-amber-200/80 dark:border-amber-500/20 space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase tracking-wider">
                              Enter Investor PAN
                            </label>
                            {availableProfilePan && (
                              <button
                                type="button"
                                disabled={uploading}
                                onClick={() => {
                                  setShowManualPanInput(false);
                                  setPanError("");
                                }}
                                className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer">
                                ← Use profile PAN ({availableProfilePan})
                              </button>
                            )}
                          </div>

                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <div className="relative flex-1">
                              <input
                                type="text"
                                value={manualPan}
                                onChange={(e) => {
                                  setManualPan(e.target.value.toUpperCase());
                                  if (panError) setPanError("");
                                }}
                                placeholder="e.g. ABCDE1234F"
                                maxLength={10}
                                disabled={uploading}
                                className="w-full uppercase font-mono font-bold tracking-widest bg-white dark:bg-black/40 border border-neutral-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-neutral-900 dark:text-white placeholder:font-sans placeholder:tracking-normal placeholder:font-normal placeholder:text-neutral-400 focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
                              />
                            </div>
                            <Button
                              type="button"
                              disabled={uploading || manualPan.trim().length !== 10}
                              onClick={() => handleApplyPan(manualPan)}
                              variant="primary"
                              className="py-2 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 shadow-sm">
                              {uploading ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <CheckCircle2 size={13} />
                              )}
                              <span>Import with PAN</span>
                            </Button>
                          </div>
                          {panError && (
                            <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                              {panError}
                            </p>
                          )}
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                            Must be 10 characters (5 letters, 4 numbers, 1 letter, e.g. ABCDE1234F).
                          </p>
                        </div>
                      )}
                    </div>
                  ) : uploadErrorHelp(error) ? (
                    (() => {
                      const help = uploadErrorHelp(error)!;
                      return (
                        <div className="p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-xs rounded-2xl space-y-2.5">
                          <div className="flex items-center gap-2 font-bold text-sm text-amber-900 dark:text-amber-200">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{help.title}</span>
                          </div>
                          <p className="text-neutral-600 dark:text-neutral-300 leading-relaxed">{error}</p>
                          <div>
                            <p className="font-semibold text-neutral-800 dark:text-neutral-200 mb-1">How to fix it</p>
                            <ol className="list-decimal pl-5 space-y-1 text-neutral-700 dark:text-neutral-300 leading-relaxed">
                              {help.steps.map((step) => <li key={step}>{step}</li>)}
                            </ol>
                          </div>
                          {(help.guide || help.support) && (
                            <div className="flex flex-wrap items-center gap-3 pt-0.5">
                              {help.guide && (
                                <a href={CAS_GUIDE_URL} target="_blank" rel="noopener noreferrer"
                                  className="font-semibold text-primary-600 dark:text-primary-400 underline">
                                  Step-by-step guide with screenshots
                                </a>
                              )}
                              {help.support && (
                                <a href={SUPPORT_WHATSAPP} target="_blank" rel="noopener noreferrer"
                                  className="font-semibold text-emerald-700 dark:text-emerald-400 underline">
                                  Ask us on WhatsApp
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <div className="p-3.5 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-xs rounded-xl space-y-1">
                      <div className="flex items-center gap-2 font-bold">
                        <AlertCircle size={16} className="shrink-0" />
                        <span>Upload issue:</span>
                      </div>
                      <p className="pl-6">{error}</p>
                      {uploadFormat === "CAS" && (
                        <p className="pl-6 text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                          💡 Tip: CAMS PDF password is the custom password you set when requesting the statement, or your PAN in UPPERCASE. For KFintech, the default password is often your PAN in UPPERCASE.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Target Profile Selector */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">
                  Import Into Profile
                </label>
                <Select
                  value={selectedProfileId}
                  onChange={(e) => setSelectedProfileId(e.target.value)}
                  required
                  className="w-full bg-neutral-50 dark:bg-black/20 border border-neutral-200 dark:border-white/10 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 rounded-xl px-3 py-2.5 text-sm font-semibold outline-none transition-all dark:text-white">
                  <option value="" disabled>
                    Select Target Profile
                  </option>
                  {effectiveProfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.relation}){p.pan ? ` • ${p.pan}` : ""}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <div className="relative">
                  <input
                    type="file"
                    accept={uploadFormat === "CAS" ? ".pdf" : ".csv"}
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
                    required
                  />
                  <div
                    className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center transition-all ${
                      file
                        ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10"
                        : "border-neutral-300 dark:border-white/20 hover:border-primary-400 dark:hover:border-primary-400"
                    }`}>
                    {file ? (
                      <>
                        <div className="p-2 bg-primary-100 dark:bg-primary-500/20 rounded-full mb-2">
                          <CheckCircle className="text-primary-600 dark:text-primary-400" size={20} />
                        </div>
                        <p className="font-bold text-neutral-900 dark:text-white text-center break-all text-sm">
                          {file.name}
                        </p>
                        <p className="text-xs text-primary-600 dark:text-primary-400 mt-1">
                          Tap to change file
                        </p>
                      </>
                    ) : (
                      <>
                        <Download className="text-neutral-400 mb-2" size={24} />
                        <p className="font-bold text-neutral-900 dark:text-white text-sm mb-1">
                          {uploadFormat === "CAS" ? "Choose CAS PDF File" : "Choose CSV File"}
                        </p>
                        <p className="text-xs text-neutral-400 text-center">
                          Click to browse or drag &amp; drop
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {uploadFormat === "CAS" && (
                <div className="relative">
                  <Input
                    label="PDF Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password set on CAMS portal"
                    required
                    className="dark:bg-black/20 dark:border-white/10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-[34px] text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 cursor-pointer">
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              )}

              <Button
                type="submit"
                isLoading={uploading}
                className="w-full py-3.5 text-base font-bold shadow-lg shadow-primary-500/20"
                variant="primary">
                {uploading ? "Analyzing & Importing..." : "Import Portfolio"}
              </Button>

              <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 px-3.5 py-2.5">
                <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                  Need help uploading CAS?
                </p>
                <div className="mt-1 flex items-center gap-3 text-xs">
                  <a
                    href="https://wa.me/919158110065"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline">
                    WhatsApp Support
                  </a>
                  <span className="text-neutral-300 dark:text-neutral-600">|</span>
                  <a
                    href="mailto:arthaviapp@gmail.com"
                    className="text-blue-600 dark:text-blue-400 font-bold hover:underline">
                    Email Support
                  </a>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-neutral-400 pt-2 border-t border-neutral-100 dark:border-white/5">
                <ShieldCheck size={14} className="text-emerald-500" />
                <span>Zero spam. We never sell your financial data.</span>
              </div>
            </form>
          </Card>
        </div>
      </div>

      {/* Inline Manual Add Modal */}
      {showManualModal && (
        <AddTransactionModal
          isOpen={showManualModal}
          onClose={() => setShowManualModal(false)}
          onSuccess={handleManualSuccess}
          initialTab="MANUAL"
        />
      )}
    </div>
  );
}
