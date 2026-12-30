/** Runs before each integration test file: points at the test database and stands in for Next.js. */

import { existsSync } from "node:fs";

import { afterAll, beforeEach, vi } from "vitest";

if (existsSync(".env")) process.loadEnvFile(".env");
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

/** Cookies the code under test sees. Set one with `cookies.set("cook-view", "on")`. */
export const cookies = new Map<string, string>();

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => cookies }));

beforeEach(async () => {
  cookies.clear();
  const { pool } = await import("@/server/db/client");
  await pool.query(`
    TRUNCATE suppliers, products, supplier_offers, recipes, recipe_ingredients, recipe_history,
      inventory_counts, inventory_count_lines, order_lines, kitchen_settings, restore_points
    CASCADE
  `);
});

afterAll(async () => {
  const { pool } = await import("@/server/db/client");
  await pool.end();
});
