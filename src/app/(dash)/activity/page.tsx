import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireLogin } from "@/lib/auth";
import { StatusBadge } from "@/components/status-badge";
import { RetryButton } from "./retry-button";

const FILTERS = ["all", "sent", "failed", "skipped", "received"] as const;

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  await requireLogin();
  const sp = await searchParams;
  const filter = FILTERS.includes(sp.s as (typeof FILTERS)[number]) ? (sp.s as (typeof FILTERS)[number]) : "all";

  const [rows, autos] = await Promise.all([
    db.query.events.findMany({
      where: filter === "all" ? undefined : eq(schema.events.status, filter),
      orderBy: desc(schema.events.id),
      limit: 200,
    }),
    db.query.automations.findMany({ columns: { id: true, name: true } }),
  ]);
  const nameOf = new Map(autos.map((a) => [a.id, a.name]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
          <p className="text-sm text-muted">Every comment that reached your account (latest 200).</p>
        </div>
        <div className="flex gap-2">
          <RetryButton />
          <a href="/activity/export" className="btn-ghost">
            Export CSV
          </a>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={f === "all" ? "/activity" : `/activity?s=${f}`}
            className={`rounded-lg px-3 py-1.5 text-sm capitalize ${filter === f ? "bg-card font-medium shadow-sm" : "text-muted hover:text-fg"}`}
          >
            {f === "received" ? "waiting" : f}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="card px-6 py-12 text-center text-sm text-muted">
          Nothing here yet. Comment on your post from another account to test.
        </div>
      ) : (
        <ul className="card divide-y divide-line">
          {rows.map((e) => (
            <li key={e.id} className="px-4 py-3 text-sm">
              <div className="flex items-center gap-2">
                <a
                  href={e.fromUsername ? `https://instagram.com/${e.fromUsername}` : undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium hover:underline"
                >
                  @{e.fromUsername ?? "unknown"}
                </a>
                <span className="text-xs text-muted">{fmt(e.createdAt)}</span>
                <span className="ml-auto flex items-center gap-2">
                  {e.clicked && <span className="text-xs text-ok">clicked link</span>}
                  <StatusBadge status={e.status} />
                </span>
              </div>
              <p className="mt-1 text-muted">“{e.text}”</p>
              <p className="mt-1 text-xs text-muted">
                {e.automationId ? `→ ${nameOf.get(e.automationId) ?? "deleted automation"}` : ""}
                {e.dmSent ? " · DM sent" : ""}
                {e.gateState ? ` · follow-gate: ${GATE_LABEL[e.gateState]}` : ""}
                {e.publicReplySent ? " · public reply" : ""}
                {e.reason ? ` · ${e.reason}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const GATE_LABEL = { asked: "button sent", need_follow: "not following yet", done: "follows → link sent" } as const;

function fmt(d: Date) {
  return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
