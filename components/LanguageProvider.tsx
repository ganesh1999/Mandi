"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { SPEECH_LOCALE, t as translate } from "@/lib/i18n";
import {
  clearLanguage,
  getLanguage,
  getUsername,
  setLanguage as persistLanguage,
} from "@/lib/session";
import type { LanguageCode } from "@/lib/types";

type LanguageContextValue = {
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  speechLocale: string;
  refreshFromVendor: () => Promise<void>;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>("en");
  const [ready, setReady] = useState(false);

  const setLang = useCallback((next: LanguageCode) => {
    persistLanguage(next);
    setLangState(next);
  }, []);

  const refreshFromVendor = useCallback(async () => {
    const username = getUsername();
    if (!username) return;
    try {
      const res = await fetch(
        `/api/vendor?username=${encodeURIComponent(username)}`
      );
      const data = await res.json();
      if (res.ok && data.vendor?.language) {
        setLang(data.vendor.language as LanguageCode);
      }
    } catch {
      /* ignore */
    }
  }, [setLang]);

  useEffect(() => {
    setLangState(getLanguage());
    setReady(true);
    void refreshFromVendor();
  }, [refreshFromVendor]);

  useEffect(() => {
    // When profile switches away, language is cleared with username by callers if needed
    const onStorage = (e: StorageEvent) => {
      if (e.key === "mandi_language" && e.newValue) {
        setLangState(getLanguage());
      }
      if (e.key === "mandi_username" && !e.newValue) {
        clearLanguage();
        setLangState("en");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => translate(lang, key, vars),
      speechLocale: SPEECH_LOCALE[lang],
      refreshFromVendor,
    }),
    [lang, setLang, refreshFromVendor]
  );

  return (
    <LanguageContext.Provider value={value}>
      <div className={ready ? undefined : "opacity-0"}>{children}</div>
    </LanguageContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useI18n must be used within LanguageProvider");
  }
  return ctx;
}
