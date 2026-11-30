"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Loader2, Sparkles, UserRound } from "lucide-react";
import { useI18n } from "@/components/LanguageProvider";
import { isLanguageCode } from "@/lib/i18n";
import { getUsername, setLanguage, setUsername } from "@/lib/session";
import type { LanguageCode } from "@/lib/types";

export default function EntryPage() {
  const router = useRouter();
  const { t, setLang } = useI18n();
  const [username, setUser] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const existing = getUsername();
    if (existing) {
      router.replace("/home");
      return;
    }
    setChecking(false);
  }, [router]);

  async function continueAs(name: string) {
    const clean = name.trim().toLowerCase().replace(/\s+/g, "");
    if (!clean) {
      setError(t("usernameRequired"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/vendor?username=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");

      setUsername(clean);
      if (data.vendor?.language && isLanguageCode(data.vendor.language)) {
        const lang = data.vendor.language as LanguageCode;
        setLanguage(lang);
        setLang(lang);
      }

      if (!data.vendor) {
        router.push("/onboard");
      } else {
        router.push("/home");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("somethingWrong"));
    } finally {
      setLoading(false);
    }
  }

  async function loadDemo() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "demo" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Seed failed");
      setUsername("demo");
      setLanguage("hi");
      setLang("hi");
      router.push("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("demoFailed"));
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <div className="mandi-phone items-center justify-center text-[var(--mandi-muted)]">
        <Loader2 className="anim-spin h-6 w-6 text-[var(--mandi-green)]" />
      </div>
    );
  }

  return (
    <div className="mandi-phone mandi-phone-scroll justify-center px-5 py-10">
      <div className="anim-fade-up mb-10">
        <p className="font-[family-name:var(--font-display)] text-5xl tracking-tight text-[var(--mandi-green)]">
          MANDI
        </p>
        <p className="mt-2 text-sm font-semibold leading-snug text-[var(--mandi-ink)]">
          {t("tagline")}
        </p>
        <p className="mt-3 text-lg leading-snug text-[var(--mandi-ink)]">
          {t("loginHero")}
        </p>
        <p className="mt-2 text-sm text-[var(--mandi-muted)]">
          {t("loginSub")}
        </p>
      </div>

      <label className="anim-fade-up anim-delay-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--mandi-muted)]">
        <UserRound className="h-4 w-4" />
        {t("username")}
      </label>
      <input
        value={username}
        onChange={(e) => setUser(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && continueAs(username)}
        placeholder="e.g. suresh_patil"
        className="anim-fade-up anim-delay-1 mt-2 h-14 w-full rounded-2xl border border-[var(--mandi-border)] bg-white px-4 text-lg outline-none ring-[var(--mandi-green)] focus:ring-2"
        autoCapitalize="none"
        autoCorrect="off"
      />

      {error ? (
        <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        disabled={loading}
        onClick={() => continueAs(username)}
        className="btn-primary anim-fade-up anim-delay-2 mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg"
      >
        {loading ? (
          <Loader2 className="anim-spin h-5 w-5 text-white" />
        ) : (
          <>
            <span className="text-white">{t("start")}</span>
            <ArrowRight className="h-5 w-5 text-white" />
          </>
        )}
      </button>

      <button
        type="button"
        disabled={loading}
        onClick={loadDemo}
        className="btn-secondary anim-fade-up anim-delay-3 mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl"
      >
        <Sparkles className="h-4 w-4" />
        {t("loadDemo")}
      </button>
    </div>
  );
}
