import { NextRequest, NextResponse } from "next/server";
import { listInventory } from "@/lib/inventory";
import { buyers, vendors } from "@/lib/mongodb";
import {
  parseTranscript,
  parseTranscriptFallback,
} from "@/lib/parse-transaction";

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

    let knownBuyers: string[] = [];
    let knownCommodities: string[] = [];
    let inventorySummary: { commodity: string; quantity: number; unit: string }[] =
      [];

    if (username) {
      try {
        const vendor = await (await vendors()).findOne({ username });
        knownCommodities = vendor?.commodities || [];
        const buyerDocs = await (await buyers())
          .find({ username })
          .project({ name: 1 })
          .toArray();
        knownBuyers = buyerDocs.map((b) => b.name);
        const inv = await listInventory(username);
        inventorySummary = inv.map((i) => ({
          commodity: i.commodity,
          quantity: i.quantity,
          unit: i.unit,
        }));
        if (!knownCommodities.length) {
          knownCommodities = inventorySummary.map((i) => i.commodity);
        }
      } catch {
        // DB optional for parse preview
      }
    }

    let parsed;
    try {
      if (process.env.OPENAI_API_KEY) {
        parsed = await parseTranscript(
          transcript,
          knownBuyers,
          knownCommodities,
          inventorySummary
        );
      } else {
        parsed = parseTranscriptFallback(transcript);
      }
    } catch {
      parsed = parseTranscriptFallback(transcript);
    }

    if (!parsed.entries.length) {
      return NextResponse.json(
        { error: "Koi sale/payment/stock samajh nahi aayi. Thoda clear boliye." },
        { status: 422 }
      );
    }

    return NextResponse.json({ parsed, transcript });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Parse failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
