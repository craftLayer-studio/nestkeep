"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useToast } from "@astryxdesign/core/Toast";

export async function postJson<T = unknown>(url: string, body: unknown = {}): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof json.error === "string" ? json.error : "Request failed");
  return json as T;
}

/**
 * POST to an API route, show a toast, and refresh the server-rendered page.
 * Returns the JSON result, or undefined on error (the error is shown as a toast).
 */
export function useAction() {
  const router = useRouter();
  const showToast = useToast();
  return useCallback(
    async <T = unknown,>(url: string, body: unknown, success?: string | ((r: T) => string)): Promise<T | undefined> => {
      try {
        const result = await postJson<T>(url, body);
        if (success) showToast({ body: typeof success === "function" ? success(result) : success });
        router.refresh();
        return result;
      } catch (e) {
        showToast({ body: e instanceof Error ? e.message : "Something went wrong", type: "error" });
        return undefined;
      }
    },
    [router, showToast],
  );
}

/** Rupees typed by a person ("1,500.50") to a number of rupees, or NaN. */
export function parseRupees(text: string): number {
  const clean = text.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return Number.NaN;
  return Number(clean);
}
