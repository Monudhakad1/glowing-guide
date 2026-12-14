import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { isLoggedIn } from "@/lib/auth";

function csv(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
}

/** Contacts = everyone who commented, with what happened. */
export async function GET() {
  if (!(await isLoggedIn())) return new Response("Unauthorized", { status: 401 });
  const rows = await db.query.events.findMany({ orderBy: desc(schema.events.id) });
  const autos = new Map((await db.query.automations.findMany({ columns: { id: true, name: true } })).map((a) => [a.id, a.name]));
  const header = ["date", "username", "instagram_user_id", "comment", "automation", "status", "dm_sent", "clicked", "reason"];
  const lines = rows.map((e) =>
    [
      e.createdAt.toISOString(),
      e.fromUsername,
      e.fromId,
      e.text,
      e.automationId ? autos.get(e.automationId) : "",
      e.status,
      e.dmSent,
      e.clicked,
      e.reason,
    ]
      .map(csv)
      .join(","),
  );
  return new Response([header.join(","), ...lines].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
