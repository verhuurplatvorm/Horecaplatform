"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Een aan/uit-keuze die per apparaat in localStorage wordt onthouden
 * (bv. zijbalk ingeklapt). Geeft null zolang er nog niets is gekozen,
 * zodat de aanroeper zelf een standaard kan bepalen.
 */
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function read(key: string): boolean | null {
  try {
    const v = localStorage.getItem(key);
    return v === null ? null : v === "1";
  } catch {
    return null;
  }
}

export function useStoredFlag(key: string): [boolean | null, (v: boolean) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const set = useCallback(
    (v: boolean) => {
      try {
        localStorage.setItem(key, v ? "1" : "0");
      } catch {}
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [value, set];
}
