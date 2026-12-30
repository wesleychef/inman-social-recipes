import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

type KitchenDatabase = NodePgDatabase<typeof schema>;

/** Reloading code in development would open a new pool each time, so one is kept here. */
const globalForDatabase = globalThis as unknown as { kitchenPool?: Pool };

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and try again.");
  }
  const newPool = new Pool({ connectionString });
  // Without this, Postgres restarting would crash the app instead of failing one request.
  newPool.on("error", (error) => console.error("Lost an idle database connection", error));
  return newPool;
}

export const pool = (globalForDatabase.kitchenPool ??= createPool());
export const db: KitchenDatabase = drizzle(pool, { schema, casing: "snake_case" });

export type Transaction = Parameters<Parameters<KitchenDatabase["transaction"]>[0]>[0];
/** Repository functions take either, so they work inside and outside a transaction. */
export type DatabaseSession = KitchenDatabase | Transaction;
