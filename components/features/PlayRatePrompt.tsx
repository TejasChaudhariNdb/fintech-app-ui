"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { analytics } from "@/lib/analytics";

const PLAY_URL = "https://play.google.com/store/apps/details?id=com.arthavi.app.twa";
const STATE_KEY = "play_rate_prompt"; // "done" | ISO date of the last "Maybe later"
const LATER_DAYS = 30;
const DAYS_KEY = "android_active_days"; // distinct local dates the Android app was opened
const MIN_ACTIVE_DAYS = 3;
const DELAY_MS = 10000; // don't interrupt the user as the app opens

// The Android app (TWA) opens with referrer android-app://<package> and utm_source=android_app.
// Remember it for this session only: localStorage is shared with plain Chrome on the same phone.
function isAndroidApp(): boolean {
  try {
    if (
      document.referrer.startsWith("android-app://com.arthavi.app.twa") ||
      new URLSearchParams(window.location.search).get("utm_source") === "android_app"
    ) {
      sessionStorage.setItem("is_android_app", "1");
    }
    return sessionStorage.getItem("is_android_app") === "1";
  } catch {
    return false;
  }
}

function canAsk(): boolean {
  try {
    const state = localStorage.getItem(STATE_KEY);
    if (!state) return true;
    if (state === "done") return false;
    return Date.now() - new Date(state).getTime() > LATER_DAYS * 86400000;
  } catch {
    return false;
  }
}

// Record today as an Android app day; return how many distinct days the app has been used
function countActiveDays(): number {
  try {
    const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
    const days: string[] = JSON.parse(localStorage.getItem(DAYS_KEY) || "[]");
    if (!days.includes(today)) days.push(today);
    const recent = days.slice(-MIN_ACTIVE_DAYS);
    localStorage.setItem(DAYS_KEY, JSON.stringify(recent));
    return recent.length;
  } catch {
    return 0;
  }
}

function remember(value: string) {
  try {
    localStorage.setItem(STATE_KEY, value);
  } catch {}
}

/** Asks Android app users for a Play Store rating once they have used the app on 3 different days. */
export default function PlayRatePrompt() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!isAndroidApp() || countActiveDays() < MIN_ACTIVE_DAYS || !canAsk()) return;
    const timer = setTimeout(() => {
      setOpen(true);
      analytics.track({ name: "play_rate_prompt", properties: { action: "shown" } });
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const later = () => {
    remember(new Date().toISOString());
    analytics.track({ name: "play_rate_prompt", properties: { action: "later" } });
    setOpen(false);
  };

  const rate = () => {
    remember("done");
    analytics.track({ name: "play_rate_prompt", properties: { action: "rate" } });
    setOpen(false);
    window.open(PLAY_URL, "_blank", "noopener");
  };

  return (
    <Modal isOpen={open} onClose={later} title="Enjoying Arthavi?">
      <div className="flex flex-col items-center text-center gap-4 pb-2">
        <div className="flex gap-1 text-amber-400" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} className="h-7 w-7 fill-current" />
          ))}
        </div>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          A quick rating on the Play Store helps other families find Arthavi.
        </p>
        <div className="flex w-full flex-col gap-2">
          <Button onClick={rate} className="w-full">
            Rate on Play Store
          </Button>
          <Button variant="ghost" onClick={later} className="w-full">
            Maybe later
          </Button>
        </div>
      </div>
    </Modal>
  );
}
