"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { DEFAULT_THEME, THEME_STORAGE_KEY, isThemeId, type ThemeId } from "@/lib/themes";

// The current theme lives in <html data-theme>, set before the first paint by
// public/theme-init.js. This hook reads it from there, so every component
// (the Theme menu, the toaster) agrees without a context provider.

function readTheme(): ThemeId {
  const value = document.documentElement.getAttribute("data-theme");
  return isThemeId(value) ? value : DEFAULT_THEME;
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** Applies a theme and saves it for the next visit. */
export function applyTheme(theme: ThemeId) {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage blocked: the theme still applies until the page is reloaded.
  }
}

export function useTheme(): [ThemeId, (theme: ThemeId) => void] {
  // Server render and hydration use the default; React then re-renders with
  // the real value, so there's no hydration mismatch.
  const theme = useSyncExternalStore<ThemeId>(subscribe, readTheme, () => DEFAULT_THEME);

  // Keep open tabs in sync: another tab's change arrives as a storage event.
  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === THEME_STORAGE_KEY && isThemeId(e.newValue)) {
        document.documentElement.setAttribute("data-theme", e.newValue);
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return [theme, useCallback((t: ThemeId) => applyTheme(t), [])];
}
