import { after } from "next/server";
import { verifySignature } from "@/lib/signature";
import { extractComments, extractMessages } from "@/lib/webhook-payload";
import { processEvent, processInbound, recordComments, recordMessages } from "@/lib/processor";

export const maxDuration = 60;

/** Meta calls this once when you save the webhook URL in the dashboard. */
export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  if (
    p.get("hub.mode") === "subscribe" &&
    process.env.WEBHOOK_VERIFY_TOKEN &&
    p.get("hub.verify_token") === process.env.WEBHOOK_VERIFY_TOKEN
  ) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/** Every new comment arrives here. Verify -> save -> answer 200 fast -> send DM in background. */
export async function POST(request: Request) {
  const raw = await request.text();
  const ok = verifySignature(raw, request.headers.get("x-hub-signature-256"), [
    process.env.IG_APP_SECRET ?? "",
    process.env.META_APP_SECRET ?? "",
  ]);
  if (!ok) return new Response("Invalid signature", { status: 401 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  // Saved before we answer, so nothing is lost; duplicates (Meta retries) are ignored.
  const ids = await recordComments(extractComments(body));
  const msgIds = await recordMessages(extractMessages(body));

  after(async () => {
    for (const id of ids) {
      try {
        await processEvent(id);
      } catch (e) {
        console.error("processEvent failed", id, e);
      }
    }
    for (const id of msgIds) {
      try {
        await processInbound(id);
      } catch (e) {
        console.error("processInbound failed", id, e);
      }
    }
  });

  return new Response("EVENT_RECEIVED", { status: 200 });
}
