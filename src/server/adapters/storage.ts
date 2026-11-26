import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { kycKeySource, uploadsDir } from "../config";

/** Document storage. Dev stores AES-256-GCM encrypted files on local disk; production would use object storage. */
export interface DocumentStore {
  put(orgId: string, data: Buffer): Promise<string>;
  get(ref: string): Promise<Buffer>;
  remove(ref: string): Promise<void>;
}

const key = () => createHash("sha256").update(`kyc:${kycKeySource()}`).digest();

function resolveRef(ref: string, root: string): string {
  if (!/^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.bin$/.test(ref)) throw new Error("Bad file reference");
  return path.join(root, ref);
}

export function localEncryptedStore(root = uploadsDir()): DocumentStore {
  return {
    async put(orgId, data) {
      const name = randomBytes(16).toString("base64url");
      const safeOrg = orgId.replace(/[^A-Za-z0-9_-]/g, "");
      const ref = `${safeOrg}/${name}.bin`;
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key(), iv);
      const enc = Buffer.concat([cipher.update(data), cipher.final()]);
      const file = resolveRef(ref, root);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, Buffer.concat([iv, cipher.getAuthTag(), enc]));
      return ref;
    },
    async get(ref) {
      const raw = await readFile(resolveRef(ref, root));
      const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
      decipher.setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    },
    async remove(ref) {
      await rm(resolveRef(ref, root), { force: true });
    },
  };
}

let store: DocumentStore | undefined;
export function documentStore(): DocumentStore {
  store ??= localEncryptedStore();
  return store;
}
export function setDocumentStore(s: DocumentStore) {
  store = s;
}
