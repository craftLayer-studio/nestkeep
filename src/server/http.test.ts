import { describe, expect, it } from "vitest";
import { readForm } from "./http";

const post = (body: BodyInit, headers?: HeadersInit) => new Request("https://nestkeep.test/", { method: "POST", body, headers });

describe("readForm", () => {
  it("reads fields and files", async () => {
    const form = new FormData();
    form.set("docType", "pan");
    form.set("file", new File(["hello"], "id.png", { type: "image/png" }));
    const got = await readForm(post(form), 10_000);
    expect(got.get("docType")).toBe("pan");
    expect((got.get("file") as File).size).toBe(5);
  });

  it("stops reading past the limit even when no length is declared", async () => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array(50_000)], "big.png", { type: "image/png" }));
    const request = post(form);
    expect(request.headers.get("content-length")).toBeNull();
    await expect(readForm(request, 10_000)).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/too large/) });
  });

  it("answers a body that is not a form with a clear error", async () => {
    await expect(readForm(post("{}", { "content-type": "application/json" }), 10_000)).rejects.toMatchObject({ status: 400 });
    await expect(readForm(post("broken", { "content-type": "multipart/form-data; boundary=x" }), 10_000)).rejects.toMatchObject({ status: 400 });
  });
});
