import { lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { refreshTokenIfDue } from "@/lib/account";
import { processPending } from "@/lib/processor";
import { safeEqual } from "@/lib/crypto";

export const maxDuration = 60;

/**
 * Daily job (vercel.json): refresh the Instagram token + retry waiting comments.
 * Vercel sends "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(header, `Bearer ${secret}`)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const token = await refreshTokenIfDue();
  const pending = await processPending();
  // Privacy policy promise: comment records are kept for 12 months.
  await db.delete(schema.events).where(lt(schema.events.createdAt, new Date(Date.now() - 365 * 86400000)));
  return Response.json({ token, pending });
}
