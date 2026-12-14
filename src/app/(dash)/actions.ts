"use server";

import { eq, not } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireLogin, logout } from "@/lib/auth";
import { connectWithToken, disconnect, getToken, markWebhookSubscribed, refreshTokenIfDue } from "@/lib/account";
import { subscribeWebhooks } from "@/lib/instagram";
import { parseKeywords } from "@/lib/keywords";
import { processPending } from "@/lib/processor";
import { utf8Bytes } from "@/lib/template";

export type FormState = { ok?: boolean; error?: string; message?: string };

const httpUrl = z
  .string()
  .trim()
  .refine((v) => /^https?:\/\/[^\s]+\.[^\s]+/i.test(v), "Link must start with http:// or https://");

const automationSchema = z
  .object({
    id: z.coerce.number().int().positive().optional(),
    name: z.string().trim().min(1, "Give the automation a name").max(80),
    triggerType: z.enum(["post", "all", "next"]),
    mediaId: z.string().trim().optional(),
    mediaPermalink: z.string().trim().optional(),
    mediaThumb: z.string().trim().optional(),
    mediaCaption: z.string().optional(),
    anyComment: z.boolean(),
    keywords: z.array(z.string()),
    dmMessage: z.string().trim().min(1, "DM message cannot be empty"),
    linkUrl: z.union([httpUrl, z.literal("")]),
    linkLabel: z.string().trim().max(20, "Button text: max 20 characters"),
    linkAsButton: z.boolean(),
    publicReplyEnabled: z.boolean(),
    publicReplies: z.array(z.string()),
    followGate: z.boolean(),
    gateMessage: z.string().trim().max(600),
    gateButton: z.string().trim().max(20, "Button text: max 20 characters"),
    followMessage: z.string().trim().max(600),
    followButton: z.string().trim().max(20, "Button text: max 20 characters"),
    enabled: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.triggerType === "post" && !v.mediaId) ctx.addIssue({ code: "custom", message: "Pick a post / reel" });
    if (!v.anyComment && v.keywords.length === 0)
      ctx.addIssue({ code: "custom", message: "Add at least one keyword, or choose “Any comment”" });
    if (utf8Bytes(v.dmMessage) > 900) ctx.addIssue({ code: "custom", message: "DM message is too long (Instagram limit ~1000 bytes)" });
    if (v.publicReplyEnabled && v.publicReplies.length === 0)
      ctx.addIssue({ code: "custom", message: "Add at least one public reply, or turn public reply off" });
    if (v.followGate && !v.linkUrl) ctx.addIssue({ code: "custom", message: "Follow-gate needs a link to send" });
  });

export async function saveAutomation(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireLogin();
  const str = (k: string) => String(fd.get(k) ?? "");
  const parsed = automationSchema.safeParse({
    id: str("id") || undefined,
    name: str("name"),
    triggerType: str("triggerType"),
    mediaId: str("mediaId") || undefined,
    mediaPermalink: str("mediaPermalink") || undefined,
    mediaThumb: str("mediaThumb") || undefined,
    mediaCaption: str("mediaCaption") || undefined,
    anyComment: fd.get("anyComment") === "on",
    keywords: parseKeywords(str("keywords")),
    dmMessage: str("dmMessage"),
    linkUrl: str("linkUrl"),
    linkLabel: str("linkLabel"),
    linkAsButton: fd.get("linkAsButton") === "on",
    publicReplyEnabled: fd.get("publicReplyEnabled") === "on",
    publicReplies: str("publicReplies")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    followGate: fd.get("followGate") === "on",
    gateMessage: str("gateMessage"),
    gateButton: str("gateButton"),
    followMessage: str("followMessage"),
    followButton: str("followButton"),
    enabled: fd.get("enabled") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const v = parsed.data;

  const values = {
    name: v.name,
    triggerType: v.triggerType,
    // "all" has no post; "next" gets its post automatically later.
    mediaId: v.triggerType === "post" ? v.mediaId! : null,
    mediaPermalink: v.triggerType === "post" ? v.mediaPermalink ?? null : null,
    mediaThumb: v.triggerType === "post" ? v.mediaThumb ?? null : null,
    mediaCaption: v.triggerType === "post" ? v.mediaCaption ?? null : null,
    anyComment: v.anyComment,
    keywords: v.anyComment ? [] : v.keywords,
    dmMessage: v.dmMessage,
    linkUrl: v.linkUrl || null,
    linkLabel: v.linkLabel || null,
    linkAsButton: v.linkAsButton,
    publicReplyEnabled: v.publicReplyEnabled,
    publicReplies: v.publicReplies,
    followGate: v.followGate,
    gateMessage: v.gateMessage || null,
    gateButton: v.gateButton || null,
    followMessage: v.followMessage || null,
    followButton: v.followButton || null,
    enabled: v.enabled,
  };

  if (v.id) {
    const existing = await db.query.automations.findFirst({ where: eq(schema.automations.id, v.id) });
    if (!existing) return { error: "Automation not found" };
    // Keep the post a "next post" automation already locked onto.
    if (existing.triggerType === "next" && v.triggerType === "next" && existing.mediaId) {
      Object.assign(values, {
        mediaId: existing.mediaId,
        mediaPermalink: existing.mediaPermalink,
        mediaThumb: existing.mediaThumb,
        mediaCaption: existing.mediaCaption,
      });
    }
    await db.update(schema.automations).set(values).where(eq(schema.automations.id, v.id));
  } else {
    await db.insert(schema.automations).values(values);
  }
  revalidatePath("/");
  redirect("/");
}

export async function toggleAutomation(id: number) {
  await requireLogin();
  await db
    .update(schema.automations)
    .set({ enabled: not(schema.automations.enabled) })
    .where(eq(schema.automations.id, id));
  revalidatePath("/");
}

export async function deleteAutomation(id: number) {
  await requireLogin();
  await db.delete(schema.automations).where(eq(schema.automations.id, id));
  revalidatePath("/");
  redirect("/");
}

// ---------------- settings ----------------

export async function saveToken(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireLogin();
  const token = String(fd.get("token") ?? "").trim();
  if (token.length < 20) return { error: "Paste the full access token" };
  try {
    const me = await connectWithToken(token);
    revalidatePath("/", "layout");
    return { ok: true, message: `Connected as @${me.username}` };
  } catch (e) {
    return { error: `Instagram rejected this token: ${e instanceof Error ? e.message : e}` };
  }
}

export async function subscribeAction(): Promise<FormState> {
  await requireLogin();
  const auth = await getToken();
  if (!auth) return { error: "Connect Instagram first" };
  try {
    await subscribeWebhooks(auth.token, auth.igUserId);
    await markWebhookSubscribed();
    revalidatePath("/settings");
    return { ok: true, message: "Webhooks turned on for your account" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export async function refreshAction(): Promise<FormState> {
  await requireLogin();
  const r = await refreshTokenIfDue(true);
  revalidatePath("/settings");
  return r.refreshed ? { ok: true, message: "Token refreshed for 60 more days" } : { error: r.reason };
}

export async function disconnectAction() {
  await requireLogin();
  await disconnect();
  revalidatePath("/", "layout");
}

export async function retryPendingAction(): Promise<FormState> {
  await requireLogin();
  const r = await processPending();
  revalidatePath("/activity");
  const summary = Object.entries(r)
    .map(([k, n]) => `${n} ${k}`)
    .join(", ");
  return { ok: true, message: summary || "Nothing waiting" };
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
