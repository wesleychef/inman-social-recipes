/**
 * Reads .env for code that runs outside Next.js. Variables that are already set win.
 * Import this first: the database client reads DATABASE_URL as soon as it loads.
 */
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
