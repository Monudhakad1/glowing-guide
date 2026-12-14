import { z } from "zod";

const commentValue = z.object({
  id: z.string(),
  text: z.string().optional().default(""),
  parent_id: z.string().optional(),
  from: z.object({ id: z.string(), username: z.string().optional() }).optional(),
  media: z.object({ id: z.string(), media_product_type: z.string().optional() }).optional(),
});

const payloadSchema = z.object({
  object: z.string(),
  entry: z
    .array(
      z.object({
        id: z.string(),
        time: z.number().optional(),
        changes: z.array(z.object({ field: z.string(), value: z.unknown() })).optional(),
        messaging: z.array(z.unknown()).optional(),
      }),
    )
    .default([]),
});

export type IncomingComment = {
  accountId: string;
  commentId: string;
  text: string;
  parentId?: string;
  fromId?: string;
  fromUsername?: string;
  mediaId?: string;
  raw: unknown;
};

const messagingItem = z.object({
  sender: z.object({ id: z.string() }),
  recipient: z.object({ id: z.string() }).optional(),
  message: z
    .object({
      mid: z.string(),
      text: z.string().optional(),
      is_echo: z.boolean().optional(),
      quick_reply: z.object({ payload: z.string() }).optional(),
    })
    .optional(),
  postback: z.object({ mid: z.string(), title: z.string().optional(), payload: z.string().optional() }).optional(),
});

export type IncomingMessage = {
  accountId: string;
  mid: string;
  senderId: string;
  text?: string;
  payload?: string;
};

/** DMs and button taps sent TO you (echoes of your own messages are dropped). */
export function extractMessages(body: unknown): IncomingMessage[] {
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success || parsed.data.object !== "instagram") return [];
  const out: IncomingMessage[] = [];
  for (const entry of parsed.data.entry) {
    for (const item of entry.messaging ?? []) {
      const m = messagingItem.safeParse(item);
      if (!m.success) continue;
      const { sender, message, postback } = m.data;
      if (sender.id === entry.id) continue; // sent by you
      if (postback) {
        out.push({ accountId: entry.id, mid: postback.mid, senderId: sender.id, text: postback.title, payload: postback.payload });
      } else if (message && !message.is_echo) {
        out.push({ accountId: entry.id, mid: message.mid, senderId: sender.id, text: message.text, payload: message.quick_reply?.payload });
      }
    }
  }
  return out;
}

/** Pull every "comments" change out of an Instagram webhook payload. */
export function extractComments(body: unknown): IncomingComment[] {
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success || parsed.data.object !== "instagram") return [];
  const out: IncomingComment[] = [];
  for (const entry of parsed.data.entry) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "comments") continue;
      const v = commentValue.safeParse(change.value);
      if (!v.success) continue;
      out.push({
        accountId: entry.id,
        commentId: v.data.id,
        text: v.data.text,
        parentId: v.data.parent_id,
        fromId: v.data.from?.id,
        fromUsername: v.data.from?.username,
        mediaId: v.data.media?.id,
        raw: change.value,
      });
    }
  }
  return out;
}
