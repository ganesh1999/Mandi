"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Loader2, Sparkles, UserRound } from "lucide-react";
import { getUsername, setUsername } from "@/lib/session";

export default function EntryPage() {
  const router = useRouter();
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
      setError("Username likhiye");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/vendor?username=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");

      setUsername(clean);

      if (!data.vendor) {
        router.push("/onboard");
      } else {
        router.push("/home");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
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
      router.push("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Demo seed failed — check MongoDB URI");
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
          Modern Agri-Network for Digital Invoicing
        </p>
        <p className="mt-3 text-lg leading-snug text-[var(--mandi-ink)]">
          Awaaz se hisab. Auction ke beech, 10 second mein sale likho.
        </p>
        <p className="mt-2 text-sm text-[var(--mandi-muted)]">
          No password — sirf username. Data usi naam pe save hoga.
        </p>
      </div>

      <label className="anim-fade-up anim-delay-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--mandi-muted)]">
        <UserRound className="h-4 w-4" />
        Username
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
            <span className="text-white">Chalo shuru karein</span>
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
        Load demo data (@demo)
      </button>
    </div>
  );
}
