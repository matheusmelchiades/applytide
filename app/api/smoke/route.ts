import { timingSafeEqual } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getDb } from "@/lib/firestore";

function isAuthorized(request: Request): boolean {
  const expected = process.env.SMOKE_TOKEN?.trim();
  if (!expected) return false;

  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  try {
    const db = getDb();
    const ref = db.collection("_smoke").doc();
    await ref.set({
      createdAt: FieldValue.serverTimestamp(),
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
    });

    const snap = await ref.get();
    if (!snap.exists) throw new Error("written document not found");

    return Response.json({
      ok: true,
      id: ref.id,
      roundTripMs: Date.now() - started,
    });
  } catch (error) {
    // Log details server-side only; never return stack traces or secrets.
    console.error("smoke test failed", error);
    return Response.json(
      { ok: false, error: "firestore round trip failed" },
      { status: 500 },
    );
  }
}
