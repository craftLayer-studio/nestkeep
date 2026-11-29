import path from "node:path";
import type { NextConfig } from "next";

/** OpenNext sets this while it runs `next build` for the Cloudflare Workers bundle. */
const isCloudflareBuild = process.env.NEXT_PRIVATE_STANDALONE === "true";

const dbDir = path.resolve(process.cwd(), "src/server/db");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // PGlite ships WASM and data files; load it from node_modules at runtime instead of bundling.
  // The Cloudflare build drops it entirely (see the webpack alias below).
  serverExternalPackages: isCloudflareBuild ? [] : ["@electric-sql/pglite"],
  webpack(config, { isServer, webpack }) {
    if (isCloudflareBuild && isServer) {
      // Swap the PGlite module for a stub so neither PGlite nor drizzle-orm/pglite is bundled.
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^\.\/pglite$/, (resource: { request: string; context: string }) => {
          if (path.resolve(resource.context) === dbDir) resource.request = "./pglite.workers";
        }),
      );
      config.resolve ??= {};
      config.resolve.alias = { ...config.resolve.alias, "@electric-sql/pglite": false };
    }
    return config;
  },
};

export default nextConfig;
