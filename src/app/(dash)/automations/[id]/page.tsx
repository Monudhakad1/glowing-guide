import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireLogin } from "@/lib/auth";
import { getSettings } from "@/lib/account";
import { loadPosts } from "@/lib/posts";
import { AutomationForm } from "@/components/automation-form";
import { deleteAutomation } from "../../actions";
import { StatusBadge } from "@/components/status-badge";

export default async function EditAutomationPage({ params }: PageProps<"/automations/[id]">) {
  await requireLogin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const a = await db.query.automations.findFirst({ where: eq(schema.automations.id, id) });
  if (!a) notFound();

  const [{ posts, error }, s, recent] = await Promise.all([
    loadPosts(),
    getSettings(),
    db.query.events.findMany({
      where: eq(schema.events.automationId, id),
      orderBy: desc(schema.events.id),
      limit: 10,
    }),
  ]);
  // Make sure the chosen post is in the grid even if it's older than the last 30.
  if (a.mediaId && a.triggerType === "post" && !posts.some((p) => p.id === a.mediaId)) {
    posts.unshift({ id: a.mediaId, thumb: a.mediaThumb, permalink: a.mediaPermalink ?? "", caption: a.mediaCaption ?? "", isVideo: false });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/" className="text-sm text-muted hover:text-fg">
          ← Back
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{a.name}</h1>
          <form action={deleteAutomation.bind(null, a.id)}>
            <button className="btn-danger">Delete</button>
          </form>
        </div>
        <p className="mt-1 text-sm text-muted">
          {a.matchedCount} matched · {a.sentCount} DMs sent · {a.clickCount} link clicks · {a.failedCount} failed
          {a.mediaPermalink && (
            <>
              {" · "}
              <a href={a.mediaPermalink} target="_blank" rel="noreferrer" className="underline">
                view post
              </a>
            </>
          )}
        </p>
      </div>

      <AutomationForm
        posts={posts}
        postsError={error}
        username={s?.igUsername}
        initial={{ ...a, lockedThumb: a.triggerType === "next" ? a.mediaThumb : null }}
      />

      <section>
        <h2 className="mb-2 font-medium">Recent people</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted">Nobody has triggered this yet.</p>
        ) : (
          <ul className="card divide-y divide-line">
            {recent.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="font-medium">@{e.fromUsername ?? "unknown"}</span>
                <span className="min-w-0 flex-1 truncate text-muted">“{e.text}”</span>
                {e.clicked && <span className="text-xs text-ok">clicked</span>}
                <StatusBadge status={e.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
