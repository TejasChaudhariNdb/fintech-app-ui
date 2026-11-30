"use client";

import { useEffect } from "react";
import { ThemeProvider, useTheme } from "next-themes";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { analytics } from "@/lib/analytics";
import { ProfileProvider } from "@/context/ProfileContext";
import { isChunkLoadError, reloadOnceForNewBuild } from "@/lib/chunkReload";
import { FCM_SW_URL } from "@/lib/serviceWorker";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    analytics.init();
    // Installed for everyone (not only after notification permission) so "Share → Arthavi" works
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register(FCM_SW_URL).catch(() => {});
    }

    // BUG-069: a deploy removes the old build's files. Reload once to load the new build, whether
    // the failure arrives as an error event or as a rejected promise (dynamic imports).
    const handleChunkError = (e: ErrorEvent) => {
      if (isChunkLoadError(e?.error) || isChunkLoadError(e?.message)) {
        reloadOnceForNewBuild();
      }
    };
    const handleChunkRejection = (e: PromiseRejectionEvent) => {
      if (isChunkLoadError(e?.reason)) {
        reloadOnceForNewBuild();
      }
    };
    window.addEventListener("error", handleChunkError);
    window.addEventListener("unhandledrejection", handleChunkRejection);
    return () => {
      window.removeEventListener("error", handleChunkError);
      window.removeEventListener("unhandledrejection", handleChunkRejection);
    };
  }, []);

  // Replace with your actual Google Client ID
  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "YOUR_GOOGLE_CLIENT_ID";

  return (
    <GoogleOAuthProvider clientId={clientId}>
      <ProfileProvider>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <ThemeColorSync />
          {children}
        </ThemeProvider>
      </ProfileProvider>
    </GoogleOAuthProvider>
  );
}


// When the user picks a theme in-app that differs from the device, point every theme-color
// meta (light + dark media variants) at the chosen background so the status bar matches.
function ThemeColorSync() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    if (!resolvedTheme) return;
    const color = resolvedTheme === "light" ? "#f9fafb" : "#0b0e14";
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((m) => m.setAttribute("content", color));
  }, [resolvedTheme]);
  return null;
}
