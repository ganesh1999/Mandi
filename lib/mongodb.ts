import { MongoClient, Db, Collection } from "mongodb";
import type { BuyerDoc, InventoryDoc, TransactionDoc, VendorDoc } from "./types";

const uri = process.env.MONGODB_URI;

if (!uri) {
  console.warn("MONGODB_URI is not set. API routes that need DB will fail.");
}

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

let clientPromise: Promise<MongoClient> | null = null;

function getClientPromise(): Promise<MongoClient> {
  if (!uri) {
    throw new Error("Missing MONGODB_URI in environment");
  }
  if (process.env.NODE_ENV === "development") {
    if (!global._mongoClientPromise) {
      const client = new MongoClient(uri);
      global._mongoClientPromise = client.connect();
    }
    return global._mongoClientPromise;
  }
  if (!clientPromise) {
    const client = new MongoClient(uri);
    clientPromise = client.connect();
  }
  return clientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  return client.db("mandi");
}

export async function vendors(): Promise<Collection<VendorDoc>> {
  return (await getDb()).collection<VendorDoc>("vendors");
}

export async function buyers(): Promise<Collection<BuyerDoc>> {
  return (await getDb()).collection<BuyerDoc>("buyers");
}

export async function transactions(): Promise<Collection<TransactionDoc>> {
  return (await getDb()).collection<TransactionDoc>("transactions");
}

export async function inventory(): Promise<Collection<InventoryDoc>> {
  return (await getDb()).collection<InventoryDoc>("inventory");
}

export async function ensureIndexes() {
  const v = await vendors();
  const b = await buyers();
  const t = await transactions();
  const inv = await inventory();
  await v.createIndex({ username: 1 }, { unique: true });
  await b.createIndex({ username: 1, name: 1 }, { unique: true });
  await t.createIndex({ username: 1, createdAt: -1 });
  await inv.createIndex({ username: 1, commodity: 1 }, { unique: true });
}
