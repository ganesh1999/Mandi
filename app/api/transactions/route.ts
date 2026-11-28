import { NextRequest, NextResponse } from "next/server";
import { resolveCommodity } from "@/lib/commodities";
import { adjustInventory } from "@/lib/inventory";
import { buyers, ensureIndexes, transactions } from "@/lib/mongodb";
import type {
  BuyerDoc,
  PaymentStatus,
  TransactionDoc,
  TransactionItem,
} from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const username = req.nextUrl.searchParams.get("username")?.trim().toLowerCase();
    if (!username) {
      return NextResponse.json({ error: "username required" }, { status: 400 });
    }
    const limit = Number(req.nextUrl.searchParams.get("limit") || 50);
    const q = req.nextUrl.searchParams.get("q")?.trim().toLowerCase();

    await ensureIndexes();
    const col = await transactions();
    const filter: Record<string, unknown> = { username };
    if (q) {
      filter.$or = [
        { buyerName: { $regex: q, $options: "i" } },
        { rawTranscript: { $regex: q, $options: "i" } },
        { "items.commodity": { $regex: q, $options: "i" } },
      ];
    }

    const rows = await col
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(Math.min(limit, 200))
      .toArray();

    return NextResponse.json({ transactions: rows });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to list transactions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

type IncomingTx = {
  type?: string;
  buyerName?: string;
  items?: TransactionItem[];
  totalAmount?: number | null;
  amountPaid?: number | null;
  paymentStatus?: PaymentStatus;
  confirmationText?: string;
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username || "")
      .trim()
      .toLowerCase();
    if (!username) {
      return NextResponse.json({ error: "username required" }, { status: 400 });
    }

    await ensureIndexes();

    const rawTranscript = String(body.rawTranscript || "");
    const batch: IncomingTx[] = Array.isArray(body.transactions)
      ? body.transactions
      : [body];

    if (!batch.length) {
      return NextResponse.json({ error: "transactions required" }, { status: 400 });
    }

    const saved = [];
    const warnings: string[] = [];

    for (const item of batch) {
      const result = await saveOne(username, item, rawTranscript);
      saved.push(result);
      if (result.warnings?.length) warnings.push(...result.warnings);
    }

    return NextResponse.json({
      count: saved.length,
      transactions: saved.map((s) => s.transaction),
      buyers: saved.map((s) => s.buyer).filter(Boolean),
      transaction: saved[0]?.transaction,
      buyer: saved[0]?.buyer,
      warnings,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to save transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function saveOne(
  username: string,
  body: IncomingTx,
  rawTranscript: string
) {
  const type =
    body.type === "payment"
      ? "payment"
      : body.type === "restock"
        ? "restock"
        : "sale";
  const now = new Date();
  const warnings: string[] = [];
  const txCol = await transactions();

  if (type === "restock") {
    const items = normalizeItems(body.items);
    for (const item of items) {
      const result = await adjustInventory(
        username,
        item.commodity,
        Math.abs(item.quantity),
        item.unit
      );
      if (!result.ok) {
        warnings.push(result.warning);
      } else if (result.warning) {
        warnings.push(result.warning);
      }
    }

    const tx: TransactionDoc = {
      username,
      type: "restock",
      buyerName: "Inventory",
      items,
      totalAmount: 0,
      paymentStatus: "paid",
      rawTranscript,
      confirmationText: body.confirmationText
        ? String(body.confirmationText)
        : undefined,
      createdAt: now,
    };
    await txCol.insertOne(tx);
    return { transaction: tx, buyer: null, warnings };
  }

  const buyerName = String(body.buyerName || "").trim();
  if (!buyerName) {
    throw new Error("buyerName required for each sale/payment");
  }

  const buyerCol = await buyers();
  let buyer = await buyerCol.findOne({
    username,
    name: { $regex: `^${escapeRegex(buyerName)}$`, $options: "i" },
  });

  if (!buyer) {
    const newBuyer: BuyerDoc = {
      username,
      name: buyerName,
      outstandingBalance: 0,
      createdAt: now,
      updatedAt: now,
    };
    const inserted = await buyerCol.insertOne(newBuyer);
    buyer = { ...newBuyer, _id: inserted.insertedId };
  }

  const buyerId = String(buyer._id);
  let tx: TransactionDoc;

  if (type === "sale") {
    const items = normalizeItems(body.items);
    const totalAmount = Number(body.totalAmount) || 0;
    const paymentStatus = (body.paymentStatus || "pending") as PaymentStatus;

    // Deduct inventory — missing stock warns but does NOT fail the sale
    for (const item of items) {
      const result = await adjustInventory(
        username,
        item.commodity,
        -Math.abs(item.quantity),
        item.unit
      );
      if (!result.ok) {
        warnings.push(
          `${buyer.name} ki sale save hui, lekin ${result.warning}`
        );
      } else if (result.warning) {
        warnings.push(result.warning);
      }
    }

    tx = {
      username,
      type: "sale",
      buyerName: buyer.name,
      buyerId,
      items,
      totalAmount,
      amountPaid:
        paymentStatus === "paid"
          ? totalAmount
          : body.amountPaid != null
            ? Number(body.amountPaid)
            : undefined,
      paymentStatus,
      rawTranscript,
      confirmationText: body.confirmationText
        ? String(body.confirmationText)
        : undefined,
      createdAt: now,
    };

    await txCol.insertOne(tx);

    if (paymentStatus === "pending" || paymentStatus === "partial") {
      const add =
        paymentStatus === "partial"
          ? totalAmount - Number(body.amountPaid || 0)
          : totalAmount;
      await buyerCol.updateOne(
        { username, name: buyer.name },
        {
          $inc: { outstandingBalance: Math.max(add, 0) },
          $set: { updatedAt: now },
        }
      );
    }
  } else {
    const amountPaid = Number(body.amountPaid || body.totalAmount || 0);
    tx = {
      username,
      type: "payment",
      buyerName: buyer.name,
      buyerId,
      items: [],
      totalAmount: amountPaid,
      amountPaid,
      paymentStatus: "paid",
      rawTranscript,
      confirmationText: body.confirmationText
        ? String(body.confirmationText)
        : undefined,
      createdAt: now,
    };
    await txCol.insertOne(tx);
    await buyerCol.updateOne(
      { username, name: buyer.name },
      {
        $inc: { outstandingBalance: -amountPaid },
        $set: { updatedAt: now },
      }
    );
  }

  const updatedBuyer = await buyerCol.findOne({ username, name: buyer.name });
  return { transaction: tx, buyer: updatedBuyer, warnings };
}

function normalizeItems(items: TransactionItem[] | undefined): TransactionItem[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    ...item,
    commodity: resolveCommodity(String(item.commodity || "unknown")),
    quantity: Number(item.quantity) || 0,
    unit: String(item.unit || "unit"),
    unitPrice: item.unitPrice == null ? null : Number(item.unitPrice),
    lineTotal: item.lineTotal == null ? null : Number(item.lineTotal),
    pricePending: Boolean(item.pricePending),
  }));
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
