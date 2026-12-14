import type { Automation } from "@/db/schema";
import { matchesAny } from "./keywords";

type Candidate = Pick<Automation, "id" | "enabled" | "triggerType" | "mediaId" | "anyComment" | "keywords" | "createdAt">;

/**
 * Pick which automation should handle a comment.
 * Priority: automation for this exact post  >  "next post" automation still waiting for a post  >  "all posts".
 * `isNewPost(a)` tells whether this comment's post was published after automation `a` was created
 * (only asked for unbound "next post" automations).
 */
export function chooseAutomation<T extends Candidate>(
  comment: { text: string; mediaId?: string },
  automations: T[],
  isNewPost: (a: T) => boolean,
): T | null {
  const enabled = automations.filter((a) => a.enabled);
  const textMatches = (a: T) => a.anyComment || matchesAny(comment.text, a.keywords);

  const forThisPost = enabled.filter((a) => a.mediaId && a.mediaId === comment.mediaId && a.triggerType !== "all");
  const waitingNext = enabled.filter((a) => a.triggerType === "next" && !a.mediaId);
  const allPosts = enabled.filter((a) => a.triggerType === "all");

  for (const a of forThisPost) if (textMatches(a)) return a;
  for (const a of waitingNext) if (isNewPost(a) && textMatches(a)) return a;
  for (const a of allPosts) if (textMatches(a)) return a;
  return null;
}
