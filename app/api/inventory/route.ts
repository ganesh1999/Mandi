import { NextRequest, NextResponse } from "next/server";
import { defaultUnitFor, resolveCommodity } from "@/lib/commodities";
import {
  adjustInventory,
  listInventory,
  upsertInventoryStock,
} from "@/lib/inventory";
import { ensureIndexes } from "@/lib/mongodb";

export async function GET(req: NextRequest) {
  try {
    const username = req.nextUrl.searchParams.get("username")?.trim().toLowerCase();
    if (!username) {
      return NextResponse.json({ error: "username required" }, { status: 400 });
    }
    await ensureIndexes();
    const rows = await listInventory(username);
    return NextResponse.json({ inventory: rows });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load inventory";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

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

    // Bulk seed: { stocks: [{ commodity, quantity, unit }] }
    if (Array.isArray(body.stocks)) {
      const saved = [];
      for (const row of body.stocks) {
        const commodity = resolveCommodity(String(row.commodity || ""));
        if (!commodity || commodity === "unknown") continue;
        const item = await upsertInventoryStock(
          username,
          commodity,
          Number(row.quantity) || 0,
          row.unit ? String(row.unit) : defaultUnitFor(commodity)
        );
        saved.push(item);
      }
      return NextResponse.json({ inventory: saved });
    }

    // Single set/adjust
    const commodity = resolveCommodity(String(body.commodity || ""));
    if (!commodity || commodity === "unknown") {
      return NextResponse.json({ error: "commodity required" }, { status: 400 });
    }

    const unit = body.unit ? String(body.unit) : undefined;
    if (body.mode === "adjust" || body.delta != null) {
      const result = await adjustInventory(
        username,
        commodity,
        Number(body.delta ?? body.quantity) || 0,
        unit
      );
      if (!result.ok) {
        return NextResponse.json(
          { error: result.warning, warning: result.warning },
          { status: 422 }
        );
      }
      return NextResponse.json({
        item: result.item,
        warning: result.warning,
      });
    }

    const item = await upsertInventoryStock(
      username,
      commodity,
      Number(body.quantity) || 0,
      unit
    );
    return NextResponse.json({ item });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to update inventory";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
