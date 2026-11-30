import { getOpenAI } from "./openai";
import { resolveCommodity } from "./commodities";
import { istDayBounds } from "./date";
import { t } from "./i18n";
import { listInventory } from "./inventory";
import { buyers, transactions } from "./mongodb";
import type {
  AskAnswer,
  AskQueryType,
  AnswerWidget,
  LanguageCode,
  TransactionDoc,
} from "./types";

export type AskPlan = {
  queryType: AskQueryType;
  commodity: string | null;
  buyerName: string | null;
  period: "today" | "all";
};

const CLASSIFY_SYSTEM = `You classify vendor questions for MANDI bookkeeping (Hinglish/Hindi/English).
Return ONLY JSON. This is a QUESTION about existing data, not a sale/payment command.

queryType options:
- today_summary: aaj ka hisab, today's sales/cash overview
- commodity_sold: how much of a commodity was sold (needs commodity)
- commodity_by_buyer: which buyers bought how much of a commodity (needs commodity)
- pending_payments: total pending / udhaar / outstanding
- buyer_outstanding: one buyer's pending (needs buyerName)
- inventory_status: current stock / inventory of commodity or all
- unknown: cannot understand

Commodity aliases: seb/sef/safarchand→apple, kela→banana, aam→mango, doodh→milk.
period: today (default for sales questions) or all.`;

export async function classifyAsk(
  transcript: string,
  knownCommodities: string[] = [],
  knownBuyers: string[] = []
): Promise<AskPlan> {
  const openai = getOpenAI();
  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: CLASSIFY_SYSTEM },
      {
        role: "user",
        content: JSON.stringify({
          transcript,
          knownCommodities,
          knownBuyers,
          schema: {
            queryType:
              "today_summary|commodity_sold|commodity_by_buyer|pending_payments|buyer_outstanding|inventory_status|unknown",
            commodity: "string|null",
            buyerName: "string|null",
            period: "today|all",
          },
        }),
      },
    ],
  });

  const raw = JSON.parse(completion.choices[0]?.message?.content || "{}");
  return normalizePlan(raw);
}

export function classifyAskFallback(transcript: string): AskPlan {
  const t = transcript.toLowerCase();
  const commodity = detectCommodity(t);
  const buyerMatch = t.match(
    /([a-z\u0900-\u097F]+)\s+(ka|ki|ke)\s+(baaki|pending|udhaar|balance)/i
  );

  if (/inventory|stock|kitna\s+(maal|stock)|stock\s+mein/.test(t)) {
    return {
      queryType: "inventory_status",
      commodity,
      buyerName: null,
      period: "all",
    };
  }
  if (/kise\s+kise|kis\s+kis|buyer[s]?\s+(ne|ko)|kaun\s+.*khari/.test(t) && commodity) {
    return {
      queryType: "commodity_by_buyer",
      commodity,
      buyerName: null,
      period: /aaj|today/.test(t) ? "today" : "today",
    };
  }
  if (
    commodity &&
    (/kitne\s+beche|kitna\s+becha|sold|beche|becha|sale/.test(t) ||
      /kitne|kitna/.test(t))
  ) {
    return {
      queryType: "commodity_sold",
      commodity,
      buyerName: null,
      period: /sab|total|overall|all/.test(t) ? "all" : "today",
    };
  }
  if (/pending|udhaar|baaki|outstanding/.test(t)) {
    if (buyerMatch) {
      return {
        queryType: "buyer_outstanding",
        commodity: null,
        buyerName: capitalize(buyerMatch[1]),
        period: "all",
      };
    }
    return {
      queryType: "pending_payments",
      commodity: null,
      buyerName: null,
      period: "all",
    };
  }
  if (/aaj|today|hisab|summary|overview|kya\s+hua/.test(t)) {
    return {
      queryType: "today_summary",
      commodity: null,
      buyerName: null,
      period: "today",
    };
  }
  return {
    queryType: "unknown",
    commodity,
    buyerName: null,
    period: "today",
  };
}

/** Heuristic: is this a question (ask) vs a bookkeeping command? */
export function looksLikeQuestion(transcript: string): boolean {
  const t = transcript.toLowerCase().trim();

  // Explicit sale / restock / payment commands win over question heuristics.
  // e.g. "Aaj maine 5 kg apple beche... Nandan ko payment baad mein"
  if (looksLikeCommand(t)) return false;

  if (/[?]/.test(t)) return true;

  // Clear question shapes
  if (
    /\b(aaj ka (kya )?hisab|kya hisab|kitna (hai|baaki|pending)|kitne (beche|becha|liye)|kise kise|kaun kaun|batao|batana|dikhao|summary|overview)\b/i.test(
      t
    )
  ) {
    return true;
  }

  if (
    /^(kitna|kitne|kya|kaun|kise|pending|udhaar|baaki|stock|inventory|hisab|summary|batao|batana|dikhao|tell|how|what|who)\b/i.test(
      t
    )
  ) {
    return true;
  }

  // "Aaj ka ..." questions only — plain "Aaj maine..." is a command (handled above)
  if (/^aaj\b/.test(t) && /\b(hisab|kitna|kitne|kya|pending|summary)\b/.test(t)) {
    return true;
  }

  return false;
}

function looksLikeCommand(t: string): boolean {
  // Vendor narrating a sale they made
  if (
    /\b(maine|humne|maine aaj|aaj maine)\b/.test(t) &&
    /\b(beche|becha|bech[ei]|diya|diye|gaye|liya|liye|bik[ae]|sold)\b/.test(t)
  ) {
    return true;
  }

  // Buyer + sale/payment phrasing
  if (
    /\bko\b/.test(t) &&
    /\b(diya|diye|gaye|liya|liye|beche|becha|payment|udhaar|baad mein|hisaab se|hisab se)\b/.test(
      t
    )
  ) {
    // Exception: "X ka baaki kitna" / "X ko kitna dena"
    if (/\b(kitna|kitne|kya|batao)\b/.test(t) && !/\b\d+\b/.test(t)) {
      return false;
    }
    return true;
  }

  // Qty + rate sale pattern: "5 kg apple ... ₹10/kg"
  if (
    /\b\d+(\.\d+)?\s*(kg|liter|litre|peti|crate|box|bunch)\b/.test(t) &&
    /(₹|rs\.?|rupaye|\/\s*kg|hisaab se|hisab se)/i.test(t)
  ) {
    return true;
  }

  // Restock
  if (
    /\b(inventory|stock)\b/.test(t) &&
    /\b(badhao|add|improve|aur|plus|\+)\b/.test(t)
  ) {
    return true;
  }

  // Pure payment received
  if (/\bne\b/.test(t) && /\b(de diya|payment|jama|paid)\b/.test(t)) {
    return true;
  }

  return false;
}

export async function executeAsk(
  username: string,
  plan: AskPlan,
  lang: LanguageCode = "en"
): Promise<AskAnswer> {
  const commodity = plan.commodity ? resolveCommodity(plan.commodity) : null;

  switch (plan.queryType) {
    case "today_summary":
      return todaySummary(username, lang);
    case "commodity_sold":
      return commoditySold(username, commodity || "apple", plan.period, lang);
    case "commodity_by_buyer":
      return commodityByBuyer(username, commodity || "apple", plan.period, lang);
    case "pending_payments":
      return pendingPayments(username, lang);
    case "buyer_outstanding":
      return buyerOutstanding(username, plan.buyerName || "Buyer", lang);
    case "inventory_status":
      return inventoryStatus(username, commodity, lang);
    default:
      return {
        queryType: "unknown",
        title: t(lang, "askUnknownTitle"),
        spokenText: t(lang, "askUnknownSpoken"),
        widgets: [
          {
            type: "note",
            text: t(lang, "askUnknownHint"),
          },
        ],
      };
  }
}

async function todaySummary(
  username: string,
  lang: LanguageCode
): Promise<AskAnswer> {
  const { start, end, dateKey } = istDayBounds();
  const tx = (await (await transactions())
    .find({ username, createdAt: { $gte: start, $lte: end } })
    .toArray()) as TransactionDoc[];

  let totalSales = 0;
  let collected = 0;
  const commodityMap = new Map<string, { quantity: number; amount: number }>();

  for (const row of tx) {
    if (row.type === "sale") {
      totalSales += row.totalAmount || 0;
      if (row.paymentStatus === "paid") collected += row.totalAmount || 0;
      else if (row.paymentStatus === "partial") collected += row.amountPaid || 0;
      for (const item of row.items || []) {
        const prev = commodityMap.get(item.commodity) || { quantity: 0, amount: 0 };
        prev.quantity += item.quantity || 0;
        prev.amount += item.lineTotal || 0;
        commodityMap.set(item.commodity, prev);
      }
    } else if (row.type === "payment") {
      collected += row.amountPaid || row.totalAmount || 0;
    }
  }

  const buyerDocs = await (await buyers())
    .find({ username, outstandingBalance: { $gt: 0 } })
    .toArray();
  const pending = buyerDocs.reduce(
    (a, b) => a + Math.max(b.outstandingBalance || 0, 0),
    0
  );

  const bars = Array.from(commodityMap.entries())
    .map(([label, v]) => ({
      label,
      value: v.amount || v.quantity,
      format: (v.amount ? "inr" : "number") as "inr" | "number",
      unit: v.amount ? undefined : "qty",
    }))
    .sort((a, b) => b.value - a.value);

  const widgets: AnswerWidget[] = [
    {
      type: "stats",
      items: [
        { label: "Sales", value: totalSales, format: "inr" },
        { label: "Cash in", value: collected, format: "inr" },
        { label: "Pending", value: pending, format: "inr" },
        { label: "Entries", value: tx.length, format: "number" },
      ],
    },
    {
      type: "donut",
      title: "Cash vs pending",
      items: [
        { label: "Collected", value: collected, color: "#246334" },
        { label: "Pending", value: pending, color: "#b8860b" },
      ],
    },
  ];

  if (bars.length) {
    widgets.push({ type: "bars", title: "Commodity-wise sales", items: bars });
  }

  const spokenText = t(lang, "askTodaySpoken", {
    date: dateKey,
    sales: fmt(totalSales),
    cash: fmt(collected),
    pending: fmt(pending),
    count: tx.length,
  });

  return {
    queryType: "today_summary",
    title: `${t(lang, "todayTitle")} · ${dateKey}`,
    spokenText,
    widgets,
  };
}

async function commoditySold(
  username: string,
  commodity: string,
  period: "today" | "all",
  lang: LanguageCode
): Promise<AskAnswer> {
  const filter: Record<string, unknown> = { username, type: "sale" };
  if (period === "today") {
    const { start, end } = istDayBounds();
    filter.createdAt = { $gte: start, $lte: end };
  }
  const tx = (await (await transactions()).find(filter).toArray()) as TransactionDoc[];

  let qty = 0;
  let amount = 0;
  const unitCount = new Map<string, number>();

  for (const row of tx) {
    for (const item of row.items || []) {
      if (resolveCommodity(item.commodity) !== commodity) continue;
      qty += item.quantity || 0;
      amount += item.lineTotal || 0;
      unitCount.set(item.unit, (unitCount.get(item.unit) || 0) + (item.quantity || 0));
    }
  }

  const mainUnit =
    [...unitCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "kg";

  const spokenText = t(
    lang,
    period === "today" ? "askCommodityTodaySpoken" : "askCommodityAllSpoken",
    {
      commodity,
      qty,
      unit: mainUnit,
      amount: fmt(amount),
    }
  );

  return {
    queryType: "commodity_sold",
    title: `${capitalize(commodity)} · ${t(lang, "sales")}`,
    spokenText,
    widgets: [
      {
        type: "stats",
        items: [
          { label: "Quantity", value: qty, format: "number", unit: mainUnit },
          { label: "Amount", value: amount, format: "inr" },
        ],
      },
      {
        type: "bars",
        title: "By unit",
        items: [...unitCount.entries()].map(([label, value]) => ({
          label,
          value,
          format: "number" as const,
          unit: label,
        })),
      },
      {
        type: "note",
        text:
          qty === 0
            ? `Is period mein ${commodity} ki koi sale nahi mili.`
            : `${period === "today" ? "Aaj" : "Total"} ${commodity} movement.`,
      },
    ],
  };
}

async function commodityByBuyer(
  username: string,
  commodity: string,
  period: "today" | "all",
  lang: LanguageCode
): Promise<AskAnswer> {
  const filter: Record<string, unknown> = { username, type: "sale" };
  if (period === "today") {
    const { start, end } = istDayBounds();
    filter.createdAt = { $gte: start, $lte: end };
  }
  const tx = (await (await transactions()).find(filter).toArray()) as TransactionDoc[];

  const byBuyer = new Map<
    string,
    { quantity: number; amount: number; unit: string }
  >();

  for (const row of tx) {
    for (const item of row.items || []) {
      if (resolveCommodity(item.commodity) !== commodity) continue;
      const prev = byBuyer.get(row.buyerName) || {
        quantity: 0,
        amount: 0,
        unit: item.unit,
      };
      prev.quantity += item.quantity || 0;
      prev.amount += item.lineTotal || 0;
      prev.unit = item.unit || prev.unit;
      byBuyer.set(row.buyerName, prev);
    }
  }

  const rows = [...byBuyer.entries()]
    .map(([buyer, v]) => ({ buyer, ...v }))
    .sort((a, b) => b.quantity - a.quantity);

  const spoken =
    rows.length === 0
      ? t(lang, "askCommodityNoBuyers", { commodity })
      : t(lang, "askCommodityByBuyerSpoken", {
          commodity,
          list: rows
            .slice(0, 5)
            .map((r) => `${r.buyer} ${r.quantity} ${r.unit}`)
            .join(", "),
        });

  return {
    queryType: "commodity_by_buyer",
    title: `${capitalize(commodity)} · ${t(lang, "buyer")}`,
    spokenText: spoken,
    widgets: [
      {
        type: "bars",
        title: "Quantity by buyer",
        items: rows.map((r) => ({
          label: r.buyer,
          value: r.quantity,
          format: "number" as const,
          unit: r.unit,
        })),
      },
      {
        type: "table",
        title: "Detail",
        columns: ["Buyer", "Qty", "Amount"],
        rows: rows.map((r) => [
          r.buyer,
          `${r.quantity} ${r.unit}`,
          `₹${fmt(r.amount)}`,
        ]),
      },
    ],
  };
}

async function pendingPayments(
  username: string,
  lang: LanguageCode
): Promise<AskAnswer> {
  const docs = await (await buyers())
    .find({ username, outstandingBalance: { $gt: 0 } })
    .sort({ outstandingBalance: -1 })
    .toArray();
  const total = docs.reduce((a, b) => a + Math.max(b.outstandingBalance || 0, 0), 0);

  return {
    queryType: "pending_payments",
    title: t(lang, "pending"),
    spokenText:
      docs.length === 0
        ? t(lang, "askPendingClear")
        : t(lang, "askPendingSpoken", {
            total: fmt(total),
            list: docs
              .slice(0, 5)
              .map((d) => `${d.name} ₹${fmt(d.outstandingBalance)}`)
              .join(", "),
          }),
    widgets: [
      {
        type: "stats",
        items: [
          { label: "Total pending", value: total, format: "inr" },
          { label: "Buyers", value: docs.length, format: "number" },
        ],
      },
      {
        type: "bars",
        title: "Buyer-wise pending",
        items: docs.map((d) => ({
          label: d.name,
          value: Math.max(d.outstandingBalance || 0, 0),
          format: "inr" as const,
        })),
      },
      {
        type: "list",
        title: "List",
        items: docs.map((d) => ({
          title: d.name,
          value: `₹${fmt(d.outstandingBalance)}`,
        })),
      },
    ],
  };
}

async function buyerOutstanding(
  username: string,
  buyerName: string,
  lang: LanguageCode
): Promise<AskAnswer> {
  const buyer = await (await buyers()).findOne({
    username,
    name: { $regex: `^${escapeRegex(buyerName)}$`, $options: "i" },
  });

  const bal = buyer?.outstandingBalance || 0;
  const name = buyer?.name || buyerName;

  return {
    queryType: "buyer_outstanding",
    title: `${name} · ${t(lang, "pending")}`,
    spokenText: buyer
      ? t(lang, "askBuyerPendingSpoken", { name, amount: fmt(bal) })
      : t(lang, "askBuyerMissing", { name: buyerName }),
    widgets: [
      {
        type: "stats",
        items: [{ label: t(lang, "pending"), value: bal, format: "inr" }],
      },
      {
        type: "note",
        text: buyer
          ? bal > 0
            ? t(lang, "askBuyerPendingNote")
            : t(lang, "allClear")
          : t(lang, "askBuyerMissingNote"),
      },
    ],
  };
}

async function inventoryStatus(
  username: string,
  commodity: string | null,
  lang: LanguageCode
): Promise<AskAnswer> {
  const rows = await listInventory(username);
  const filtered = commodity
    ? rows.filter((r) => r.commodity === resolveCommodity(commodity))
    : rows;

  if (!filtered.length) {
    return {
      queryType: "inventory_status",
      title: t(lang, "stockTitle"),
      spokenText: commodity
        ? t(lang, "askStockMissing", { commodity })
        : t(lang, "stockEmpty"),
      widgets: [
        {
          type: "note",
          text: t(lang, "stockEmpty"),
        },
      ],
    };
  }

  const spoken = filtered
    .slice(0, 6)
    .map((r) => `${r.commodity} ${r.quantity} ${r.unit}`)
    .join(", ");

  return {
    queryType: "inventory_status",
    title: commodity
      ? `${capitalize(commodity)} · ${t(lang, "stockTitle")}`
      : t(lang, "stockTitle"),
    spokenText: t(lang, "askStockSpoken", { list: spoken }),
    widgets: [
      {
        type: "bars",
        title: "Current stock",
        items: filtered.map((r) => ({
          label: r.commodity,
          value: r.quantity,
          format: "number" as const,
          unit: r.unit,
        })),
      },
      {
        type: "table",
        columns: ["Item", "Qty", "Unit"],
        rows: filtered.map((r) => [
          r.commodity,
          String(r.quantity),
          r.unit,
        ]),
      },
    ],
  };
}

function normalizePlan(raw: Record<string, unknown>): AskPlan {
  const queryType = (
    [
      "today_summary",
      "commodity_sold",
      "commodity_by_buyer",
      "pending_payments",
      "buyer_outstanding",
      "inventory_status",
      "unknown",
    ].includes(String(raw.queryType))
      ? raw.queryType
      : "unknown"
  ) as AskQueryType;

  return {
    queryType,
    commodity: raw.commodity
      ? resolveCommodity(String(raw.commodity))
      : null,
    buyerName: raw.buyerName ? String(raw.buyerName) : null,
    period: raw.period === "all" ? "all" : "today",
  };
}

function detectCommodity(t: string): string | null {
  if (/seb|sef|apple|safarchand/.test(t)) return "apple";
  if (/kela|banana/.test(t)) return "banana";
  if (/aam|mango/.test(t)) return "mango";
  if (/doodh|dudh|milk/.test(t)) return "milk";
  if (/genda|marigold/.test(t)) return "marigold";
  if (/gulaab|gulab|rose/.test(t)) return "rose";
  return null;
}

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-IN");
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
