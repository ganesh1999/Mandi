"use client";

import {
  AlertTriangle,
  Check,
  Package,
  RotateCcw,
  User,
  Warehouse,
  Wallet,
  X,
} from "lucide-react";
import { useI18n } from "@/components/LanguageProvider";
import type { ParsedBatch, ParsedSale } from "@/lib/types";

export function ConfirmCard({
  transcript,
  batch,
  saving,
  onConfirm,
  onRetry,
  onDismiss,
}: {
  transcript: string;
  batch: ParsedBatch;
  saving?: boolean;
  onConfirm: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const { t } = useI18n();
  const entries = batch.entries;
  const savable = entries.filter(isSavableEntry);
  const canSave = savable.length > 0;
  const blocked = entries.filter((e) => !isSavableEntry(e));

  return (
    <div className="anim-fade-up w-full rounded-2xl border border-[var(--mandi-border)] bg-[var(--mandi-surface)] p-4 shadow-sm">
      <p className="text-xs uppercase tracking-wide text-[var(--mandi-muted)]">
        {t("youSaid")}
      </p>
      <p className="mt-1 text-sm italic text-[var(--mandi-ink)]">
        &ldquo;{transcript}&rdquo;
      </p>

      <div className="mt-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--mandi-muted)]">
          {entries.length}{" "}
          {entries.length === 1 ? t("entry") : t("entries")}
        </p>
        {entries.map((entry, i) => (
          <EntryBlock
            key={`${entry.intent}-${entry.buyerName}-${i}`}
            index={i + 1}
            entry={entry}
          />
        ))}
      </div>

      <p className="mt-3 text-sm font-medium text-[var(--mandi-green)]">
        {batch.confirmationText}
      </p>

      {!canSave ? (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {blocked.some((e) => !e.buyerName && e.intent !== "restock")
            ? `${t("missing")}: ${t("buyer")}`
            : t("askUnknownSpoken")}
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onRetry}
          className="btn-secondary inline-flex h-12 items-center justify-center gap-1.5 rounded-xl"
        >
          <RotateCcw className="h-4 w-4" />
          {t("retry")}
        </button>
        <button
          type="button"
          disabled={saving || !canSave}
          onClick={onConfirm}
          className="btn-primary inline-flex h-12 items-center justify-center gap-1.5 rounded-xl"
        >
          <Check className="h-4 w-4 text-white" />
          <span className="text-white">
            {saving ? t("saving") : t("saveYes", { n: savable.length })}
          </span>
        </button>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="mt-2 inline-flex w-full items-center justify-center gap-1 py-2 text-sm text-[var(--mandi-muted)]"
      >
        <X className="h-3.5 w-3.5" />
        {t("cancel")}
      </button>
    </div>
  );
}

function isSavableEntry(e: ParsedSale) {
  if (e.intent === "unknown") return false;
  if (e.intent === "restock") return e.items.length > 0;
  // Sale/payment need a buyer name
  return Boolean(e.buyerName?.trim()) && (e.intent === "sale" || e.intent === "payment");
}

function EntryBlock({ index, entry }: { index: number; entry: ParsedSale }) {
  const { t } = useI18n();
  const intentLabel =
    entry.intent === "payment"
      ? t("paymentType")
      : entry.intent === "restock"
        ? t("restock")
        : t("sale");

  return (
    <div className="anim-fade-up space-y-2 rounded-xl bg-[var(--mandi-chip)] p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-[var(--mandi-muted)]">#{index}</p>
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--mandi-ink)]">
          {entry.intent === "payment" ? (
            <Wallet className="h-3 w-3 text-[var(--mandi-green)]" />
          ) : entry.intent === "restock" ? (
            <Warehouse className="h-3 w-3 text-[var(--mandi-green)]" />
          ) : (
            <Package className="h-3 w-3 text-[var(--mandi-green)]" />
          )}
          {intentLabel}
        </span>
      </div>

      {entry.intent === "restock" ? (
        entry.items.map((item, i) => (
          <div key={i}>
            <Row
              icon={<Warehouse className="h-3.5 w-3.5" />}
              label={t("addStock")}
              value={`+${item.quantity} ${item.unit} ${item.commodity}`}
            />
          </div>
        ))
      ) : entry.intent === "payment" ? (
        <>
          <Row
            icon={<User className="h-3.5 w-3.5" />}
            label={t("buyer")}
            value={entry.buyerName || "—"}
          />
          <Row
            icon={<Wallet className="h-3.5 w-3.5" />}
            label={t("amount")}
            value={formatInr(entry.amountPaid ?? entry.totalAmount)}
          />
        </>
      ) : (
        <>
          <Row
            icon={<User className="h-3.5 w-3.5" />}
            label={t("buyer")}
            value={entry.buyerName || "—"}
          />
          {entry.items.map((item, i) => (
            <div
              key={i}
              className="border-t border-[var(--mandi-border)] pt-2 first:border-0 first:pt-0"
            >
              <Row
                icon={<Package className="h-3.5 w-3.5" />}
                label={t("item")}
                value={`${item.quantity} ${item.unit} ${item.commodity}`}
              />
              <Row
                label={t("rate")}
                value={
                  item.unitPrice != null
                    ? `₹${item.unitPrice}/${item.unit}`
                    : t("pendingLabel")
                }
              />
            </div>
          ))}
          <Row label={t("total")} value={formatInr(entry.totalAmount)} />
          <Row label={t("payment")} value={entry.paymentStatus} />
        </>
      )}

      {entry.missingFields.length ? (
        <p className="inline-flex items-center gap-1 text-xs text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5" />
          {t("missing")}: {entry.missingFields.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

function Row({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="inline-flex items-center gap-1 text-[var(--mandi-muted)]">
        {icon}
        {label}
      </span>
      <span className="font-semibold capitalize text-[var(--mandi-ink)]">
        {value}
      </span>
    </div>
  );
}

function formatInr(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return `₹${n.toLocaleString("en-IN")}`;
}
