import { getUser } from "@/lib/auth/session";
import { addCvFile, CV_MAX_BYTES } from "@/lib/data/cvs";
import { DataError } from "@/lib/data/util";
import { USER_ACTOR } from "@/lib/domain";

/** Upload a CV (PDF) to the signed-in user's private storage. multipart: file, name, note. */
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Not signed in." }, { status: 401 });
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > CV_MAX_BYTES + 64 * 1024) return Response.json({ error: "The file is larger than 4 MB." }, { status: 413 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Send the file as a form upload." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a PDF file." }, { status: 400 });
  const name = String(form.get("name") ?? "").trim() || file.name.replace(/\.pdf$/i, "");
  const note = String(form.get("note") ?? "");
  try {
    const cv = await addCvFile(user.uid, { name, note, bytes: new Uint8Array(await file.arrayBuffer()) }, USER_ACTOR);
    return Response.json({ cv });
  } catch (error) {
    if (error instanceof DataError) return Response.json({ error: error.message }, { status: 400 });
    console.error("cv upload failed", error);
    return Response.json({ error: "Upload failed. Try again." }, { status: 500 });
  }
}
