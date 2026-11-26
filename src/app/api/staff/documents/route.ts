import { getDb } from "@/server/db/client";
import { BadRequest, handle } from "@/server/http";
import { requireStaff } from "@/server/session";
import { addDocument, deleteDocument, readDocumentFile } from "@/server/store/residents";
import { MAX_DOC_BYTES } from "@/domain";

/** KYC upload (multipart form). Files are encrypted at rest by the storage adapter. */
export async function POST(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner", "warden"]);
    const len = Number(request.headers.get("content-length") ?? 0);
    if (len > MAX_DOC_BYTES + 64_000) throw new BadRequest("File must be under 4 MB");
    const form = await request.formData();
    const residentId = form.get("residentId");
    const docType = form.get("docType");
    const idNumber = form.get("idNumber");
    const file = form.get("file");
    if (typeof residentId !== "string" || typeof docType !== "string") throw new BadRequest("residentId and docType are required");
    let filePart: { data: Buffer; mime: string } | undefined;
    if (file && typeof file !== "string" && file.size > 0) {
      filePart = { data: Buffer.from(await file.arrayBuffer()), mime: file.type };
    }
    const doc = await addDocument(await getDb(), staff.orgId, residentId, {
      docType,
      idNumber: typeof idNumber === "string" && idNumber.trim() ? idNumber : undefined,
      file: filePart,
    });
    return { id: doc.id, maskedNumber: doc.maskedNumber };
  });
}

/** View a KYC file. Owner only. */
export async function GET(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner"]);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) throw new BadRequest("id is required");
    const file = await readDocumentFile(await getDb(), staff.orgId, id);
    return new Response(new Uint8Array(file.data), {
      headers: {
        "Content-Type": file.mime,
        "Content-Disposition": `inline; filename="${file.docType}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner"]);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) throw new BadRequest("id is required");
    await deleteDocument(await getDb(), staff.orgId, id);
    return { ok: true };
  });
}
