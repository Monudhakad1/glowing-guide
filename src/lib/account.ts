import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { decrypt, encrypt } from "./crypto";
import { getMe, refreshLongLivedToken, InstagramError } from "./instagram";

const ID = 1;

export async function getSettings() {
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.id, ID) });
  return row ?? null;
}

export async function getToken(): Promise<{ token: string; igUserId: string } | null> {
  const s = await getSettings();
  if (!s?.accessTokenEnc || !s.igUserId) return null;
  return { token: decrypt(s.accessTokenEnc), igUserId: s.igUserId };
}

async function upsert(values: Partial<typeof schema.settings.$inferInsert>) {
  await db
    .insert(schema.settings)
    .values({ id: ID, ...values, updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.settings.id, set: { ...values, updatedAt: new Date() } });
}

/** Save a pasted long-lived token after checking it works. */
export async function connectWithToken(token: string) {
  const me = await getMe(token);
  await upsert({
    igUserId: me.user_id ?? me.id,
    igUsername: me.username,
    igName: me.name ?? null,
    igProfilePic: me.profile_picture_url ?? null,
    accessTokenEnc: encrypt(token),
    // Tokens generated in the Meta dashboard are long-lived (60 days). We refresh daily anyway.
    tokenExpiresAt: new Date(Date.now() + 60 * 24 * 3600 * 1000),
    tokenRefreshedAt: new Date(),
    tokenError: null,
  });
  return me;
}

export async function markWebhookSubscribed() {
  await upsert({ webhookSubscribedAt: new Date() });
}

export async function markTokenError(message: string) {
  await upsert({ tokenError: message });
}

export async function disconnect() {
  await upsert({
    accessTokenEnc: null,
    tokenExpiresAt: null,
    tokenError: null,
    webhookSubscribedAt: null,
  });
}

/** Refresh if the token is at least 24h old. Safe to call every day. */
export async function refreshTokenIfDue(force = false) {
  const s = await getSettings();
  if (!s?.accessTokenEnc) return { refreshed: false, reason: "not connected" };
  const ageMs = Date.now() - (s.tokenRefreshedAt?.getTime() ?? 0);
  if (!force && ageMs < 24 * 3600 * 1000) return { refreshed: false, reason: "token is less than 24h old" };
  try {
    const { token, expiresIn } = await refreshLongLivedToken(decrypt(s.accessTokenEnc));
    await upsert({
      accessTokenEnc: encrypt(token),
      tokenExpiresAt: new Date(Date.now() + expiresIn * 1000),
      tokenRefreshedAt: new Date(),
      tokenError: null,
    });
    return { refreshed: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (e instanceof InstagramError && e.isAuthError) await markTokenError(msg);
    return { refreshed: false, reason: msg };
  }
}

export function daysUntil(d: Date | null | undefined) {
  return d ? Math.round((d.getTime() - Date.now()) / 86400000) : null;
}
