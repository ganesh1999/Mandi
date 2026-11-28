"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { defaultUnitFor, resolveCommodity } from "@/lib/commodities";
import { getUsername } from "@/lib/session";
import type { LanguageCode } from "@/lib/types";

const LANGS: { code: LanguageCode; label: string }[] = [
  { code: "hi", label: "Hindi / Hinglish" },
  { code: "mr", label: "Marathi" },
  { code: "gu", label: "Gujarati" },
  { code: "kn", label: "Kannada" },
  { code: "te", label: "Telugu" },
  { code: "ta", label: "Tamil" },
  { code: "en", label: "English" },
];

const DEFAULT_COMMODITIES = [
  "banana",
  "mango",
  "apple",
  "milk",
  "marigold",
  "rose",
];

type StockMap = Record<string, { quantity: string; unit: string }>;

export default function OnboardPage() {
  const router = useRouter();
  const [username, setU] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState<LanguageCode>("hi");
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [marketLocation, setMarketLocation] = useState("");
  const [commodities, setCommodities] = useState(DEFAULT_COMMODITIES);
  const [stocks, setStocks] = useState<StockMap>(() =>
    Object.fromEntries(
      DEFAULT_COMMODITIES.map((c) => [
        c,
        { quantity: "0", unit: defaultUnitFor(c) },
      ])
    )
  );
  const [customItem, setCustomItem] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const u = getUsername();
    if (!u) {
      router.replace("/");
      return;
    }
    setU(u);
  }, [router]);

  const selected = useMemo(
    () => commodities.map((c) => resolveCommodity(c)),
    [commodities]
  );

  function toggleCommodity(c: string) {
    const key = resolveCommodity(c);
    setCommodities((prev) => {
      if (prev.includes(key)) return prev.filter((x) => x !== key);
      return [...prev, key];
    });
    setStocks((prev) => {
      if (prev[key]) return prev;
      return {
        ...prev,
        [key]: { quantity: "0", unit: defaultUnitFor(key) },
      };
    });
  }

  function setStockQty(commodity: string, quantity: string) {
    setStocks((prev) => ({
      ...prev,
      [commodity]: {
        quantity,
        unit: prev[commodity]?.unit || defaultUnitFor(commodity),
      },
    }));
  }

  function setStockUnit(commodity: string, unit: string) {
    setStocks((prev) => ({
      ...prev,
      [commodity]: {
        quantity: prev[commodity]?.quantity || "0",
        unit,
      },
    }));
  }

  async function finish() {
    if (!username) return;
    if (!selected.length) {
      setError("Kam se kam 1 commodity chuniye");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const inventory = selected.map((c) => ({
        commodity: c,
        quantity: Number(stocks[c]?.quantity || 0),
        unit: stocks[c]?.unit || defaultUnitFor(c),
      }));

      const res = await fetch("/api/vendor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          name,
          businessName,
          marketLocation,
          language,
          commodities: selected,
          inventory,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      router.push("/home");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (!username) return null;

  return (
    <div className="mandi-phone mandi-phone-scroll px-5 py-8 pb-10">
      <p className="font-[family-name:var(--font-display)] text-3xl text-[var(--mandi-green)]">
        MANDI
      </p>
      <p className="mt-1 text-xs font-medium text-[var(--mandi-muted)]">
        Modern Agri-Network for Digital Invoicing
      </p>
      <p className="mt-2 text-sm text-[var(--mandi-muted)]">
        Welcome @{username} · Step {step + 1}/3
      </p>

      {step === 0 ? (
        <section className="mt-8">
          <h1 className="text-2xl font-bold">Kaunsi bhasha?</h1>
          <p className="mt-1 text-sm text-[var(--mandi-muted)]">
            Voice aur replies isi language mein
          </p>
          <div className="mt-5 grid gap-2">
            {LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLanguage(l.code)}
                className={`h-14 rounded-2xl border text-left px-4 font-semibold ${
                  language === l.code
                    ? "border-[var(--mandi-green)] bg-[var(--mandi-chip)]"
                    : "border-[var(--mandi-border)] bg-white"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setStep(1)}
            className="btn-primary mt-6 h-14 w-full rounded-2xl text-base"
          >
            <span className="text-white">Aage</span>
          </button>
        </section>
      ) : null}

      {step === 1 ? (
        <section className="mt-8 space-y-4">
          <h1 className="text-2xl font-bold">Aapka business</h1>
          <Field label="Aapka naam" value={name} onChange={setName} />
          <Field
            label="Dukan / business naam"
            value={businessName}
            onChange={setBusinessName}
          />
          <Field
            label="Mandi / market"
            value={marketLocation}
            onChange={setMarketLocation}
            placeholder="e.g. APMC Vashi"
          />
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStep(0)}
              className="btn-secondary h-14 flex-1 rounded-2xl"
            >
              Peeche
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="btn-primary h-14 flex-1 rounded-2xl"
            >
              <span className="text-white">Aage</span>
            </button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="mt-8 flex min-h-0 flex-1 flex-col">
          <h1 className="text-2xl font-bold">Stock kya hai?</h1>
          <p className="mt-1 text-sm text-[var(--mandi-muted)]">
            Commodity chuno aur abhi kitna stock hai woh likho
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {[...new Set([...DEFAULT_COMMODITIES, ...selected])].map((c) => {
              const on = selected.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCommodity(c)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold capitalize ${
                    on ? "bg-[var(--mandi-green)] text-white" : "btn-secondary"
                  }`}
                >
                  <span className={on ? "text-white" : undefined}>{c}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex gap-2">
            <input
              value={customItem}
              onChange={(e) => setCustomItem(e.target.value)}
              placeholder="Aur add karein (e.g. tomato)"
              className="h-12 flex-1 rounded-xl border border-[var(--mandi-border)] px-3"
            />
            <button
              type="button"
              onClick={() => {
                const v = resolveCommodity(customItem);
                if (!v || v === "unknown") return;
                toggleCommodity(v);
                setCustomItem("");
              }}
              className="h-12 rounded-xl bg-[var(--mandi-chip)] px-4 font-semibold"
            >
              Add
            </button>
          </div>

          <div className="mt-5 space-y-3 pb-28">
            {selected.map((c) => (
              <div
                key={c}
                className="rounded-2xl border border-[var(--mandi-border)] bg-white p-3"
              >
                <p className="mb-2 text-sm font-bold capitalize">{c}</p>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={stocks[c]?.quantity ?? "0"}
                    onChange={(e) => setStockQty(c, e.target.value)}
                    className="h-11 w-full rounded-xl border border-[var(--mandi-border)] px-3"
                    placeholder="Quantity"
                  />
                  <select
                    value={stocks[c]?.unit || defaultUnitFor(c)}
                    onChange={(e) => setStockUnit(c, e.target.value)}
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
              </div>
            ))}
          </div>

          {error ? (
            <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}

          <div className="sticky bottom-0 z-10 -mx-5 mt-auto border-t border-[var(--mandi-border)] bg-[var(--mandi-bg)]/95 px-5 py-3 backdrop-blur">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="btn-secondary h-14 flex-1 rounded-2xl"
              >
                Peeche
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={finish}
                className="btn-primary h-14 flex-1 rounded-2xl"
              >
                <span className="text-white">
                  {saving ? "Saving..." : "Bol pe jao"}
                </span>
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-[var(--mandi-muted)]">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 h-14 w-full rounded-2xl border border-[var(--mandi-border)] bg-white px-4 text-base outline-none focus:ring-2 focus:ring-[var(--mandi-green)]"
      />
    </label>
  );
}
