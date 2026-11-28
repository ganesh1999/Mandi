"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Banknote,
  Check,
  Clock3,
  Keyboard,
  Loader2,
  MessageCircleQuestion,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { AnswerPanel } from "@/components/AnswerPanel";
import { AppShell } from "@/components/AppShell";
import { ConfirmCard } from "@/components/ConfirmCard";
import { getUsername } from "@/lib/session";
import type { AskAnswer, DashboardSummary, ParsedBatch } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const [username, setU] = useState<string | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [batch, setBatch] = useState<ParsedBatch | null>(null);
  const [answer, setAnswer] = useState<AskAnswer | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [dictationText, setDictationText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const u = getUsername();
    if (!u) {
      router.replace("/");
      return;
    }
    setU(u);
  }, [router]);

  const loadSummary = useCallback(async (u: string) => {
    try {
      const res = await fetch(`/api/dashboard?username=${encodeURIComponent(u)}`);
      const data = await res.json();
      if (res.ok) setSummary(data.summary);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (username) void loadSummary(username);
  }, [username, loadSummary]);

  useEffect(() => {
    if (!batch && !answer && !parsing) {
      textareaRef.current?.focus();
    }
  }, [batch, answer, parsing]);

  async function handleTranscript(text: string) {
    if (!username) return;
    setTranscript(text);
    setBatch(null);
    setAnswer(null);
    setParsing(true);
    try {
      const res = await fetch("/api/voice/handle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: text, username }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");

      if (data.mode === "ask") {
        setAnswer(data.answer);
        speak(data.answer?.spokenText || "");
      } else {
        setBatch(data.parsed);
        speak(data.parsed?.confirmationText || "");
      }
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Failed");
    } finally {
      setParsing(false);
    }
  }

  function submitDictation() {
    const text = dictationText.trim();
    if (!text) return;
    void handleTranscript(text);
  }

  async function confirmSave() {
    if (!username || !batch?.entries.length || !transcript) return;
    setSaving(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          rawTranscript: transcript,
          transactions: batch.entries.map((entry) => ({
            type:
              entry.intent === "payment"
                ? "payment"
                : entry.intent === "restock"
                  ? "restock"
                  : "sale",
            buyerName: entry.buyerName,
            items: entry.items,
            totalAmount: entry.totalAmount,
            amountPaid: entry.amountPaid,
            paymentStatus: entry.paymentStatus,
            confirmationText: entry.confirmationText,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");

      const total = batch.entries
        .filter((e) => e.intent !== "restock")
        .reduce(
          (sum, e) => sum + Number(e.totalAmount || e.amountPaid || 0),
          0
        );
      const warnings: string[] = Array.isArray(data.warnings) ? data.warnings : [];
      const msg = `${data.count || batch.entries.length} entries saved${
        total ? `. Total ₹${total.toLocaleString("en-IN")}` : ""
      }`;
      const spoken = warnings.length ? `${msg}. Dhyan: ${warnings.join(". ")}` : msg;
      setToast(warnings.length ? `${msg} · ${warnings[0]}` : msg);
      speak(spoken);
      setTranscript(null);
      setBatch(null);
      setDictationText("");
      await loadSummary(username);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  function resetAll() {
    setTranscript(null);
    setBatch(null);
    setAnswer(null);
  }

  if (!username) return null;

  const showComposer = !batch && !answer && !parsing;

  return (
    <AppShell username={username}>
      <div className="mb-4 grid grid-cols-3 gap-2">
        <Stat
          label="Sales"
          value={summary?.totalSales}
          Icon={TrendingUp}
          className="anim-fade-up"
        />
        <Stat
          label="Cash in"
          value={summary?.totalCollected}
          Icon={Banknote}
          className="anim-fade-up anim-delay-1"
        />
        <Stat
          label="Pending"
          value={summary?.totalPending}
          Icon={Clock3}
          className="anim-fade-up anim-delay-2"
        />
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-2">
        {showComposer ? (
          <div className="anim-fade-up w-full space-y-3">
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--mandi-green)] text-white shadow-md">
                <Keyboard className="h-7 w-7 text-white" strokeWidth={2.25} />
              </div>
              <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-[var(--mandi-ink)]">
                Bol ke likho / poochho
              </h1>
              <p className="mt-1 text-sm text-[var(--mandi-muted)]">
                Sale bhi, sawal bhi — Caps Lock se dictate
              </p>
            </div>

            <textarea
              ref={textareaRef}
              value={dictationText}
              onChange={(e) => setDictationText(e.target.value)}
              rows={5}
              autoFocus
              className="w-full resize-none rounded-2xl border border-[var(--mandi-border)] bg-white p-4 text-base leading-relaxed shadow-sm outline-none ring-[var(--mandi-green)] transition focus:ring-2"
              placeholder="Sale: Ganesh ko 5 kg sef...  ·  Sawal: Aaj ka hisab? Apple kitne beche?"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  submitDictation();
                }
              }}
            />

            <button
              type="button"
              disabled={!dictationText.trim()}
              onClick={submitDictation}
              className="btn-primary inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-base shadow-sm"
            >
              <Sparkles className="h-4 w-4 text-white" />
              <span className="text-white">Samjho</span>
            </button>

            <div className="rounded-2xl bg-[var(--mandi-chip)] px-3 py-2 text-xs text-[var(--mandi-muted)]">
              <p className="inline-flex items-center gap-1 font-semibold text-[var(--mandi-ink)]">
                <MessageCircleQuestion className="h-3.5 w-3.5" />
                Examples
              </p>
              <p className="mt-1">“Aaj ka kya hisab hai?”</p>
              <p>“Apple kitne beche?” · “Apple kise kise liya?”</p>
              <p>“Pending payment kitna hai?”</p>
            </div>
          </div>
        ) : null}

        {parsing ? (
          <div className="anim-fade-in flex flex-col items-center gap-3 py-10 text-[var(--mandi-muted)]">
            <Loader2 className="anim-spin h-8 w-8 text-[var(--mandi-green)]" />
            <p className="anim-pulse-soft text-sm font-medium">
              AI soch raha hai...
            </p>
          </div>
        ) : null}

        {batch && transcript ? (
          <ConfirmCard
            transcript={transcript}
            batch={batch}
            saving={saving}
            onConfirm={confirmSave}
            onRetry={resetAll}
            onDismiss={resetAll}
          />
        ) : null}

        {answer && transcript ? (
          <AnswerPanel
            transcript={transcript}
            answer={answer}
            onDismiss={() => {
              resetAll();
              setDictationText("");
            }}
            onSpeak={() => speak(answer.spokenText)}
          />
        ) : null}
      </div>

      {toast ? (
        <div className="anim-toast absolute bottom-3 left-1/2 z-30 flex w-[min(92%,22rem)] -translate-x-1/2 items-center justify-center gap-2 rounded-2xl bg-[var(--mandi-green-deep)] px-4 py-3 text-center text-sm text-white shadow-lg">
          <Check className="h-4 w-4 shrink-0 text-white" />
          <span className="text-white">{toast}</span>
          <button
            type="button"
            className="ml-1 underline text-white"
            onClick={() => setToast(null)}
          >
            OK
          </button>
        </div>
      ) : null}
    </AppShell>
  );
}

function Stat({
  label,
  value,
  Icon,
  className = "",
}: {
  label: string;
  value?: number;
  Icon: typeof TrendingUp;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl bg-white px-2 py-3 text-center shadow-sm ring-1 ring-[var(--mandi-border)] ${className}`}
    >
      <Icon className="mx-auto h-4 w-4 text-[var(--mandi-green)]" strokeWidth={2.25} />
      <p className="mt-1 text-[10px] uppercase tracking-wide text-[var(--mandi-muted)]">
        {label}
      </p>
      <p className="mt-0.5 text-sm font-bold text-[var(--mandi-ink)]">
        ₹{Number(value || 0).toLocaleString("en-IN")}
      </p>
    </div>
  );
}

function speak(text: string) {
  if (typeof window === "undefined" || !text || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "hi-IN";
  u.rate = 1;
  window.speechSynthesis.speak(u);
}
