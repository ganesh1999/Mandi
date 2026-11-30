import { NextRequest, NextResponse } from "next/server";
import {
  classifyAsk,
  classifyAskFallback,
  executeAsk,
  looksLikeQuestion,
} from "@/lib/ask";
import { isLanguageCode } from "@/lib/i18n";
import { listInventory } from "@/lib/inventory";
import { buyers, vendors } from "@/lib/mongodb";
import {
  parseTranscript,
  parseTranscriptFallback,
} from "@/lib/parse-transaction";
import type { LanguageCode } from "@/lib/types";

/**
 * Single Speak entrypoint:
 * - questions → structured ask answer (widgets + TTS)
 * - commands → parsed batch for confirm/save
 * LLM never writes Mongo queries; TypeScript does fixed ops.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const transcript = String(body.transcript || "").trim();
    const username = String(body.username || "")
      .trim()
      .toLowerCase();

    if (!transcript) {
      return NextResponse.json({ error: "transcript required" }, { status: 400 });
    }
    if (!username) {
      return NextResponse.json({ error: "username required" }, { status: 400 });
    }

    let knownBuyers: string[] = [];
    let knownCommodities: string[] = [];
    let language: LanguageCode = isLanguageCode(body.language)
      ? body.language
      : "en";

    try {
      const vendor = await (await vendors()).findOne({ username });
      knownCommodities = vendor?.commodities || [];
      if (vendor?.language && isLanguageCode(vendor.language)) {
        language = vendor.language;
      }
      const buyerDocs = await (await buyers())
        .find({ username })
        .project({ name: 1 })
        .toArray();
      knownBuyers = buyerDocs.map((b) => b.name);
      if (!knownCommodities.length) {
        const inv = await listInventory(username);
        knownCommodities = inv.map((i) => i.commodity);
      }
    } catch {
      /* ignore */
    }

    const askMode = looksLikeQuestion(transcript);

    if (askMode) {
      let plan;
      try {
        if (process.env.OPENAI_API_KEY) {
          plan = await classifyAsk(transcript, knownCommodities, knownBuyers);
        } else {
          plan = classifyAskFallback(transcript);
        }
      } catch {
        plan = classifyAskFallback(transcript);
      }

      const answer = await executeAsk(username, plan, language);
      return NextResponse.json({
        mode: "ask",
        transcript,
        answer,
        language,
      });
    }

    let inventorySummary: { commodity: string; quantity: number; unit: string }[] =
      [];
    try {
      inventorySummary = (await listInventory(username)).map((i) => ({
        commodity: i.commodity,
        quantity: i.quantity,
        unit: i.unit,
      }));
    } catch {
      /* ignore */
    }

    let parsed;
    try {
      if (process.env.OPENAI_API_KEY) {
        parsed = await parseTranscript(
          transcript,
          knownBuyers,
          knownCommodities,
          inventorySummary,
          language
        );
      } else {
        parsed = parseTranscriptFallback(transcript);
      }
    } catch {
      parsed = parseTranscriptFallback(transcript);
    }

    if (
      (!parsed.entries.length ||
        parsed.entries.every((e) => e.intent === "unknown")) &&
      /kitna|kitne|hisab|pending|beche|becha|stock|how much|summary|sold/i.test(
        transcript
      )
    ) {
      const plan = classifyAskFallback(transcript);
      const answer = await executeAsk(username, plan, language);
      return NextResponse.json({ mode: "ask", transcript, answer, language });
    }

    if (!parsed.entries.length) {
      return NextResponse.json(
        { error: "Could not understand. Speak a sale or ask a question." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      mode: "command",
      transcript,
      parsed,
      language,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Handle failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
