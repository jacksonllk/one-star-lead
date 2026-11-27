import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The sidebar's credits sit bottom left, so the dev-only badge goes bottom right.
  devIndicators: { position: "bottom-right" },
  partialPrefetching: true,
  // The City box's place list is read from disk at run time (lib/places.ts), so every server route ships with it.
  outputFileTracingIncludes: { "/**": ["./data/places.tsv"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
