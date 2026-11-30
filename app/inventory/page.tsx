"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Warehouse,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/components/LanguageProvider";
import { defaultUnitFor, resolveCommodity } from "@/lib/commodities";
import { getUsername } from "@/lib/session";
import type { InventoryItem } from "@/lib/types";

export default function InventoryPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [username, setU] = useState<string | null>(null);
  const [rows, setRows] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commodity, setCommodity] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("kg");
  const [saving, setSaving] = useState(false);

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
      const res = await fetch(`/api/inventory?username=${encodeURIComponent(u)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setRows(data.inventory || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (username) void load(username);
  }, [username, load]);

  async function addOrSetStock() {
    if (!username) return;
    const c = resolveCommodity(commodity);
    if (!c || c === "unknown") {
      setError("Commodity likhiye");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          commodity: c,
          quantity: Number(quantity) || 0,
          unit: unit || defaultUnitFor(c),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setCommodity("");
      setQuantity("");
      await load(username);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function bump(row: InventoryItem, delta: number) {
    if (!username) return;
    setSaving(true);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          commodity: row.commodity,
          mode: "adjust",
          delta,
          unit: row.unit,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      await load(username);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  if (!username) return null;

  return (
    <AppShell username={username}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="inline-flex items-center gap-2 font-[family-name:var(--font-display)] text-2xl text-[var(--mandi-green)]">
            <Warehouse className="h-6 w-6" />
            {t("stockTitle")}
          </h1>
          <p className="text-sm text-[var(--mandi-muted)]">
            {t("stockSubtitle")}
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

      <div className="anim-fade-up rounded-2xl border border-[var(--mandi-border)] bg-white p-3 shadow-sm">
        <p className="mb-2 text-sm font-semibold text-[var(--mandi-muted)]">
          {t("addSetStock")}
        </p>
        <div className="flex flex-col gap-2">
          <input
            value={commodity}
            onChange={(e) => {
              setCommodity(e.target.value);
              const c = resolveCommodity(e.target.value);
              if (c && c !== "unknown") setUnit(defaultUnitFor(c));
            }}
            placeholder={t("commodityPlaceholder")}
            className="h-11 rounded-xl border border-[var(--mandi-border)] px-3"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              step="any"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder={t("qty")}
              className="h-11 w-full rounded-xl border border-[var(--mandi-border)] px-3"
            />
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="h-11 rounded-xl border border-[var(--mandi-border)] bg-white px-2 text-sm"
            >
              <option value="kg">kg</option>
              <option value="liter">liter</option>
              <option value="peti">peti</option>
              <option value="crate">crate</option>
              <option value="box">box</option>
              <option value="bunch">bunch</option>
              <option value="unit">unit</option>
            </select>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={addOrSetStock}
            className="btn-primary inline-flex h-11 items-center justify-center gap-2 rounded-xl"
          >
            <Plus className="h-4 w-4 text-white" />
            <span className="text-white">
              {saving ? t("saving") : t("saveStock")}
            </span>
          </button>
        </div>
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
        {rows.map((row, i) => (
          <li
            key={String(row._id || row.commodity)}
            className="anim-fade-up rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[var(--mandi-border)]"
            style={{ animationDelay: `${Math.min(i, 8) * 0.04}s` }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 font-bold capitalize">
                  <Package className="h-4 w-4 text-[var(--mandi-green)]" />
                  {row.commodity}
                </p>
                <p className="mt-1 text-sm text-[var(--mandi-muted)]">
                  {t("unit")}: {row.unit}
                </p>
              </div>
              <p className="text-xl font-bold text-[var(--mandi-ink)]">
                {Number(row.quantity).toLocaleString("en-IN")}
                <span className="ml-1 text-sm font-medium text-[var(--mandi-muted)]">
                  {row.unit}
                </span>
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => bump(row, -1)}
                className="btn-secondary h-10 rounded-xl text-sm"
              >
                −1
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => bump(row, 1)}
                className="btn-secondary h-10 rounded-xl text-sm"
              >
                +1
              </button>
            </div>
          </li>
        ))}
        {!loading && rows.length === 0 ? (
          <p className="anim-fade-in py-8 text-center text-sm text-[var(--mandi-muted)]">
            {t("stockEmpty")}
          </p>
        ) : null}
      </ul>
    </AppShell>
  );
}
