import Link from "next/link";
import { requireLogin } from "@/lib/auth";
import { getSettings } from "@/lib/account";
import { loadPosts } from "@/lib/posts";
import { AutomationForm } from "@/components/automation-form";

export default async function NewAutomationPage() {
  await requireLogin();
  const [{ posts, error }, s] = await Promise.all([loadPosts(), getSettings()]);
  return (
    <div>
      <Link href="/" className="text-sm text-muted hover:text-fg">
        ← Back
      </Link>
      <h1 className="mb-5 mt-2 text-2xl font-semibold tracking-tight">New automation</h1>
      <AutomationForm
        posts={posts}
        postsError={error}
        username={s?.igUsername}
        initial={{
          name: "",
          triggerType: "post",
          mediaId: null,
          anyComment: false,
          keywords: [],
          dmMessage: "Hey {username}! 👋 Here's the link you asked for:",
          linkUrl: null,
          linkLabel: null,
          linkAsButton: false,
          publicReplyEnabled: true,
          publicReplies: ["Sent you a DM 📩", "Check your DMs! 🙌", "Done ✅ check your inbox"],
          followGate: false,
          gateMessage: null,
          gateButton: null,
          followMessage: null,
          followButton: null,
          enabled: true,
        }}
      />
    </div>
  );
}
