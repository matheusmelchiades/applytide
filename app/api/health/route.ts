import { connection } from "next/server";

export async function GET() {
  // Read env at request time, not at build time.
  await connection();

  return Response.json({
    ok: true,
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
    region: process.env.VERCEL_REGION ?? "local",
  });
}
