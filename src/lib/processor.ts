import "server-only";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, not, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Automation, EventRow } from "@/db/schema";
import { getSettings, getToken, markTokenError } from "./account";
import {
  buttonMessage,
  card,
  getMedia,
  getUserProfile,
  InstagramError,
  replyToComment,
  sendMessage,
  textWithQuickReplies,
  thumbOf,
  type IgUserProfile,
  type Recipient,
} from "./instagram";
import { chooseAutomation } from "./matcher";
import { DEFAULT_FOLLOW_MESSAGE, DEFAULT_GATE_MESSAGE, pickRandom, render, utf8Bytes } from "./template";
import type { IncomingComment, IncomingMessage } from "./webhook-payload";

const { events, automations, inbound } = schema;
const SEVEN_DAYS = 7 * 24 * 3600 * 1000;
const MAX_ATTEMPTS = 5;
/** Meta allows 750 private replies/hour per account; we stay below it. */
const HOURLY_DM_CAP = 700;

export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** Save incoming comments. Duplicate comment IDs are ignored (Meta retries webhooks). Returns new event IDs. */
export async function recordComments(comments: IncomingComment[]): Promise<number[]> {
  if (!comments.length) return [];
  const rows = await db
    .insert(events)
    .values(
      comments.map((c) => ({
        commentId: c.commentId,
        mediaId: c.mediaId ?? null,
        fromId: c.fromId ?? null,
        fromUsername: c.fromUsername ?? null,
        text: c.text,
        payload: { accountId: c.accountId, parentId: c.parentId ?? null, value: c.raw },
      })),
    )
    .onConflictDoNothing({ target: events.commentId })
    .returning({ id: events.id });
  return rows.map((r) => r.id);
}

/** Atomically claim an event so two runs never process the same comment at once. */
async function claim(eventId: number): Promise<EventRow | null> {
  const [row] = await db
    .update(events)
    .set({ attempts: sql`${events.attempts} + 1`, processedAt: new Date() })
    .where(
      and(
        eq(events.id, eventId),
        eq(events.status, "received"),
        or(isNull(events.processedAt), lt(events.processedAt, new Date(Date.now() - 2 * 60 * 1000))),
      ),
    )
    .returning();
  return row ?? null;
}

async function finish(id: number, status: EventRow["status"], reason: string | null, extra: Partial<EventRow> = {}) {
  await db.update(events).set({ status, reason, processedAt: new Date(), ...extra }).where(eq(events.id, id));
}

async function bump(automationId: number, col: "matchedCount" | "sentCount" | "failedCount") {
  await db
    .update(automations)
    .set({ [col]: sql`${automations[col]} + 1` })
    .where(eq(automations.id, automationId));
}

type Msg = Record<string, unknown>;

/**
 * Instagram only documents plain text for private replies; buttons may or may not be accepted.
 * We try the nicest format first and fall back to the next one if Instagram refuses it.
 */
async function sendFirstWorking(token: string, igUserId: string, recipient: Recipient, options: Msg[]) {
  let last: unknown;
  for (const message of options) {
    try {
      return await sendMessage(token, igUserId, recipient, message);
    } catch (e) {
      if (e instanceof InstagramError && (e.isAuthError || e.isRetryable)) throw e;
      last = e;
    }
  }
  throw last;
}

function gateOptions(text: string, buttonTitle: string, eventId: number): Msg[] {
  const payload = `GATE:${eventId}`;
  const asCard = card(text, [{ type: "postback", title: buttonTitle, payload }]);
  const asQuickReply = textWithQuickReplies(text, [{ title: buttonTitle, payload }]);
  const asButton = buttonMessage(text, [{ type: "postback", title: buttonTitle, payload }]);
  // Button template first (text + button, like ManyChat), then fallbacks.
  return text.length <= 80 ? [asButton, asCard, asQuickReply, { text }] : [asButton, asQuickReply, asCard, { text }];
}

function linkOptions(a: Automation, username: string | null, eventId: number): Msg[] {
  const opts: Msg[] = [];
  const short = render(a.dmMessage, { username });
  // Link always goes as a button card when it fits; otherwise as text with the tracked link.
  if (a.linkUrl && (a.linkAsButton || a.followGate) && short.length <= 640) {
    opts.push(buttonMessage(short, [{ type: "web_url", title: a.linkLabel || "Open link", url: `${appUrl()}/r/${eventId}` }]));
  }
  if (a.linkUrl && (a.linkAsButton || a.followGate) && short.length <= 160) {
    opts.push(card(short, [{ type: "web_url", title: a.linkLabel || "Open link", url: `${appUrl()}/r/${eventId}` }]));
  }
  opts.push({ text: buildDmText(a, username, eventId) });
  return opts;
}

function buildDmText(a: Automation, username: string | null, eventId: number) {
  let text = render(a.dmMessage, { username });
  if (a.linkUrl) {
    const tracked = `${appUrl()}/r/${eventId}`;
    text += `\n\n${a.linkLabel ? `${a.linkLabel}: ` : ""}${tracked}`;
  }
  while (utf8Bytes(text) > 1000) text = text.slice(0, -1);
  return text;
}

export async function processEvent(eventId: number): Promise<string> {
  const ev = await claim(eventId);
  if (!ev) return "already processed / in progress";

  const settings = await getSettings();
  const auth = await getToken();
  if (!settings || !auth) {
    await finish(ev.id, "failed", "Instagram not connected");
    return "not connected";
  }
  const payload = (ev.payload ?? {}) as { accountId?: string; parentId?: string | null };

  // ---- skip rules ----
  if (payload.accountId && payload.accountId !== auth.igUserId) {
    await finish(ev.id, "skipped", "Comment is for a different Instagram account");
    return "skipped";
  }
  if ((ev.fromId && ev.fromId === auth.igUserId) || (ev.fromUsername && ev.fromUsername === settings.igUsername)) {
    await finish(ev.id, "skipped", "Your own comment (loop protection)");
    return "skipped";
  }
  if (payload.parentId) {
    await finish(ev.id, "skipped", "Reply inside a thread, not a top-level comment");
    return "skipped";
  }
  if (Date.now() - ev.createdAt.getTime() > SEVEN_DAYS) {
    await finish(ev.id, "skipped", "Older than 7 days (Instagram limit)");
    return "skipped";
  }

  // ---- find automation ----
  let automation: Automation | null = null;
  if (ev.automationId) {
    automation = (await db.query.automations.findFirst({ where: eq(automations.id, ev.automationId) })) ?? null;
  } else {
    const all = await db.query.automations.findMany({ where: eq(automations.enabled, true), orderBy: asc(automations.id) });
    let mediaTime: Date | null = null;
    if (ev.mediaId && all.some((a) => a.triggerType === "next" && !a.mediaId)) {
      try {
        mediaTime = new Date((await getMedia(auth.token, ev.mediaId)).timestamp);
      } catch {
        mediaTime = null;
      }
    }
    automation = chooseAutomation(
      { text: ev.text ?? "", mediaId: ev.mediaId ?? undefined },
      all,
      (a) => !!mediaTime && mediaTime > a.createdAt,
    );
    if (!automation) {
      await finish(ev.id, "skipped", "No automation / keyword matched");
      return "no match";
    }
    // "Next post" automation: lock it to this post now.
    if (automation.triggerType === "next" && !automation.mediaId && ev.mediaId) {
      let extra = {};
      try {
        const m = await getMedia(auth.token, ev.mediaId);
        extra = { mediaPermalink: m.permalink, mediaThumb: thumbOf(m), mediaCaption: m.caption ?? null };
      } catch {}
      await db.update(automations).set({ mediaId: ev.mediaId, ...extra }).where(and(eq(automations.id, automation.id), isNull(automations.mediaId)));
    }
    await db.update(events).set({ automationId: automation.id }).where(eq(events.id, ev.id));
    await bump(automation.id, "matchedCount");
  }
  if (!automation) {
    await finish(ev.id, "skipped", "Automation was deleted");
    return "skipped";
  }

  // ---- hourly safety cap ----
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(events)
    .where(and(eq(events.dmSent, true), gte(events.processedAt, new Date(Date.now() - 3600 * 1000))));
  if (n >= HOURLY_DM_CAP) {
    await db.update(events).set({ reason: "Hourly limit reached, will retry" }).where(eq(events.id, ev.id));
    return "rate limited";
  }

  try {
    // ---- DM (private reply) — never sent twice ----
    if (!ev.dmSent) {
      const username = ev.fromUsername;
      const recipient = { comment_id: ev.commentId };
      if (automation.followGate) {
        // Step 1 of follow-gate: ask them to tap a button / reply (this gives Meta "consent"
        // so we can check if they follow you).
        const text = render(automation.gateMessage || DEFAULT_GATE_MESSAGE, { username, me: settings.igUsername });
        await sendFirstWorking(auth.token, auth.igUserId, recipient, gateOptions(text, automation.gateButton || "Send me the link", ev.id));
        await db.update(events).set({ dmSent: true, gateState: "asked" }).where(eq(events.id, ev.id));
      } else {
        await sendFirstWorking(auth.token, auth.igUserId, recipient, linkOptions(automation, username, ev.id));
        await db.update(events).set({ dmSent: true }).where(eq(events.id, ev.id));
      }
      await bump(automation.id, "sentCount");
    }

    // ---- public reply (optional, best effort) ----
    let note: string | null = null;
    if (automation.publicReplyEnabled && !ev.publicReplySent) {
      const variant = pickRandom(automation.publicReplies.filter((r) => r.trim()));
      if (variant) {
        try {
          await replyToComment(auth.token, ev.commentId, render(variant, { username: ev.fromUsername }));
          await db.update(events).set({ publicReplySent: true }).where(eq(events.id, ev.id));
        } catch (e) {
          note = `DM sent, public reply failed: ${e instanceof Error ? e.message : e}`;
        }
      }
    }
    await finish(ev.id, "sent", note);
    return "sent";
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (e instanceof InstagramError && e.isAuthError) await markTokenError(msg);
    const retry = e instanceof InstagramError && e.isRetryable && ev.attempts < MAX_ATTEMPTS;
    if (retry) {
      await db.update(events).set({ reason: `Will retry: ${msg}` }).where(eq(events.id, ev.id));
      return "retry later";
    }
    await finish(ev.id, "failed", msg);
    await bump(automation.id, "failedCount");
    return "failed";
  }
}

/** Retry comments that are still waiting (crashed run, rate limit, temporary error). */
export async function processPending(limit = 50) {
  const pending = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.status, "received"), gte(events.createdAt, new Date(Date.now() - SEVEN_DAYS))))
    .orderBy(asc(events.id))
    .limit(limit);
  const results: Record<string, number> = {};
  for (const { id } of pending) {
    const r = await processEvent(id);
    results[r] = (results[r] ?? 0) + 1;
  }
  return results;
}

// ======================= Follow-gate: DMs & button taps =======================

const MAX_GATE_CHECKS = 15;

/** Save incoming DMs / button taps. Duplicate message IDs are ignored. Returns new row IDs. */
export async function recordMessages(msgs: IncomingMessage[]): Promise<number[]> {
  if (!msgs.length) return [];
  const rows = await db
    .insert(inbound)
    .values(msgs.map((m) => ({ mid: m.mid, senderId: m.senderId, text: m.text ?? null, payload: m.payload ?? null })))
    .onConflictDoNothing({ target: inbound.mid })
    .returning({ id: inbound.id });
  return rows.map((r) => r.id);
}

async function doneInbound(id: number, status: "done" | "ignored" | "failed", reason: string | null, eventId?: number) {
  await db.update(inbound).set({ status, reason, eventId: eventId ?? null }).where(eq(inbound.id, id));
}

/** Which comment/automation is this DM about? Button payload first, otherwise the person's latest pending gate. */
async function findGateEvent(senderId: string, payload: string | null, profile: () => Promise<IgUserProfile | null>) {
  const m = payload?.match(/^GATE:(\d+)$/);
  if (m) {
    const ev = await db.query.events.findFirst({ where: eq(events.id, Number(m[1])) });
    if (ev?.gateState) return ev;
  }
  const since = new Date(Date.now() - SEVEN_DAYS);
  const pending = and(isNotNull(events.gateState), not(eq(events.gateState, "done")), gte(events.createdAt, since));
  const byId = await db.query.events.findFirst({
    where: and(pending, or(eq(events.igsid, senderId), eq(events.fromId, senderId))),
    orderBy: desc(events.id),
  });
  if (byId) return byId;
  const p = await profile();
  if (!p?.username) return null;
  return (
    (await db.query.events.findFirst({
      where: and(pending, eq(events.fromUsername, p.username)),
      orderBy: desc(events.id),
    })) ?? null
  );
}

export async function processInbound(inboundId: number): Promise<string> {
  // Claim the row so it's handled once.
  const [msg] = await db
    .update(inbound)
    .set({ status: "done" })
    .where(and(eq(inbound.id, inboundId), eq(inbound.status, "received")))
    .returning();
  if (!msg) return "already handled";

  const settings = await getSettings();
  const auth = await getToken();
  if (!settings || !auth) {
    await doneInbound(msg.id, "failed", "Instagram not connected");
    return "not connected";
  }
  if (msg.senderId === auth.igUserId) {
    await doneInbound(msg.id, "ignored", "Own message");
    return "ignored";
  }

  let cachedProfile: IgUserProfile | null | undefined;
  const profile = async () => {
    if (cachedProfile === undefined) {
      try {
        cachedProfile = await getUserProfile(auth.token, msg.senderId);
      } catch (e) {
        if (e instanceof InstagramError && e.isAuthError) throw e;
        cachedProfile = null;
      }
    }
    return cachedProfile;
  };

  try {
    const ev = await findGateEvent(msg.senderId, msg.payload, profile);
    if (!ev) {
      await doneInbound(msg.id, "ignored", "Not related to a follow-gate");
      return "ignored";
    }
    const a = ev.automationId ? await db.query.automations.findFirst({ where: eq(automations.id, ev.automationId) }) : null;
    if (!a) {
      await doneInbound(msg.id, "ignored", "Automation deleted", ev.id);
      return "ignored";
    }
    if (ev.gateState === "done") {
      await doneInbound(msg.id, "ignored", "Link already sent", ev.id);
      return "ignored";
    }
    if (ev.gateChecks >= MAX_GATE_CHECKS) {
      await doneInbound(msg.id, "ignored", "Too many follow checks", ev.id);
      return "ignored";
    }

    await db
      .update(events)
      .set({ igsid: msg.senderId, gateChecks: sql`${events.gateChecks} + 1` })
      .where(eq(events.id, ev.id));

    const p = await profile();
    const to = { id: msg.senderId };
    if (!p) {
      // Meta only lets us read follow status after the person has *messaged* us. A button tap
      // may not count, so ask them to type a reply; that reply comes back here and we check again.
      if (msg.payload) {
        await sendMessage(auth.token, auth.igUserId, to, { text: "Bas ek reply karo (jaise LINK) aur main turant check karke link bhej dunga 🙂" }).catch(() => {});
      }
      await doneInbound(msg.id, "failed", "Could not read follower status (asked them to reply)", ev.id);
      return "failed";
    }

    if (p.is_user_follow_business) {
      await sendFirstWorking(auth.token, auth.igUserId, to, linkOptions(a, ev.fromUsername, ev.id));
      await db.update(events).set({ gateState: "done", reason: "Follows you → link sent" }).where(eq(events.id, ev.id));
      await doneInbound(msg.id, "done", "Follows → link sent", ev.id);
      return "link sent";
    }

    const text = render(a.followMessage || DEFAULT_FOLLOW_MESSAGE, { username: ev.fromUsername, me: settings.igUsername });
    await sendFirstWorking(auth.token, auth.igUserId, to, gateOptions(text, a.followButton || "Followed ✅", ev.id));
    await db.update(events).set({ gateState: "need_follow", reason: "Not following yet → asked to follow" }).where(eq(events.id, ev.id));
    await doneInbound(msg.id, "done", "Not following → asked to follow", ev.id);
    return "asked to follow";
  } catch (e) {
    const err = e instanceof Error ? e.message : String(e);
    if (e instanceof InstagramError && e.isAuthError) await markTokenError(err);
    await doneInbound(msg.id, "failed", err);
    return "failed";
  }
}
