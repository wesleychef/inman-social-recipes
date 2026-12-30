/** Creates the tables in the test database once, before any integration test runs. */

import { existsSync } from "node:fs";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

export default async function prepareTestDatabase(): Promise<void> {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) {
    throw new Error("TEST_DATABASE_URL is not set. Copy it from .env.example to .env.");
  }
  // These tests empty every table, so the app's own database must never be used.
  if (connectionString === process.env.DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL must not be the same database as DATABASE_URL.");
  }

  await createDatabaseIfMissing(connectionString);
  const client = new Client({ connectionString });
  await client.connect();
  await client.query("DROP SCHEMA IF EXISTS public CASCADE");
  await client.query("DROP SCHEMA IF EXISTS drizzle CASCADE");
  await client.query("CREATE SCHEMA public");
  await migrate(drizzle(client), { migrationsFolder: "database/migrations" });
  await client.end();
}

async function createDatabaseIfMissing(connectionString: string): Promise<void> {
  const address = new URL(connectionString);
  const databaseName = address.pathname.slice(1);
  address.pathname = "/postgres";

  const client = new Client({ connectionString: address.toString() });
  await client.connect();
  const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [
    databaseName,
  ]);
  if (rowCount === 0)
    await client.query(`CREATE DATABASE ${client.escapeIdentifier(databaseName)}`);
  await client.end();
}
