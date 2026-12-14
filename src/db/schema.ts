import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/** Single row (id = 1): your connected Instagram account. */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  igUserId: text("ig_user_id"),
  igUsername: text("ig_username"),
  igName: text("ig_name"),
  igProfilePic: text("ig_profile_pic"),
  accessTokenEnc: text("access_token_enc"),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  tokenRefreshedAt: timestamp("token_refreshed_at", { withTimezone: true }),
  tokenError: text("token_error"),
  webhookSubscribedAt: timestamp("webhook_subscribed_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type TriggerType = "post" | "all" | "next";

export const automations = pgTable("automations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  triggerType: text("trigger_type").$type<TriggerType>().notNull(),
  /** For "post": chosen media. For "next": filled in when the next post gets its first comment. */
  mediaId: text("media_id"),
  mediaPermalink: text("media_permalink"),
  mediaThumb: text("media_thumb"),
  mediaCaption: text("media_caption"),
  anyComment: boolean("any_comment").default(false).notNull(),
  keywords: text("keywords").array().default([]).notNull(),
  dmMessage: text("dm_message").notNull(),
  linkUrl: text("link_url"),
  linkLabel: text("link_label"),
  linkAsButton: boolean("link_as_button").default(false).notNull(),
  publicReplyEnabled: boolean("public_reply_enabled").default(false).notNull(),
  publicReplies: text("public_replies").array().default([]).notNull(),
  /** Follow-gate: first DM has a button; link is sent only if the person follows you. */
  followGate: boolean("follow_gate").default(false).notNull(),
  gateMessage: text("gate_message"),
  gateButton: text("gate_button"),
  followMessage: text("follow_message"),
  followButton: text("follow_button"),
  matchedCount: integer("matched_count").default(0).notNull(),
  sentCount: integer("sent_count").default(0).notNull(),
  failedCount: integer("failed_count").default(0).notNull(),
  clickCount: integer("click_count").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type EventStatus = "received" | "sent" | "failed" | "skipped";

/** One row per Instagram comment we received. comment_id is UNIQUE => dedupe. */
export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  commentId: text("comment_id").notNull().unique(),
  mediaId: text("media_id"),
  fromId: text("from_id"),
  fromUsername: text("from_username"),
  text: text("text"),
  status: text("status").$type<EventStatus>().default("received").notNull(),
  reason: text("reason"),
  automationId: integer("automation_id"),
  dmSent: boolean("dm_sent").default(false).notNull(),
  publicReplySent: boolean("public_reply_sent").default(false).notNull(),
  clicked: boolean("clicked").default(false).notNull(),
  attempts: integer("attempts").default(0).notNull(),
  payload: jsonb("payload"),
  /** Follow-gate progress: asked (button sent) -> need_follow -> done (link sent). */
  gateState: text("gate_state").$type<GateState>(),
  gateChecks: integer("gate_checks").default(0).notNull(),
  /** Instagram-scoped ID used for DMs (from the person's reply / button tap). */
  igsid: text("igsid"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
});

export type GateState = "asked" | "need_follow" | "done";

/** Incoming DMs / button taps (messages + messaging_postbacks webhooks). mid UNIQUE => dedupe. */
export const inbound = pgTable("inbound", {
  id: serial("id").primaryKey(),
  mid: text("mid").notNull().unique(),
  senderId: text("sender_id").notNull(),
  text: text("text"),
  payload: text("payload"),
  status: text("status").$type<"received" | "done" | "ignored" | "failed">().default("received").notNull(),
  reason: text("reason"),
  eventId: integer("event_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Automation = typeof automations.$inferSelect;
export type EventRow = typeof events.$inferSelect;
export type Settings = typeof settings.$inferSelect;
