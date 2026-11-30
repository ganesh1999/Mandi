"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Loader2, Package, Search, Wallet } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/components/LanguageProvider";
import { getUsername } from "@/lib/session";
import type { Transaction } from "@/lib/types";

export default function LedgerPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [username, setU] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const u = getUsername();
    if (!u) {
      router.replace("/");
      return;
    }
    setU(u);
  }, [router]);

  const load = useCallback(async (u: string, query: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ username: u, limit: "100" });
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/transactions?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setRows(data.transactions || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!username) return;
    const t = setTimeout(() => void load(username, q), 250);
    return () => clearTimeout(t);
  }, [username, q, load]);

  if (!username) return null;

  return (
    <AppShell username={username}>
      <h1 className="font-[family-name:var(--font-display)] text-2xl text-[var(--mandi-green)]">
        {t("ledgerTitle")}
      </h1>

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mandi-muted)]" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="h-12 w-full rounded-2xl border border-[var(--mandi-border)] bg-white py-2 pl-10 pr-4 outline-none transition focus:ring-2 focus:ring-[var(--mandi-green)]"
        />
      </div>

      {loading ? (
        <div className="mt-4 flex items-center gap-2 text-[var(--mandi-muted)]">
          <Loader2 className="anim-spin h-4 w-4" />
          {t("loading")}
        </div>
      ) : null}
      {error ? (
        <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <ul className="mt-4 space-y-3 pb-2">
        {rows.map((tx, i) => (
          <li
            key={String(tx._id || i)}
            className="anim-fade-up rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[var(--mandi-border)] transition hover:shadow-md"
            style={{ animationDelay: `${Math.min(i, 8) * 0.04}s` }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 font-bold">
                  {tx.type === "payment" ? (
                    <Wallet className="h-4 w-4 text-[var(--mandi-green)]" />
                  ) : (
                    <Package className="h-4 w-4 text-[var(--mandi-green)]" />
                  )}
                  {tx.type === "payment"
                    ? t("paymentType")
                    : tx.type === "restock"
                      ? t("restock")
                      : t("sale")}{" "}
                  · {tx.buyerName}
                </p>
                <p className="mt-0.5 text-xs text-[var(--mandi-muted)]">
                  {tx.createdAt
                    ? new Date(tx.createdAt).toLocaleString("en-IN")
                    : ""}
                  {tx.paymentStatus ? ` · ${tx.paymentStatus}` : ""}
                </p>
              </div>
              <p className="text-lg font-bold text-[var(--mandi-ink)]">
                ₹{(tx.totalAmount || 0).toLocaleString("en-IN")}
              </p>
            </div>
            {tx.items?.length ? (
              <ul className="mt-2 text-sm text-[var(--mandi-muted)]">
                {tx.items.map((item, j) => (
                  <li key={j} className="capitalize">
                    {item.quantity} {item.unit} {item.commodity}
                    {item.unitPrice != null ? ` @ ₹${item.unitPrice}` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            {tx.rawTranscript ? (
              <p className="mt-2 text-xs italic text-[var(--mandi-muted)]">
                &ldquo;{tx.rawTranscript}&rdquo;
              </p>
            ) : null}
          </li>
        ))}
        {!loading && rows.length === 0 ? (
          <p className="anim-fade-in py-8 text-center text-sm text-[var(--mandi-muted)]">
            {t("noTransactions")}
          </p>
        ) : null}
      </ul>
    </AppShell>
  );
}
