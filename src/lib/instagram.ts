/**
 * Thin client for the official Instagram API with Instagram Login (graph.instagram.com).
 * Docs: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login
 */
export const IG_API_VERSION = process.env.IG_API_VERSION || "v27.0";
// IG_GRAPH_HOST is only for local testing against a mock server.
const BASE = `${process.env.IG_GRAPH_HOST || "https://graph.instagram.com"}/${IG_API_VERSION}`;

export class InstagramError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: number,
    public subcode?: number,
  ) {
    super(message);
  }
  /** Token expired / revoked / permission removed. */
  get isAuthError() {
    return this.code === 190 || this.status === 401;
  }
  /** Rate limited or temporary server problem -> worth retrying later. */
  get isRetryable() {
    return (
      this.status >= 500 ||
      this.status === 429 ||
      [1, 2, 4, 17, 32, 613].includes(this.code ?? -1)
    );
  }
}

async function call<T>(
  method: "GET" | "POST",
  path: string,
  token: string,
  opts: { query?: Record<string, string>; body?: unknown } = {},
): Promise<T> {
  const url = new URL(path.startsWith("http") ? path : `${BASE}${path}`);
  for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || json.error) {
    const err = (json.error ?? {}) as { message?: string; code?: number; error_subcode?: number };
    throw new InstagramError(err.message ?? `Instagram API HTTP ${res.status}`, res.status, err.code, err.error_subcode);
  }
  return json as T;
}

export type IgProfile = { user_id: string; id: string; username: string; name?: string; profile_picture_url?: string };

export function getMe(token: string) {
  return call<IgProfile>("GET", "/me", token, {
    query: { fields: "user_id,username,name,profile_picture_url" },
  });
}

export type IgMedia = {
  id: string;
  caption?: string;
  media_type: string;
  media_product_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
};

export async function listMedia(token: string, limit = 24): Promise<IgMedia[]> {
  const res = await call<{ data: IgMedia[] }>("GET", "/me/media", token, {
    query: {
      fields: "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp",
      limit: String(limit),
    },
  });
  return res.data;
}

export function getMedia(token: string, mediaId: string) {
  return call<IgMedia>("GET", `/${encodeURIComponent(mediaId)}`, token, {
    query: { fields: "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp" },
  });
}

export function thumbOf(m: Pick<IgMedia, "media_type" | "thumbnail_url" | "media_url">) {
  return m.media_type === "VIDEO" ? m.thumbnail_url ?? null : m.media_url ?? m.thumbnail_url ?? null;
}

/** Private reply = sendMessage with recipient { comment_id }: one DM per comment, within 7 days. */
export type Recipient = { comment_id: string } | { id: string };
export type QuickReply = { title: string; payload: string };

/** Generic send: to a comment (private reply) or to a person (IGSID, inside the 24h window). */
export function sendMessage(token: string, igUserId: string, recipient: Recipient, message: Record<string, unknown>) {
  return call<{ recipient_id: string; message_id: string }>("POST", `/${igUserId}/messages`, token, {
    body: { recipient, message },
  });
}

export function textWithQuickReplies(text: string, replies: QuickReply[]) {
  return {
    text,
    quick_replies: replies.map((r) => ({ content_type: "text", title: r.title.slice(0, 20), payload: r.payload })),
  };
}

/** Generic template card: title (80) + optional subtitle (80) + up to 3 buttons. */
type TemplateButton = { type: "postback"; title: string; payload: string } | { type: "web_url"; title: string; url: string };

/** Button template: full text (max 640) with buttons below, like ManyChat DMs. */
export function buttonMessage(text: string, buttons: TemplateButton[]) {
  return {
    attachment: {
      type: "template",
      payload: {
        template_type: "button",
        text: text.slice(0, 640),
        buttons: buttons.map((b) => ({ ...b, title: b.title.slice(0, 20) })),
      },
    },
  };
}

export function card(
  text: string,
  buttons: ({ type: "postback"; title: string; payload: string } | { type: "web_url"; title: string; url: string })[],
) {
  // Split at a word boundary: title (max 80) + subtitle (max 80).
  let cut = text.length <= 80 ? text.length : text.lastIndexOf(" ", 80);
  if (cut < 40) cut = Math.min(80, text.length);
  const title = text.slice(0, cut).trim();
  const rest = text.slice(cut).trim();
  const subtitle = rest ? (rest.length <= 80 ? rest : rest.slice(0, 79) + "…") : undefined;
  return {
    attachment: {
      type: "template",
      payload: {
        template_type: "generic",
        elements: [{ title, ...(subtitle ? { subtitle } : {}), buttons: buttons.map((b) => ({ ...b, title: b.title.slice(0, 20) })) }],
      },
    },
  };
}

export type IgUserProfile = {
  id: string;
  username?: string;
  name?: string | null;
  is_user_follow_business?: boolean;
  is_business_follow_user?: boolean;
};

/** Needs the person to have messaged you / tapped a button first (Meta "user consent"). */
export function getUserProfile(token: string, igsid: string) {
  return call<IgUserProfile>("GET", `/${encodeURIComponent(igsid)}`, token, {
    query: { fields: "username,name,is_user_follow_business,is_business_follow_user" },
  });
}

/** Public reply under the comment. */
export function replyToComment(token: string, commentId: string, message: string) {
  return call<{ id: string }>("POST", `/${encodeURIComponent(commentId)}/replies`, token, {
    query: { message },
  });
}

/** Turn on webhooks for this account. */
export function subscribeWebhooks(token: string, igUserId: string, fields = ["comments", "messages", "messaging_postbacks"]) {
  return call<{ success: boolean }>("POST", `/${igUserId}/subscribed_apps`, token, {
    query: { subscribed_fields: fields.join(",") },
  });
}

/** Long-lived token -> new 60-day token. Only works if token is >= 24h old and not expired. */
export async function refreshLongLivedToken(token: string) {
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", token);
  const res = await fetch(url, { cache: "no-store" });
  const json = (await res.json()) as { access_token?: string; expires_in?: number; error?: { message: string; code?: number } };
  if (!res.ok || !json.access_token) {
    throw new InstagramError(json.error?.message ?? "Token refresh failed", res.status, json.error?.code);
  }
  return { token: json.access_token, expiresIn: json.expires_in ?? 60 * 24 * 3600 };
}
