import "server-only";
import type { PostOption } from "@/components/automation-form";
import { getToken } from "./account";
import { listMedia, thumbOf } from "./instagram";

export async function loadPosts(): Promise<{ posts: PostOption[]; error?: string }> {
  const auth = await getToken();
  if (!auth) return { posts: [], error: "Connect Instagram in Settings to see your posts." };
  try {
    const media = await listMedia(auth.token, 30);
    return {
      posts: media.map((m) => ({
        id: m.id,
        thumb: thumbOf(m),
        permalink: m.permalink,
        caption: m.caption ?? "",
        isVideo: m.media_type === "VIDEO",
      })),
    };
  } catch (e) {
    return { posts: [], error: `Could not load posts: ${e instanceof Error ? e.message : e}` };
  }
}
