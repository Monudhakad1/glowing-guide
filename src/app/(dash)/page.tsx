import Link from "next/link";
import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireLogin } from "@/lib/auth";
import { toggleAutomation } from "./actions";

export default async function HomePage() {
  await requireLogin();
  const list = await db.query.automations.findMany({ orderBy: desc(schema.automations.createdAt) });

  const totals = list.reduce(
    (t, a) => ({
      matched: t.matched + a.matchedCount,
      sent: t.sent + a.sentCount,
      failed: t.failed + a.failedCount,
      clicks: t.clicks + a.clickCount,
    }),
    { matched: 0, sent: 0, failed: 0, clicks: 0 },
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Automations</h1>
          <p className="text-sm text-muted">Comment keyword → automatic DM with your link.</p>
        </div>
        <Link href="/automations/new" className="btn-primary">
          + New automation
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Comments matched" value={totals.matched} />
        <Stat label="DMs sent" value={totals.sent} />
        <Stat label="Link clicks" value={totals.clicks} />
        <Stat label="Failed" value={totals.failed} tone={totals.failed ? "bad" : undefined} />
      </div>

      {list.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <p className="text-lg font-medium">No automations yet</p>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Pick a post, set a keyword like <b>LINK</b>, write your DM — done in under 2 minutes.
          </p>
          <Link href="/automations/new" className="btn-primary mt-5">
            Create your first automation
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((a) => (
            <li key={a.id} className="card flex items-center gap-4 p-3 sm:p-4">
              <Thumb src={a.mediaThumb} type={a.triggerType} />
              <Link href={`/automations/${a.id}`} className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-medium">{a.name}</p>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${a.enabled ? "bg-ok" : "bg-muted"}`} />
                </div>
                <p className="truncate text-sm text-muted">
                  {triggerText(a.triggerType, !!a.mediaId)} ·{" "}
                  {a.anyComment ? "any comment" : a.keywords.map((k) => `“${k}”`).join(", ")}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {a.matchedCount} matched · {a.sentCount} sent · {a.clickCount} clicks
                  {a.failedCount ? ` · ${a.failedCount} failed` : ""}
                </p>
              </Link>
              <form action={toggleAutomation.bind(null, a.id)}>
                <button
                  aria-label={a.enabled ? "Turn off" : "Turn on"}
                  className={`relative h-6 w-11 cursor-pointer rounded-full transition ${a.enabled ? "bg-brand" : "bg-line"}`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      a.enabled ? "left-5.5" : "left-0.5"
                    }`}
                  />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function triggerText(t: string, bound: boolean) {
  if (t === "all") return "All posts";
  if (t === "next") return bound ? "Next post (locked)" : "Next post (waiting)";
  return "One post";
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "bad" }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "bad" ? "text-bad" : ""}`}>{value}</p>
    </div>
  );
}

function Thumb({ src, type }: { src: string | null; type: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />;
  }
  return (
    <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-soft text-xs text-muted">
      {type === "all" ? "ALL" : "NEXT"}
    </div>
  );
}
