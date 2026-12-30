import path from "node:path";

import { defineConfig } from "vitest/config";

const fromRoot = (relativePath: string) => path.resolve(import.meta.dirname, relativePath);

export default defineConfig({
  resolve: {
    alias: {
      "@": fromRoot("src"),
      // Next.js uses this import to keep server code out of the browser. Tests don't need it.
      "server-only": fromRoot("tests/helpers/empty-module.ts"),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          globalSetup: "tests/helpers/prepare-test-database.ts",
          setupFiles: "tests/helpers/integration-setup.ts",
          // The tests share one database, so they take turns.
          fileParallelism: false,
        },
      },
    ],
  },
});
