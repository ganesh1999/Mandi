import { LANGUAGE_NAME } from "./i18n";
import { getOpenAI } from "./openai";
import { resolveCommodity } from "./commodities";
import type {
  LanguageCode,
  ParsedBatch,
  ParsedSale,
  PaymentStatus,
  TransactionItem,
} from "./types";

/** OpenAI strict JSON schema — LLM owns multilingual extraction */
const PARSE_JSON_SCHEMA = {
  name: "mandi_parse_batch",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["entries", "confirmationText", "confidence"],
    properties: {
      entries: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "intent",
            "buyerName",
            "items",
            "totalAmount",
            "paymentStatus",
            "amountPaid",
            "missingFields",
            "confirmationText",
            "confidence",
          ],
          properties: {
            intent: {
              type: "string",
              enum: ["sale", "payment", "restock", "unknown"],
            },
            buyerName: { type: ["string", "null"] },
            items: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: [
                  "commodity",
                  "quantity",
                  "unit",
                  "unitPrice",
                  "lineTotal",
                  "pricePending",
                ],
                properties: {
                  commodity: { type: "string" },
                  quantity: { type: "number" },
                  unit: { type: "string" },
                  unitPrice: { type: ["number", "null"] },
                  lineTotal: { type: ["number", "null"] },
                  pricePending: { type: "boolean" },
                },
              },
            },
            totalAmount: { type: ["number", "null"] },
            paymentStatus: {
              type: "string",
              enum: ["paid", "pending", "partial"],
            },
            amountPaid: { type: ["number", "null"] },
            missingFields: {
              type: "array",
              items: { type: "string" },
            },
            confirmationText: { type: "string" },
            confidence: {
              type: "string",
              enum: ["high", "medium", "low"],
            },
          },
        },
      },
      confirmationText: { type: "string" },
      confidence: {
        type: "string",
        enum: ["high", "medium", "low"],
      },
    },
  },
} as const;

function buildSystem(replyLanguage: LanguageCode) {
  const langName = LANGUAGE_NAME[replyLanguage];
  return `You are MANDI, a bookkeeping + inventory parser for Indian wholesale vendors.
Vendors dictate in Hindi, Marathi, Gujarati, Kannada, Telugu, Tamil, English, Hinglish, or mixed — including romanized speech (e.g. "prathameshalaa", "paac kg").

Your job: convert ONE transcript into structured JSON. You understand meaning across languages; do NOT rely on English-only keywords.

Core rules:
- Always return "entries" (one entry per sale, payment, or restock). Never merge different buyers.
- intent: sale | payment | restock | unknown (lowercase only)
- Restock / stock-in (no buyer): buyerName=null, items with commodity/qty/unit
- Sales: extract buyerName whenever a person is the recipient/customer of goods — in ANY language or case form
- Buyer names often appear with case/dative endings or particles. Strip grammar endings and return the PERSON name only:
  examples: prathameshalaa→Prathamesh, गणेशला→गणेश, Ramesh ko→Ramesh, Suresh ne→Suresh, Name sathi→Name
- Prefer matching knownBuyers when the spoken name is clearly the same person (ignore minor spelling)
- Commodities: map aliases to canonical English keys (seb/apple→apple, kela→banana, aam→mango, doodh→milk, genda→marigold, gulaab→rose, gajar→carrot). Prefer knownCommodities / inventory names when matching.
- Spoken numbers (paac/paanch=5, pannaas/pannas=50, das=10, etc.) → Arabic numerals
- Units: milk→liter; fruits/veg→kg unless peti/crate/box/bunch said
- Sale: lineTotal = quantity * unitPrice when both known; totalAmount = sum of lineTotals
- Missing price → unitPrice/lineTotal null, pricePending true, missingFields includes "unitPrice"
- Missing buyer on sale/payment → missingFields includes "buyerName"
- paymentStatus: paid | pending | partial. Global "all paid" → all sales paid
- Pure payment: intent=payment, amountPaid set, items=[]
- confirmationText (batch + each entry): short TTS summary in ${langName}
- confidence: high|medium|low

Return ONLY JSON matching the schema.`;
}

export async function parseTranscript(
  transcript: string,
  knownBuyers: string[] = [],
  knownCommodities: string[] = [],
  inventorySummary: { commodity: string; quantity: number; unit: string }[] = [],
  replyLanguage: LanguageCode = "en"
): Promise<ParsedBatch> {
  const openai = getOpenAI();

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0,
    response_format: {
      type: "json_schema",
      json_schema: PARSE_JSON_SCHEMA,
    },
    messages: [
      { role: "system", content: buildSystem(replyLanguage) },
      {
        role: "user",
        content: JSON.stringify({
          transcript,
          replyLanguage: LANGUAGE_NAME[replyLanguage],
          knownBuyers,
          knownCommodities,
          inventory: inventorySummary,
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
  const intentRaw = String(data.intent || "")
    .trim()
    .toLowerCase();
  const intent =
    intentRaw === "sale" ||
    intentRaw === "payment" ||
    intentRaw === "restock" ||
    intentRaw === "unknown"
      ? (intentRaw as ParsedSale["intent"])
      : Array.isArray(data.items) && (data.items as unknown[]).length
        ? data.buyerName
          ? "sale"
          : "restock"
        : data.amountPaid != null || data.buyerName
          ? "payment"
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

  const buyerRaw =
    data.buyerName === null || data.buyerName === undefined
      ? ""
      : String(data.buyerName).trim();
  const buyerName =
    !buyerRaw || /^null$/i.test(buyerRaw) || buyerRaw === "-"
      ? null
      : capitalizeName(buyerRaw);

  const missingFields = Array.isArray(data.missingFields)
    ? data.missingFields.map(String)
    : [];
  if (
    (intent === "sale" || intent === "payment") &&
    !buyerName &&
    !missingFields.includes("buyerName")
  ) {
    missingFields.push("buyerName");
  }

  return {
    intent,
    buyerName,
    items,
    totalAmount,
    paymentStatus,
    amountPaid,
    missingFields,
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

/** Minimal offline parse when OPENAI_API_KEY is missing — not language-complete */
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
      confidence: "low",
    };

    return {
      entries: [entry],
      confirmationText: entry.confirmationText,
      confidence: "low",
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
      confidence: "low",
    };
  }

  return {
    entries,
    confirmationText:
      entries.map((e) => e.confirmationText.replace(/ Confirm karein\?$/, "")).join(" ") +
      " Confirm karein?",
    confidence: "low",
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
  const buyerName = buyerMatch?.[1] ? capitalizeName(buyerMatch[1]) : null;

  const isPayment =
    /de diya|payment|jama|paid|diya hai/.test(text) &&
    /ne\b/.test(text) &&
    !/ko\b/.test(text);

  if (isPayment) {
    const amt = Number(text.match(/₹?\s*(\d+)/)?.[1] || 0);
    return {
      intent: "payment",
      buyerName,
      items: [],
      totalAmount: amt,
      paymentStatus: "partial",
      amountPaid: amt,
      missingFields: buyerName ? [] : ["buyerName"],
      confirmationText: `${buyerName || "Buyer"} se ₹${amt} mile. Confirm karein?`,
      confidence: "low",
    };
  }

  const lineTotal = unitPrice !== null && quantity ? quantity * unitPrice : null;
  const missing: string[] = [];
  if (!buyerName) missing.push("buyerName");
  if (unitPrice === null) missing.push("unitPrice");

  const paymentStatus: PaymentStatus = forcePaid ? "paid" : "pending";

  return {
    intent: "sale",
    buyerName,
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
    confirmationText: `${buyerName || "Buyer"} — ${quantity} ${unit} ${commodity}${
      unitPrice ? ` @ ₹${unitPrice}` : " (price pending)"
    }${lineTotal ? ` = ₹${lineTotal}` : ""}. Confirm karein?`,
    confidence: "low",
  };
}

function capitalizeName(s: string) {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
