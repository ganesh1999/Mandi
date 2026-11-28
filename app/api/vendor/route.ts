import { NextRequest, NextResponse } from "next/server";
import { defaultUnitFor, resolveCommodity } from "@/lib/commodities";
import { seedInventoryFromOnboard } from "@/lib/inventory";
import { ensureIndexes, vendors } from "@/lib/mongodb";
import type { LanguageCode, VendorDoc } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const username = req.nextUrl.searchParams.get("username")?.trim().toLowerCase();
    if (!username) {
      return NextResponse.json({ error: "username required" }, { status: 400 });
    }
    await ensureIndexes();
    const col = await vendors();
    const vendor = await col.findOne({ username });
    if (!vendor) {
      return NextResponse.json({ vendor: null });
    }
    return NextResponse.json({ vendor });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to fetch vendor";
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
    const col = await vendors();
    const existing = await col.findOne({ username });
    const now = new Date();

    if (existing) {
      const update: Partial<VendorDoc> = {
        updatedAt: now,
      };
      if (body.name) update.name = String(body.name).trim();
      if (body.businessName) update.businessName = String(body.businessName).trim();
      if (body.marketLocation)
        update.marketLocation = String(body.marketLocation).trim();
      if (body.language) update.language = body.language as LanguageCode;
      if (Array.isArray(body.commodities))
        update.commodities = body.commodities
          .map((c: string) => resolveCommodity(String(c)))
          .filter(Boolean);

      await col.updateOne({ username }, { $set: update });

      if (Array.isArray(body.inventory)) {
        await seedInventoryFromOnboard(
          username,
          body.inventory.map(
            (row: { commodity?: string; quantity?: number; unit?: string }) => ({
              commodity: resolveCommodity(String(row.commodity || "")),
              quantity: Number(row.quantity) || 0,
              unit: row.unit
                ? String(row.unit)
                : defaultUnitFor(String(row.commodity || "")),
            })
          )
        );
      }

      const vendor = await col.findOne({ username });
      return NextResponse.json({ vendor, created: false });
    }

    const commodities = Array.isArray(body.commodities)
      ? body.commodities
          .map((c: string) => resolveCommodity(String(c)))
          .filter(Boolean)
      : ["banana", "mango", "apple", "marigold", "rose"];

    const vendor: VendorDoc = {
      username,
      name: String(body.name || username).trim(),
      businessName: String(body.businessName || "").trim(),
      marketLocation: String(body.marketLocation || "").trim(),
      language: (body.language as LanguageCode) || "hi",
      commodities,
      createdAt: now,
      updatedAt: now,
    };

    await col.insertOne(vendor);

    const inventoryRows = Array.isArray(body.inventory)
      ? body.inventory
      : commodities.map((c: string) => ({
          commodity: c,
          quantity: 0,
          unit: defaultUnitFor(c),
        }));

    await seedInventoryFromOnboard(
      username,
      inventoryRows.map(
        (row: { commodity?: string; quantity?: number; unit?: string }) => ({
          commodity: resolveCommodity(String(row.commodity || "")),
          quantity: Number(row.quantity) || 0,
          unit: row.unit
            ? String(row.unit)
            : defaultUnitFor(String(row.commodity || "")),
        })
      )
    );

    return NextResponse.json({ vendor, created: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to save vendor";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
