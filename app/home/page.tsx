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
  Mic,
  Square,
  TrendingUp,
} from "lucide-react";
import { AnswerPanel } from "@/components/AnswerPanel";
import { AppShell } from "@/components/AppShell";
import { ConfirmCard } from "@/components/ConfirmCard";
import { useI18n } from "@/components/LanguageProvider";
import { getUsername } from "@/lib/session";
import { speakText } from "@/lib/speak";
import type { AskAnswer, DashboardSummary, ParsedBatch } from "@/lib/types";

type ListenMode = "idle" | "caps" | "mic";

export default function HomePage() {
  const router = useRouter();
  const { t, lang, refreshFromVendor } = useI18n();
  const [username, setU] = useState<string | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [batch, setBatch] = useState<ParsedBatch | null>(null);
  const [answer, setAnswer] = useState<AskAnswer | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [dictationText, setDictationText] = useState("");
  const [listenMode, setListenMode] = useState<ListenMode>("idle");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const listenModeRef = useRef<ListenMode>("idle");
  const finishingRef = useRef(false);

  const setMode = useCallback((mode: ListenMode) => {
    listenModeRef.current = mode;
    setListenMode(mode);
  }, []);

  useEffect(() => {
    const u = getUsername();
    if (!u) {
      router.replace("/");
      return;
    }
    setU(u);
    void refreshFromVendor();
  }, [router, refreshFromVendor]);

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

  const clearDictation = useCallback(() => {
    setDictationText("");
    if (textareaRef.current) textareaRef.current.value = "";
  }, []);

  const focusHiddenField = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const len = el.value.length;
    el.setSelectionRange(len, len);
  }, []);

  const handleTranscript = useCallback(
    async (text: string) => {
      if (!username) return;
      setTranscript(text);
      setBatch(null);
      setAnswer(null);
      setParsing(true);
      try {
        const res = await fetch("/api/voice/handle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: text, username, language: lang }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed");

        if (data.mode === "ask") {
          setAnswer(data.answer);
          speakText(data.answer?.spokenText || "", lang);
        } else {
          setBatch(data.parsed);
          speakText(data.parsed?.confirmationText || "", lang);
        }
      } catch (e) {
        setToast(e instanceof Error ? e.message : t("somethingWrong"));
      } finally {
        setParsing(false);
      }
    },
    [username, lang, t]
  );

  const finishListening = useCallback(() => {
    if (finishingRef.current) return;
    finishingRef.current = true;

    const raw = (textareaRef.current?.value || "").trim();
    setMode("idle");
    clearDictation();

    if (raw) {
      void handleTranscript(raw);
    }

    window.setTimeout(() => {
      finishingRef.current = false;
    }, 200);
  }, [clearDictation, handleTranscript, setMode]);

  const startListening = useCallback(
    (mode: "caps" | "mic") => {
      if (finishingRef.current) return;
      if (listenModeRef.current !== "idle") return;
      clearDictation();
      setMode(mode);
      requestAnimationFrame(() => focusHiddenField());
    },
    [clearDictation, focusHiddenField, setMode]
  );

  const showComposer = !batch && !answer && !parsing;
  const listening = listenMode !== "idle";

  useEffect(() => {
    if (!showComposer) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.code !== "CapsLock" && e.key !== "CapsLock") return;
      if (e.repeat) return;
      if (listenModeRef.current === "mic") return;
      startListening("caps");
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.code !== "CapsLock" && e.key !== "CapsLock") return;
      if (listenModeRef.current !== "caps") return;
      finishListening();
    }

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [showComposer, startListening, finishListening]);

  useEffect(() => {
    if (!listening || !showComposer) return;
    const id = window.setInterval(() => {
      if (document.activeElement !== textareaRef.current) {
        focusHiddenField();
      }
    }, 400);
    return () => window.clearInterval(id);
  }, [listening, showComposer, focusHiddenField]);

  function toggleMicFallback() {
    if (listenModeRef.current === "mic") {
      finishListening();
      return;
    }
    if (listenModeRef.current === "caps") return;
    startListening("mic");
  }

  async function confirmSave() {
    if (!username || !batch?.entries.length || !transcript) return;
    const savable = batch.entries.filter((e) => {
      if (e.intent === "unknown") return false;
      if (e.intent === "restock") return e.items.length > 0;
      return Boolean(e.buyerName?.trim()) && (e.intent === "sale" || e.intent === "payment");
    });
    if (!savable.length) return;

    setSaving(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          rawTranscript: transcript,
          transactions: savable.map((entry) => ({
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
      if (!res.ok) throw new Error(data.error || t("saveFailed"));

      const total = savable
        .filter((e) => e.intent !== "restock")
        .reduce(
          (sum, e) => sum + Number(e.totalAmount || e.amountPaid || 0),
          0
        );
      const warnings: string[] = Array.isArray(data.warnings) ? data.warnings : [];
      const msg = `${data.count || batch.entries.length} · ₹${total.toLocaleString("en-IN")}`;
      const spoken = warnings.length ? `${msg}. ${warnings.join(". ")}` : msg;
      setToast(warnings.length ? `${msg} · ${warnings[0]}` : msg);
      speakText(spoken, lang);
      setTranscript(null);
      setBatch(null);
      clearDictation();
      await loadSummary(username);
    } catch (e) {
      setToast(e instanceof Error ? e.message : t("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  function resetAll() {
    setTranscript(null);
    setBatch(null);
    setAnswer(null);
    setMode("idle");
    clearDictation();
  }

  if (!username) return null;

  return (
    <AppShell username={username}>
      <div className="mb-4 grid grid-cols-3 gap-2">
        <Stat label={t("sales")} value={summary?.totalSales} Icon={TrendingUp} className="anim-fade-up" />
        <Stat label={t("cashIn")} value={summary?.totalCollected} Icon={Banknote} className="anim-fade-up anim-delay-1" />
        <Stat label={t("pending")} value={summary?.totalPending} Icon={Clock3} className="anim-fade-up anim-delay-2" />
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-2">
        {showComposer ? (
          <div className="anim-fade-up w-full space-y-4">
            <textarea
              ref={textareaRef}
              value={dictationText}
              onChange={(e) => setDictationText(e.target.value)}
              aria-hidden="true"
              tabIndex={-1}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0"
            />

            <div className="text-center">
              <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-[var(--mandi-ink)]">
                {t("speakTitle")}
              </h1>
            </div>

            <div className="rounded-2xl border-2 border-dashed border-[var(--mandi-green)] bg-[var(--mandi-chip)] px-4 py-4 text-center">
              <Keyboard className="mx-auto h-8 w-8 text-[var(--mandi-green)]" />
              <p className="mt-2 font-[family-name:var(--font-display)] text-lg font-bold text-[var(--mandi-ink)]">
                {t("capsHintTitle")}
              </p>
              <p className="mt-1 text-sm text-[var(--mandi-muted)]">
                {t("capsHintBody")}
              </p>
            </div>

            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={toggleMicFallback}
                aria-label={listening ? "Stop" : "Start"}
                className={`relative flex h-36 w-36 items-center justify-center rounded-full shadow-lg transition active:scale-95 ${
                  listening
                    ? "bg-[var(--mandi-danger)] anim-pulse-soft"
                    : "bg-[var(--mandi-green)] hover:brightness-110"
                }`}
              >
                {listening ? (
                  <Square className="h-10 w-10 text-white" fill="currentColor" />
                ) : (
                  <Mic className="h-12 w-12 text-white" strokeWidth={2.25} />
                )}
              </button>

              <p className="max-w-xs text-center text-sm font-medium text-[var(--mandi-muted)]">
                {listenMode === "caps"
                  ? t("listeningCaps")
                  : listenMode === "mic"
                    ? t("listeningMic")
                    : t("micFallbackHint")}
              </p>

              {listening && dictationText.trim() ? (
                <p className="line-clamp-3 w-full rounded-xl bg-white/80 px-3 py-2 text-center text-sm italic text-[var(--mandi-ink)] ring-1 ring-[var(--mandi-border)]">
                  “{dictationText.trim()}”
                </p>
              ) : null}
            </div>

            <div className="rounded-2xl bg-white px-3 py-2 text-xs text-[var(--mandi-muted)] ring-1 ring-[var(--mandi-border)]">
              <p className="inline-flex items-center gap-1 font-semibold text-[var(--mandi-ink)]">
                <MessageCircleQuestion className="h-3.5 w-3.5" />
                {t("examples")}
              </p>
              <p className="mt-1">{t("exampleSale")}</p>
              <p>{t("exampleAsk")}</p>
            </div>
          </div>
        ) : null}

        {parsing ? (
          <div className="anim-fade-in flex flex-col items-center gap-3 py-10 text-[var(--mandi-muted)]">
            <Loader2 className="anim-spin h-8 w-8 text-[var(--mandi-green)]" />
            <p className="anim-pulse-soft text-sm font-medium">{t("thinking")}</p>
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
            onDismiss={resetAll}
            onSpeak={() => speakText(answer.spokenText, lang)}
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
            {t("ok")}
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
