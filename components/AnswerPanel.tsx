"use client";

import { Volume2, X } from "lucide-react";
import { useI18n } from "@/components/LanguageProvider";
import type { AnswerWidget, AskAnswer } from "@/lib/types";

export function AnswerPanel({
  transcript,
  answer,
  onDismiss,
  onSpeak,
}: {
  transcript: string;
  answer: AskAnswer;
  onDismiss: () => void;
  onSpeak: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="anim-fade-up w-full space-y-3 pb-2">
      <div className="rounded-2xl border border-[var(--mandi-border)] bg-white p-4 shadow-sm">
        <p className="text-xs uppercase tracking-wide text-[var(--mandi-muted)]">
          {t("question")}
        </p>
        <p className="mt-1 text-sm italic text-[var(--mandi-ink)]">
          &ldquo;{transcript}&rdquo;
        </p>
        <h2 className="mt-3 font-[family-name:var(--font-display)] text-xl text-[var(--mandi-green)]">
          {answer.title}
        </h2>
        <p className="mt-1 text-sm text-[var(--mandi-ink)]">{answer.spokenText}</p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onSpeak}
            className="btn-primary inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-sm"
          >
            <Volume2 className="h-4 w-4 text-white" />
            <span className="text-white">{t("hearAgain")}</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="btn-secondary inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-sm"
          >
            <X className="h-4 w-4" />
            {t("close")}
          </button>
        </div>
      </div>

      {answer.widgets.map((w, i) => (
        <WidgetCard key={`${w.type}-${i}`} widget={w} delay={i} />
      ))}
    </div>
  );
}

function WidgetCard({
  widget,
  delay,
}: {
  widget: AnswerWidget;
  delay: number;
}) {
  return (
    <div
      className="anim-fade-up rounded-2xl border border-[var(--mandi-border)] bg-white p-4 shadow-sm"
      style={{ animationDelay: `${Math.min(delay, 6) * 0.05}s` }}
    >
      {widget.type === "stats" ? <StatsWidget widget={widget} /> : null}
      {widget.type === "bars" ? <BarsWidget widget={widget} /> : null}
      {widget.type === "donut" ? <DonutWidget widget={widget} /> : null}
      {widget.type === "table" ? <TableWidget widget={widget} /> : null}
      {widget.type === "list" ? <ListWidget widget={widget} /> : null}
      {widget.type === "note" ? (
        <p className="text-sm text-[var(--mandi-muted)]">{widget.text}</p>
      ) : null}
    </div>
  );
}

function StatsWidget({
  widget,
}: {
  widget: Extract<AnswerWidget, { type: "stats" }>;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {widget.items.map((item) => (
        <div
          key={item.label}
          className="rounded-xl bg-[var(--mandi-chip)] px-3 py-3"
        >
          <p className="text-[10px] uppercase tracking-wide text-[var(--mandi-muted)]">
            {item.label}
          </p>
          <p className="mt-1 text-lg font-bold text-[var(--mandi-ink)]">
            {formatValue(item.value, item.format, item.unit)}
          </p>
        </div>
      ))}
    </div>
  );
}

function BarsWidget({
  widget,
}: {
  widget: Extract<AnswerWidget, { type: "bars" }>;
}) {
  const max = Math.max(...widget.items.map((i) => i.value), 1);
  return (
    <div>
      {widget.title ? (
        <h3 className="mb-3 text-sm font-bold text-[var(--mandi-ink)]">
          {widget.title}
        </h3>
      ) : null}
      {widget.items.length === 0 ? (
        <p className="text-sm text-[var(--mandi-muted)]">No data</p>
      ) : (
        <ul className="space-y-3">
          {widget.items.map((item) => (
            <li key={item.label}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium capitalize">{item.label}</span>
                <span className="font-semibold">
                  {formatValue(item.value, item.format, item.unit)}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-[var(--mandi-chip)]">
                <div
                  className="h-full rounded-full bg-[var(--mandi-green)] transition-all duration-700"
                  style={{ width: `${Math.max((item.value / max) * 100, 4)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DonutWidget({
  widget,
}: {
  widget: Extract<AnswerWidget, { type: "donut" }>;
}) {
  const total = widget.items.reduce((a, b) => a + Math.max(b.value, 0), 0) || 1;
  const colors = widget.items.map((i, idx) => i.color || ["#246334", "#b8860b", "#9f1d14", "#3d4a38"][idx % 4]);
  let angle = 0;
  const segments = widget.items.map((item, idx) => {
    const portion = Math.max(item.value, 0) / total;
    const start = angle;
    angle += portion * 360;
    return { ...item, start, end: angle, color: colors[idx] };
  });

  const gradient = segments
    .map((s) => `${s.color} ${s.start}deg ${s.end}deg`)
    .join(", ");

  return (
    <div>
      {widget.title ? (
        <h3 className="mb-3 text-sm font-bold text-[var(--mandi-ink)]">
          {widget.title}
        </h3>
      ) : null}
      <div className="flex items-center gap-4">
        <div
          className="relative h-28 w-28 shrink-0 rounded-full"
          style={{
            background:
              total === 0
                ? "var(--mandi-chip)"
                : `conic-gradient(${gradient})`,
          }}
        >
          <div className="absolute inset-[22%] rounded-full bg-white" />
        </div>
        <ul className="space-y-2 text-sm">
          {widget.items.map((item, idx) => (
            <li key={item.label} className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: colors[idx] }}
              />
              <span className="text-[var(--mandi-muted)]">{item.label}</span>
              <span className="font-semibold">₹{fmt(item.value)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function TableWidget({
  widget,
}: {
  widget: Extract<AnswerWidget, { type: "table" }>;
}) {
  return (
    <div>
      {widget.title ? (
        <h3 className="mb-3 text-sm font-bold text-[var(--mandi-ink)]">
          {widget.title}
        </h3>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--mandi-border)] text-[var(--mandi-muted)]">
              {widget.columns.map((c) => (
                <th key={c} className="pb-2 pr-2 font-semibold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {widget.rows.map((row, i) => (
              <tr key={i} className="border-b border-[var(--mandi-border)]/60">
                {row.map((cell, j) => (
                  <td key={j} className="py-2 pr-2 capitalize">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ListWidget({
  widget,
}: {
  widget: Extract<AnswerWidget, { type: "list" }>;
}) {
  return (
    <div>
      {widget.title ? (
        <h3 className="mb-3 text-sm font-bold text-[var(--mandi-ink)]">
          {widget.title}
        </h3>
      ) : null}
      <ul className="divide-y divide-[var(--mandi-border)]">
        {widget.items.map((item) => (
          <li
            key={item.title}
            className="flex items-center justify-between gap-2 py-2 text-sm"
          >
            <div>
              <p className="font-semibold">{item.title}</p>
              {item.subtitle ? (
                <p className="text-xs text-[var(--mandi-muted)]">{item.subtitle}</p>
              ) : null}
            </div>
            {item.value ? (
              <span className="font-bold text-[var(--mandi-ink)]">{item.value}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function formatValue(
  value: number,
  format?: "inr" | "number",
  unit?: string
) {
  if (format === "inr") return `₹${fmt(value)}`;
  const n = fmt(value);
  return unit ? `${n} ${unit}` : n;
}

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-IN");
}
