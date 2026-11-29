import { getCloudflareContext } from "@opennextjs/cloudflare";

/** True when running inside a Cloudflare Worker (workerd), false in plain Node, dev and tests. */
export function isWorkers(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

/** Minimal shape of the R2 bucket binding methods the app uses. */
export interface R2BucketLike {
  put(key: string, value: ArrayBuffer | Uint8Array): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete(key: string): Promise<void>;
}

export interface WorkerBindings {
  HYPERDRIVE: { connectionString: string };
  UPLOADS: R2BucketLike;
}

/** Bindings for the current request. Only call when isWorkers() is true. */
export function workerEnv(): { env: WorkerBindings; ctx: object } {
  const { env, ctx } = getCloudflareContext();
  return { env: env as unknown as WorkerBindings, ctx: ctx as object };
}
