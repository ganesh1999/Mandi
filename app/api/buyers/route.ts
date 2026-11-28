import { NextRequest, NextResponse } from "next/server";
import { buyers, ensureIndexes } from "@/lib/mongodb";

export async function GET(req: NextRequest) {
  try {
    const username = req.nextUrl.searchParams.get("username")?.trim().toLowerCase();
    if (!username) {
      return NextResponse.json({ error: "username required" }, { status: 400 });
    }
    await ensureIndexes();
    const rows = await (await buyers())
      .find({ username })
      .sort({ outstandingBalance: -1 })
      .toArray();
    return NextResponse.json({ buyers: rows });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username || "")
      .trim()
      .toLowerCase();
    const name = String(body.name || "").trim();
    if (!username || !name) {
      return NextResponse.json(
        { error: "username and name required" },
        { status: 400 }
      );
    }
    await ensureIndexes();
    const now = new Date();
    const col = await buyers();
    await col.updateOne(
      { username, name },
      {
        $setOnInsert: {
          username,
          name,
          outstandingBalance: 0,
          createdAt: now,
        },
        $set: { updatedAt: now },
      },
      { upsert: true }
    );
    const buyer = await col.findOne({ username, name });
    return NextResponse.json({ buyer });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
