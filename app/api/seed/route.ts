import { NextRequest, NextResponse } from "next/server";
import { seedInventoryFromOnboard } from "@/lib/inventory";
import { buyers, ensureIndexes, inventory, transactions, vendors } from "@/lib/mongodb";
import type { BuyerDoc, TransactionDoc, VendorDoc } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = String(body.username || "demo")
      .trim()
      .toLowerCase();

    await ensureIndexes();
    const now = new Date();
    const vendorCol = await vendors();
    const buyerCol = await buyers();
    const txCol = await transactions();

    await vendorCol.updateOne(
      { username },
      {
        $set: {
          username,
          name: "Suresh Patil",
          businessName: "Patil Fruit & Flowers",
          marketLocation: "APMC Vashi, Navi Mumbai",
          language: "hi",
          commodities: ["banana", "mango", "apple", "marigold", "rose"],
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );

    await buyerCol.deleteMany({ username });
    await txCol.deleteMany({ username });
    await (await inventory()).deleteMany({ username });
    await seedInventoryFromOnboard(username, [
      { commodity: "banana", quantity: 50, unit: "kg" },
      { commodity: "mango", quantity: 40, unit: "kg" },
      { commodity: "apple", quantity: 100, unit: "kg" },
      { commodity: "milk", quantity: 30, unit: "liter" },
      { commodity: "marigold", quantity: 20, unit: "bunch" },
      { commodity: "rose", quantity: 15, unit: "bunch" },
    ]);

    const seedBuyers: BuyerDoc[] = [
      {
        username,
        name: "Ramesh",
        outstandingBalance: 1000,
        createdAt: now,
        updatedAt: now,
      },
      {
        username,
        name: "Priya",
        outstandingBalance: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        username,
        name: "Suresh",
        outstandingBalance: 2400,
        createdAt: now,
        updatedAt: now,
      },
    ];
    await buyerCol.insertMany(seedBuyers);

    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);

    const seedTx: TransactionDoc[] = [
      {
        username,
        type: "sale",
        buyerName: "Ramesh",
        items: [
          {
            commodity: "banana",
            quantity: 5,
            unit: "peti",
            unitPrice: 400,
            lineTotal: 2000,
          },
        ],
        totalAmount: 2000,
        paymentStatus: "pending",
        rawTranscript: "Ramesh ko 5 peti kela, 400 rupaye peti ke hisaab se diya",
        createdAt: hoursAgo(2),
      },
      {
        username,
        type: "payment",
        buyerName: "Ramesh",
        items: [],
        totalAmount: 1000,
        amountPaid: 1000,
        paymentStatus: "paid",
        rawTranscript: "Ramesh ne 1000 de diya",
        createdAt: hoursAgo(1),
      },
      {
        username,
        type: "sale",
        buyerName: "Priya",
        items: [
          {
            commodity: "marigold",
            quantity: 10,
            unit: "kg",
            unitPrice: 80,
            lineTotal: 800,
          },
        ],
        totalAmount: 800,
        paymentStatus: "paid",
        rawTranscript: "Priya ko 10 kg genda 80 rupaye kilo",
        createdAt: hoursAgo(3),
      },
      {
        username,
        type: "sale",
        buyerName: "Suresh",
        items: [
          {
            commodity: "mango",
            quantity: 8,
            unit: "crate",
            unitPrice: 300,
            lineTotal: 2400,
          },
        ],
        totalAmount: 2400,
        paymentStatus: "pending",
        rawTranscript: "Suresh ko 8 crate aam 300 per crate, payment baad mein",
        createdAt: hoursAgo(5),
      },
      {
        username,
        type: "sale",
        buyerName: "Priya",
        items: [
          {
            commodity: "rose",
            quantity: 50,
            unit: "bunch",
            unitPrice: 40,
            lineTotal: 2000,
          },
        ],
        totalAmount: 2000,
        paymentStatus: "paid",
        rawTranscript: "Priya ne 50 bunch rose liye 40 rupaye bunch, cash",
        createdAt: hoursAgo(6),
      },
    ];

    await txCol.insertMany(seedTx);
    const vendor = (await vendorCol.findOne({ username })) as VendorDoc | null;

    return NextResponse.json({
      ok: true,
      username,
      vendor,
      buyers: seedBuyers.length,
      transactions: seedTx.length,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Seed failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
