import { NextRequest, NextResponse } from "next/server";
import { buyers, ensureIndexes, transactions } from "@/lib/mongodb";
import { istDayBounds } from "@/lib/date";
import type { DashboardSummary, TransactionDoc } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const username = req.nextUrl.searchParams.get("username")?.trim().toLowerCase();
    if (!username) {
      return NextResponse.json({ error: "username required" }, { status: 400 });
    }

    await ensureIndexes();
    const { start, end, dateKey } = istDayBounds();
    const txCol = await transactions();
    const buyerCol = await buyers();

    const todayTx = (await txCol
      .find({
        username,
        createdAt: { $gte: start, $lte: end },
      })
      .sort({ createdAt: -1 })
      .toArray()) as TransactionDoc[];

    let totalSales = 0;
    let totalCollected = 0;
    const commodityMap = new Map<string, { quantity: number; amount: number }>();

    for (const tx of todayTx) {
      if (tx.type === "sale") {
        totalSales += tx.totalAmount || 0;
        for (const item of tx.items || []) {
          const prev = commodityMap.get(item.commodity) || {
            quantity: 0,
            amount: 0,
          };
          prev.quantity += item.quantity || 0;
          prev.amount += item.lineTotal || 0;
          commodityMap.set(item.commodity, prev);
        }
        if (tx.paymentStatus === "paid") {
          totalCollected += tx.totalAmount || 0;
        } else if (tx.paymentStatus === "partial") {
          totalCollected += tx.amountPaid || 0;
        }
      } else if (tx.type === "payment") {
        totalCollected += tx.amountPaid || tx.totalAmount || 0;
      }
    }

    const buyerDocs = await buyerCol
      .find({ username, outstandingBalance: { $ne: 0 } })
      .sort({ outstandingBalance: -1 })
      .limit(20)
      .toArray();

    const totalPending = buyerDocs.reduce(
      (acc, b) => acc + Math.max(b.outstandingBalance || 0, 0),
      0
    );

    const recent = (await txCol
      .find({ username })
      .sort({ createdAt: -1 })
      .limit(15)
      .toArray()) as (TransactionDoc & { _id?: unknown })[];

    const summary: DashboardSummary = {
      username,
      date: dateKey,
      totalSales,
      totalCollected,
      totalPending,
      transactionCount: todayTx.length,
      commodityBreakdown: Array.from(commodityMap.entries()).map(
        ([commodity, v]) => ({ commodity, ...v })
      ),
      buyerOutstanding: buyerDocs.map((b) => ({
        buyerName: b.name,
        outstanding: b.outstandingBalance,
      })),
      recentTransactions: recent.map((tx) => ({
        ...tx,
        _id: tx._id != null ? String(tx._id) : undefined,
      })),
    };

    return NextResponse.json({ summary });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Dashboard failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
