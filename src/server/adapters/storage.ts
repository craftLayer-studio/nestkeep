import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { kycKeySource, uploadsDir } from "../config";
import { isWorkers, workerEnv, type R2BucketLike } from "../runtime";

/**
 * Document storage. Files are AES-256-GCM encrypted before they leave the process.
 * Dev and plain Node write to local disk; on Cloudflare Workers they go to the UPLOADS R2 bucket.
 * Files are never public: they are read back only through authorised staff routes.
 */
export interface DocumentStore {
  put(orgId: string, data: Buffer): Promise<string>;
  get(ref: string): Promise<Buffer>;
  remove(ref: string): Promise<void>;
}

const key = () => createHash("sha256").update(`kyc:${kycKeySource()}`).digest();

function resolveRef(ref: string, root: string): string {
  return path.join(root, checkRef(ref));
}

function checkRef(ref: string): string {
  if (!/^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.bin$/.test(ref)) throw new Error("Bad file reference");
  return ref;
}

function newRef(orgId: string): string {
  const name = randomBytes(16).toString("base64url");
  const safeOrg = orgId.replace(/[^A-Za-z0-9_-]/g, "");
  return `${safeOrg}/${name}.bin`;
}

/** iv (12) + auth tag (16) + ciphertext. */
function encrypt(data: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]);
}

function decrypt(raw: Buffer): Buffer {
  const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
}

export function localEncryptedStore(root = uploadsDir()): DocumentStore {
  return {
    async put(orgId, data) {
      const ref = newRef(orgId);
      const file = resolveRef(ref, root);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, encrypt(data));
      return ref;
    },
    async get(ref) {
      return decrypt(await readFile(resolveRef(ref, root)));
    },
    async remove(ref) {
      await rm(resolveRef(ref, root), { force: true });
    },
  };
}

/** R2 key prefix: the bucket is shared across CraftLayer apps. */
export const R2_PREFIX = "nestkeep/";

/** Encrypted files in an R2 bucket under `nestkeep/<org>/<name>.bin`. The stored ref has no prefix. */
export function r2EncryptedStore(bucket: () => R2BucketLike): DocumentStore {
  return {
    async put(orgId, data) {
      const ref = newRef(orgId);
      await bucket().put(R2_PREFIX + ref, encrypt(data));
      return ref;
    },
    async get(ref) {
      const obj = await bucket().get(R2_PREFIX + checkRef(ref));
      if (!obj) throw new Error("File not found");
      return decrypt(Buffer.from(await obj.arrayBuffer()));
    },
    async remove(ref) {
      await bucket().delete(R2_PREFIX + checkRef(ref));
    },
  };
}

let store: DocumentStore | undefined;
export function documentStore(): DocumentStore {
  // The R2 binding is read from the current request's env on every call.
  store ??= isWorkers() ? r2EncryptedStore(() => workerEnv().env.UPLOADS) : localEncryptedStore();
  return store;
}
export function setDocumentStore(s: DocumentStore) {
  store = s;
}
