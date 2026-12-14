import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const { events, automations } = schema;

/** Tracked link inside the DM: counts the click, then sends the person to your real link. */
export async function GET(_req: Request, ctx: RouteContext<"/r/[id]">) {
  const { id } = await ctx.params;
  const eventId = Number(id);
  if (!Number.isInteger(eventId) || eventId <= 0) return new Response("Not found", { status: 404 });

  const ev = await db.query.events.findFirst({ where: eq(events.id, eventId) });
  if (!ev?.automationId) return new Response("Not found", { status: 404 });
  const a = await db.query.automations.findFirst({ where: eq(automations.id, ev.automationId) });
  if (!a?.linkUrl) return new Response("Not found", { status: 404 });

  // Count unique clicks (first click per person/comment).
  const first = await db
    .update(events)
    .set({ clicked: true })
    .where(and(eq(events.id, eventId), eq(events.clicked, false)))
    .returning({ id: events.id });
  if (first.length) {
    await db.update(automations).set({ clickCount: sql`${automations.clickCount} + 1` }).where(eq(automations.id, a.id));
  }
  return Response.redirect(a.linkUrl, 302);
}
