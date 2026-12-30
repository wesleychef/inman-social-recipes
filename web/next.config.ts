import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen shows live prices and stock, so pages are rendered fresh on each visit.
  // Cache Components would also keep old form state on screen after leaving a page.
  cacheComponents: false,
  turbopack: {
    // The folder above has its own package-lock.json. This keeps Next.js inside this one.
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
