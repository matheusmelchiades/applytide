import { getUser } from "@/lib/auth/session";
import { readCvFile } from "@/lib/data/cvs";
import { isDocId } from "@/lib/data/db";

/** Download one of the signed-in user's own CV files. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return new Response("Not signed in.", { status: 401 });
  const { id } = await params;
  if (!isDocId(id)) return new Response("Not found.", { status: 404 });
  const file = await readCvFile(user.uid, id);
  if (!file) return new Response("Not found.", { status: 404 });
  const filename = `${file.name.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim() || "cv"}.pdf`;
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
