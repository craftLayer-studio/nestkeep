import { getDb } from "@/server/db/client";
import { BadRequest, handle, optStr, readForm, str } from "@/server/http";
import { requireStaff } from "@/server/session";
import { addDocument, deleteDocument, readDocumentFile } from "@/server/store/residents";
import { MAX_DOC_BYTES } from "@/domain";

/** Room for the other form fields and the multipart boundaries around the file. */
const FORM_OVERHEAD_BYTES = 64_000;

/** KYC upload (multipart form). The store checks the file before it saves it; files are encrypted at rest. */
export async function POST(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner", "warden"]);
    const form = await readForm(request, MAX_DOC_BYTES + FORM_OVERHEAD_BYTES);
    const { file, ...fields } = Object.fromEntries(form);
    if (typeof file === "string") throw new BadRequest("file must be a file");
    const doc = await addDocument(await getDb(), staff.orgId, str(fields, "residentId", 64), {
      docType: str(fields, "docType", 30),
      idNumber: optStr(fields, "idNumber", 40)?.trim() || undefined,
      file: file ? Buffer.from(await file.arrayBuffer()) : undefined,
    });
    return { id: doc.id, maskedNumber: doc.maskedNumber, hasFile: doc.fileRef !== null };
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
