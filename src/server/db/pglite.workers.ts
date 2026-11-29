/**
 * Stand-in for ./pglite in the Cloudflare Workers build (aliased in next.config.ts), so PGlite and
 * its WASM never enter the Worker bundle. Workers use Hyperdrive; reaching this is a bug.
 */
function unavailable(): never {
  throw new Error("PGlite is not available on Cloudflare Workers");
}

export const createMemoryDb = unavailable;
export const openFileDb = unavailable;
