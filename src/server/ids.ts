import { randomBytes, randomUUID } from "node:crypto";

export const newId = () => randomUUID();

/** Unguessable URL token (QR codes, resident links): 128 bits, base64url. */
export const newToken = () => randomBytes(16).toString("base64url");
