"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  Loader2,
  Package,
  RefreshCw,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/components/LanguageProvider";
import { getUsername } from "@/lib/session";
import type { DashboardSummary } from "@/lib/types";

export default function DashboardPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [username, setU] = useState<string | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const u = getUsername();
    if (!u) {
      router.replace("/");
      return;
    }
    setU(u);
  }, [router]);

  const load = useCallback(async (u: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/dashboard?username=${encodeURIComponent(u)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setSummary(data.summary);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (username) void load(username);
  }, [username, load]);

  if (!username) return null;

  const maxCommodity = Math.max(
    ...(summary?.commodityBreakdown.map((c) => c.amount) || [1]),
    1
  );

  return (
    <AppShell username={username}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl text-[var(--mandi-green)]">
            {t("todayTitle")}
          </h1>
          <p className="text-sm text-[var(--mandi-muted)]">
            {summary?.date || "—"} · {summary?.transactionCount || 0} {t("entries")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => username && load(username)}
          className="btn-secondary inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "anim-spin" : ""}`} />
          {t("refresh")}
        </button>
      </div>

      {loading && !summary ? (
        <div className="flex items-center gap-2 py-8 text-[var(--mandi-muted)]">
          <Loader2 className="anim-spin h-5 w-5" />
          {t("loading")}
        </div>
      ) : null}
      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}

      {summary ? (
        <div className="space-y-4 pb-2">
          <div className="grid grid-cols-2 gap-3">
            <BigStat label={t("totalSales")} value={summary.totalSales} accent Icon={Package} />
            <BigStat label={t("collected")} value={summary.totalCollected} Icon={Banknote} />
            <BigStat label={t("pendingAll")} value={summary.totalPending} Icon={Wallet} />
            <BigStat
              label={t("netToday")}
              value={summary.totalCollected}
              sub={t("cashReceived")}
              Icon={Banknote}
            />
          </div>

          <section className="anim-fade-up rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[var(--mandi-border)]">
            <h2 className="inline-flex items-center gap-2 font-bold">
              <Package className="h-4 w-4 text-[var(--mandi-green)]" />
              {t("commodityWise")}
            </h2>
            {summary.commodityBreakdown.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--mandi-muted)]">
                {t("noSalesYet")}
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {summary.commodityBreakdown.map((c) => (
                  <li key={c.commodity}>
                    <div className="flex justify-between text-sm">
                      <span className="font-medium capitalize">{c.commodity}</span>
                      <span>
                        {c.quantity} · ₹{c.amount.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--mandi-chip)]">
                      <div
                        className="h-full rounded-full bg-[var(--mandi-amber)] transition-all duration-500"
                        style={{ width: `${(c.amount / maxCommodity) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="anim-fade-up anim-delay-1 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[var(--mandi-border)]">
            <h2 className="inline-flex items-center gap-2 font-bold">
              <Users className="h-4 w-4 text-[var(--mandi-green)]" />
              {t("buyerOutstanding")}
            </h2>
            {summary.buyerOutstanding.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--mandi-muted)]">{t("allClear")}</p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--mandi-border)]">
                {summary.buyerOutstanding.map((b) => (
                  <li
                    key={b.buyerName}
                    className="flex items-center justify-between py-2 text-sm"
                  >
                    <span className="font-medium">{b.buyerName}</span>
                    <span className="font-bold text-[var(--mandi-danger)]">
                      ₹{b.outstanding.toLocaleString("en-IN")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="anim-fade-up anim-delay-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[var(--mandi-border)]">
            <h2 className="font-bold">{t("recent")}</h2>
            <ul className="mt-3 space-y-3">
              {summary.recentTransactions.map((tx, i) => (
                <li
                  key={String(tx._id || i)}
                  className="rounded-xl bg-[var(--mandi-chip)] p-3 text-sm"
                >
                  <div className="flex justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      {tx.type === "payment" ? (
                        <Wallet className="h-3.5 w-3.5 text-[var(--mandi-green)]" />
                      ) : (
                        <Package className="h-3.5 w-3.5 text-[var(--mandi-green)]" />
                      )}
                      {tx.type === "payment" ? "Payment" : "Sale"} · {tx.buyerName}
                    </span>
                    <span className="font-bold">
                      ₹{(tx.totalAmount || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--mandi-muted)]">
                    {tx.rawTranscript}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}
    </AppShell>
  );
}

function BigStat({
  label,
  value,
  accent,
  sub,
  Icon,
}: {
  label: string;
  value: number;
  accent?: boolean;
  sub?: string;
  Icon: typeof Package;
}) {
  return (
    <div
      className={`anim-fade-up rounded-2xl p-4 shadow-sm ring-1 ${
        accent
          ? "bg-[var(--mandi-green)] text-white ring-transparent"
          : "bg-white text-[var(--mandi-ink)] ring-[var(--mandi-border)]"
      }`}
    >
      <Icon
        className={`mb-1 h-4 w-4 ${accent ? "text-white" : "text-[var(--mandi-green)]"}`}
      />
      <p
        className={`text-xs uppercase tracking-wide ${
          accent ? "text-white/80" : "text-[var(--mandi-muted)]"
        }`}
      >
        {label}
      </p>
      <p className={`mt-1 text-xl font-bold ${accent ? "text-white" : ""}`}>
        ₹{value.toLocaleString("en-IN")}
      </p>
      {sub ? (
        <p className={`text-xs ${accent ? "text-white/70" : "text-[var(--mandi-muted)]"}`}>
          {sub}
        </p>
      ) : null}
    </div>
  );
}
