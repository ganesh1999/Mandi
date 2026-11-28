import { inventory } from "./mongodb";
import { defaultUnitFor, resolveCommodity } from "./commodities";
import type { InventoryDoc } from "./types";

export async function listInventory(username: string) {
  const col = await inventory();
  return col.find({ username }).sort({ commodity: 1 }).toArray();
}

export async function findInventoryItem(username: string, commodityRaw: string) {
  const commodity = resolveCommodity(commodityRaw);
  const col = await inventory();
  return col.findOne({ username, commodity });
}

export async function upsertInventoryStock(
  username: string,
  commodityRaw: string,
  quantity: number,
  unit?: string
) {
  const commodity = resolveCommodity(commodityRaw);
  const col = await inventory();
  const now = new Date();
  const existing = await col.findOne({ username, commodity });
  const resolvedUnit = unit || existing?.unit || defaultUnitFor(commodity);

  if (!existing) {
    const doc: InventoryDoc = {
      username,
      commodity,
      unit: resolvedUnit,
      quantity: Math.max(0, quantity),
      createdAt: now,
      updatedAt: now,
    };
    await col.insertOne(doc);
    return doc;
  }

  await col.updateOne(
    { username, commodity },
    {
      $set: {
        quantity: Math.max(0, quantity),
        unit: resolvedUnit,
        updatedAt: now,
      },
    }
  );
  return col.findOne({ username, commodity });
}

export type AdjustInventoryResult =
  | { ok: true; item: InventoryDoc; warning?: string }
  | { ok: false; item: InventoryDoc | null; warning: string };

export async function adjustInventory(
  username: string,
  commodityRaw: string,
  delta: number,
  unit?: string
): Promise<AdjustInventoryResult> {
  const commodity = resolveCommodity(commodityRaw);
  const col = await inventory();
  const now = new Date();
  const existing = await col.findOne({ username, commodity });

  if (!existing) {
    if (delta > 0) {
      const doc: InventoryDoc = {
        username,
        commodity,
        unit: unit || defaultUnitFor(commodity),
        quantity: delta,
        createdAt: now,
        updatedAt: now,
      };
      await col.insertOne(doc);
      return { ok: true, item: doc };
    }
    return {
      ok: false,
      item: null,
      warning: `${commodity} inventory mein nahi hai`,
    };
  }

  const next = existing.quantity + delta;
  if (delta < 0 && existing.quantity <= 0) {
    return {
      ok: false,
      item: existing,
      warning: `${commodity} stock khali hai (${existing.quantity} ${existing.unit})`,
    };
  }

  await col.updateOne(
    { username, commodity },
    {
      $set: {
        quantity: next,
        updatedAt: now,
        ...(unit ? { unit } : {}),
      },
    }
  );

  const item: InventoryDoc = {
    username: existing.username,
    commodity: existing.commodity,
    quantity: next,
    updatedAt: now,
    createdAt: existing.createdAt,
    unit: unit || existing.unit,
  };

  if (delta < 0 && existing.quantity + delta < 0) {
    return {
      ok: true,
      item,
      warning: `${commodity} stock kam tha — ${existing.quantity} ${existing.unit} se ${Math.abs(delta)} kaata, ab ${next.toFixed(2)} ${existing.unit}`,
    };
  }

  return { ok: true, item };
}

export async function seedInventoryFromOnboard(
  username: string,
  stocks: { commodity: string; quantity: number; unit?: string }[]
) {
  for (const row of stocks) {
    const qty = Number(row.quantity);
    if (!row.commodity || Number.isNaN(qty)) continue;
    await upsertInventoryStock(username, row.commodity, qty, row.unit);
  }
}
