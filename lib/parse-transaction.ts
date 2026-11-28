import { getOpenAI } from "./openai";
import { resolveCommodity } from "./commodities";
import type { ParsedBatch, ParsedSale, PaymentStatus, TransactionItem } from "./types";

const SYSTEM = `You are MANDI (Modern Agri-Network for Digital Invoicing), a bookkeeping + inventory assistant for Indian wholesale fruit/flower/dairy vendors.
Vendors speak Hindi, Hinglish, Marathi, or mix English commodity names with local language.
A single transcript often contains MULTIPLE sales, payments, AND inventory restocks. Split each into its own entry.

Rules:
- Always return an "entries" array.
- intent values: sale | payment | restock | unknown
- One buyer sale = one sale entry. Never merge different buyers.
- Restock / stock-in phrases (no buyer): "inventory badhao", "stock badhao", "improve inventory", "add stock", "aur aa gaya", "naya maal", "sef 20 kg aur", "doodh 10 liter add" → intent=restock, buyerName=null, items=[{commodity, quantity, unit}]
- Commodity aliases MUST canonicalize:
  seb/sef/safarchand/safed chand/apple → apple
  kela/kele/banana → banana
  aam/mango → mango
  doodh/dudh/milk → milk
  genda/marigold → marigold
  gulaab/rose → rose
  gajar/carrot → carrot
- Prefer knownCommodities / inventoryCommodities names when matching aliases.
- Units: milk → liter; fruits veggies → kg unless peti/crate/box/bunch said
- Sale: compute lineTotal = quantity * unitPrice when both known
- If price missing: unitPrice/lineTotal null, pricePending true, missingFields includes unitPrice
- paymentStatus per sale: paid | pending | partial
- "payment sab kar diya" / "sab ne de diya" → all sale entries paid
- Pure payment: intent=payment, amountPaid set, items=[]
- Mixed example: "Ganesh ko 5 kg sef diya, aur inventory mein sef 20 kg aur add karo"
  → sale for Ganesh (apple 5kg) + restock (apple +20kg)
- confirmationText: short Hindi/Hinglish summary for TTS
- confidence: low if unclear

Return ONLY valid JSON matching the schema.`;

export async function parseTranscript(
  transcript: string,
  knownBuyers: string[] = [],
  knownCommodities: string[] = [],
  inventorySummary: { commodity: string; quantity: number; unit: string }[] = []
): Promise<ParsedBatch> {
  const openai = getOpenAI();

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM },
      {
        role: "user",
        content: JSON.stringify({
          transcript,
          knownBuyers,
          knownCommodities,
          inventory: inventorySummary,
          schema: {
            entries: [
              {
                intent: "sale | payment | restock | unknown",
                buyerName: "string|null",
                items: [
                  {
                    commodity: "string (canonical: apple|banana|mango|milk|...)",
                    quantity: "number",
                    unit: "string (kg|liter|peti|crate|box|bunch)",
                    unitPrice: "number|null",
                    lineTotal: "number|null",
                    pricePending: "boolean",
                  },
                ],
                totalAmount: "number|null",
                paymentStatus: "paid|pending|partial",
                amountPaid: "number|null",
                missingFields: ["string"],
                confirmationText: "string",
                confidence: "high|medium|low",
              },
            ],
            confirmationText: "string",
            confidence: "high|medium|low",
          },
        }),
      },
    ],
  });

  const raw = completion.choices[0]?.message?.content || "{}";
  return normalizeBatch(JSON.parse(raw));
}

function normalizeBatch(data: Record<string, unknown>): ParsedBatch {
  const entriesRaw = Array.isArray(data.entries)
    ? data.entries
    : data.intent || data.buyerName || data.items
      ? [data]
      : [];

  const entries = entriesRaw
    .map((row) => normalizeParsed(row as Record<string, unknown>))
    .filter(
      (e) =>
        e.intent === "restock" ||
        e.intent === "sale" ||
        e.intent === "payment" ||
        e.buyerName ||
        e.items.length
    );

  const confirmationText = String(
    data.confirmationText ||
      (entries.length
        ? entries.map((e) => e.confirmationText).join(" ")
        : "Samajh gaya. Confirm karein?")
  );

  const confidence =
    data.confidence === "high" ||
    data.confidence === "medium" ||
    data.confidence === "low"
      ? data.confidence
      : entries.some((e) => e.confidence === "low")
        ? "low"
        : entries.every((e) => e.confidence === "high")
          ? "high"
          : "medium";

  return { entries, confirmationText, confidence };
}

function normalizeParsed(data: Record<string, unknown>): ParsedSale {
  const intent =
    data.intent === "sale" ||
    data.intent === "payment" ||
    data.intent === "restock" ||
    data.intent === "unknown"
      ? data.intent
      : "unknown";

  const itemsRaw = Array.isArray(data.items) ? data.items : [];
  const items: TransactionItem[] = itemsRaw.map((item) => {
    const row = item as Record<string, unknown>;
    const quantity = Number(row.quantity) || 0;
    const unitPrice =
      row.unitPrice === null || row.unitPrice === undefined
        ? null
        : Number(row.unitPrice);
    const pricePending =
      intent === "restock"
        ? false
        : Boolean(row.pricePending) || unitPrice === null;
    const lineTotal =
      intent === "restock"
        ? null
        : row.lineTotal === null || row.lineTotal === undefined
          ? unitPrice !== null
            ? quantity * unitPrice
            : null
          : Number(row.lineTotal);

    return {
      commodity: resolveCommodity(String(row.commodity || "unknown")),
      quantity,
      unit: String(row.unit || "unit"),
      unitPrice: intent === "restock" ? null : unitPrice,
      lineTotal,
      pricePending,
    };
  });

  const paymentStatus = (
    ["paid", "pending", "partial"].includes(String(data.paymentStatus))
      ? data.paymentStatus
      : intent === "restock"
        ? "paid"
        : "pending"
  ) as PaymentStatus;

  let totalAmount =
    data.totalAmount === null || data.totalAmount === undefined
      ? null
      : Number(data.totalAmount);

  if (intent !== "restock" && totalAmount === null && items.length) {
    const sum = items.reduce((acc, i) => acc + (i.lineTotal ?? 0), 0);
    totalAmount = items.every((i) => i.lineTotal !== null) ? sum : null;
  }

  if (intent === "restock") totalAmount = 0;

  const amountPaid =
    data.amountPaid === null || data.amountPaid === undefined
      ? paymentStatus === "paid" && totalAmount !== null
        ? totalAmount
        : null
      : Number(data.amountPaid);

  return {
    intent,
    buyerName: data.buyerName ? String(data.buyerName) : null,
    items,
    totalAmount,
    paymentStatus,
    amountPaid,
    missingFields: Array.isArray(data.missingFields)
      ? data.missingFields.map(String)
      : [],
    confirmationText: String(
      data.confirmationText || "Samajh gaya. Confirm karein?"
    ),
    confidence:
      data.confidence === "high" ||
      data.confidence === "medium" ||
      data.confidence === "low"
        ? data.confidence
        : "medium",
  };
}

/** Offline fallback when OPENAI_API_KEY missing */
export function parseTranscriptFallback(transcript: string): ParsedBatch {
  const restockHit =
    /inventory|stock|badhao|improve|add\s+(karo|kar)|aur\s+aa|naya\s+maal/i.test(
      transcript
    );

  if (restockHit) {
    const qtyMatch = transcript.match(
      /(\d+)\s*(kg|liter|litre|peti|crate|box|bunch)?/i
    );
    let commodity = "item";
    const lower = transcript.toLowerCase();
    if (/seb|sef|apple|safarchand/.test(lower)) commodity = "apple";
    else if (/kela|banana/.test(lower)) commodity = "banana";
    else if (/aam|mango/.test(lower)) commodity = "mango";
    else if (/doodh|dudh|milk/.test(lower)) commodity = "milk";

    const quantity = Number(qtyMatch?.[1] || 0);
    const unit =
      qtyMatch?.[2]?.toLowerCase().replace("litre", "liter") ||
      (commodity === "milk" ? "liter" : "kg");

    const entry: ParsedSale = {
      intent: "restock",
      buyerName: null,
      items: [
        {
          commodity: resolveCommodity(commodity),
          quantity,
          unit,
          unitPrice: null,
          lineTotal: null,
          pricePending: false,
        },
      ],
      totalAmount: 0,
      paymentStatus: "paid",
      amountPaid: null,
      missingFields: quantity ? [] : ["quantity"],
      confirmationText: `Inventory: ${commodity} +${quantity} ${unit}. Confirm karein?`,
      confidence: "medium",
    };

    // Also try to pull sale chunks from same transcript
    const salePart = transcript
      .replace(/[^.]*(inventory|stock|badhao|improve)[^.]*\.?/gi, " ")
      .trim();
    const entries: ParsedSale[] = [entry];
    if (/ko\b/i.test(salePart)) {
      entries.push(...splitSalesFallback(salePart, false));
    }
    return {
      entries,
      confirmationText: entries.map((e) => e.confirmationText).join(" "),
      confidence: "medium",
    };
  }

  const allPaid =
    /payment sab|sab (ne )?kar diya|sab ne de|unhone payment|paid all|sab paid/i.test(
      transcript
    );
  const entries = splitSalesFallback(transcript, allPaid);
  if (!entries.length) {
    const single = parseSingleFallback(transcript, allPaid);
    return {
      entries: [single],
      confirmationText: single.confirmationText,
      confidence: single.confidence,
    };
  }

  return {
    entries,
    confirmationText:
      entries.map((e) => e.confirmationText.replace(/ Confirm karein\?$/, "")).join(" ") +
      " Confirm karein?",
    confidence: entries.some((e) => e.confidence === "low") ? "low" : "medium",
  };
}

function splitSalesFallback(transcript: string, allPaid: boolean): ParsedSale[] {
  const chunks = splitByBuyers(transcript);
  if (chunks.length <= 1) {
    const one = parseSingleFallback(transcript, allPaid);
    return one.intent === "unknown" && !one.buyerName ? [] : [one];
  }
  return chunks.map((chunk) => parseSingleFallback(chunk, allPaid));
}

function splitByBuyers(transcript: string): string[] {
  const pattern =
    /([A-Za-z\u0900-\u097F][A-Za-z\u0900-\u097F'’]*)\s+(ko|ne|ke)\b/gi;
  const matches = [...transcript.matchAll(pattern)];
  if (matches.length <= 1) return [transcript];

  const chunks: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index ?? 0;
    const end =
      i + 1 < matches.length
        ? (matches[i + 1].index ?? transcript.length)
        : transcript.length;
    const piece = transcript.slice(start, end).trim();
    if (piece) chunks.push(piece);
  }
  return chunks;
}

function parseSingleFallback(transcript: string, forcePaid = false): ParsedSale {
  const text = transcript.toLowerCase();
  const buyerMatch = text.match(/([a-zA-Z\u0900-\u097F]+)\s+(ko|ne|ke)\b/);
  const qtyMatch = text.match(
    /(\d+|paanch|panch|das|teen|do|ek)\s*(peti|crate|box|kg|bunch|liter|litre)?/
  );
  const priceMatch = text.match(
    /₹\s*(\d+)\s*\/?\s*(kg|peti|crate|box)?|(\d+)\s*(rupaye|rupees|rs|₹)\s*(peti|crate|box|kg)?/
  );

  const hindiNums: Record<string, number> = {
    ek: 1,
    do: 2,
    teen: 3,
    char: 4,
    paanch: 5,
    panch: 5,
    das: 10,
  };

  let commodity = "item";
  if (/kela|kele|banana/.test(text)) commodity = "banana";
  else if (/aam|mango/.test(text)) commodity = "mango";
  else if (/seb|sef|apple|safarchand/.test(text)) commodity = "apple";
  else if (/doodh|dudh|milk/.test(text)) commodity = "milk";
  else if (/genda|marigold/.test(text)) commodity = "marigold";
  else if (/gulaab|rose|roses/.test(text)) commodity = "rose";

  commodity = resolveCommodity(commodity);

  const qtyRaw = qtyMatch?.[1] || "";
  const quantity = hindiNums[qtyRaw] ?? (Number(qtyRaw) || 0);
  const unit =
    qtyMatch?.[2]?.replace("litre", "liter") ||
    (commodity === "milk" ? "liter" : "peti");
  const unitPrice = priceMatch
    ? Number(priceMatch[1] || priceMatch[3] || 0) || null
    : null;
  const isPayment =
    /de diya|payment|jama|paid|diya hai/.test(text) &&
    /ne\b/.test(text) &&
    !/ko\b/.test(text);

  if (isPayment) {
    const amt = Number(text.match(/₹?\s*(\d+)/)?.[1] || 0);
    return {
      intent: "payment",
      buyerName: buyerMatch?.[1] ? capitalize(buyerMatch[1]) : null,
      items: [],
      totalAmount: amt,
      paymentStatus: "partial",
      amountPaid: amt,
      missingFields: buyerMatch ? [] : ["buyerName"],
      confirmationText: `${capitalize(buyerMatch?.[1] || "Buyer")} se ₹${amt} mile. Confirm karein?`,
      confidence: "medium",
    };
  }

  const lineTotal = unitPrice !== null && quantity ? quantity * unitPrice : null;
  const missing: string[] = [];
  if (!buyerMatch) missing.push("buyerName");
  if (unitPrice === null) missing.push("unitPrice");

  const paymentStatus: PaymentStatus = forcePaid ? "paid" : "pending";

  return {
    intent: "sale",
    buyerName: buyerMatch?.[1] ? capitalize(buyerMatch[1]) : null,
    items: [
      {
        commodity,
        quantity,
        unit,
        unitPrice,
        lineTotal,
        pricePending: unitPrice === null,
      },
    ],
    totalAmount: lineTotal,
    paymentStatus,
    amountPaid: paymentStatus === "paid" ? lineTotal : null,
    missingFields: missing,
    confirmationText: `${capitalize(buyerMatch?.[1] || "Buyer")} — ${quantity} ${unit} ${commodity}${
      unitPrice ? ` @ ₹${unitPrice}` : " (price pending)"
    }${lineTotal ? ` = ₹${lineTotal}` : ""}. Confirm karein?`,
    confidence: missing.length ? "low" : "medium",
  };
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
