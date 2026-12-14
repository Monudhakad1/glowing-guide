"use client";

import { useActionState, useState } from "react";
import { saveAutomation, type FormState } from "@/app/(dash)/actions";
import { Notice, Submit } from "./submit";
import { DEFAULT_FOLLOW_MESSAGE, DEFAULT_GATE_MESSAGE, render, utf8Bytes } from "@/lib/template";

export type PostOption = { id: string; thumb: string | null; permalink: string; caption: string; isVideo: boolean };

export type AutomationInitial = {
  id?: number;
  name: string;
  triggerType: "post" | "all" | "next";
  mediaId: string | null;
  anyComment: boolean;
  keywords: string[];
  dmMessage: string;
  linkUrl: string | null;
  linkLabel: string | null;
  linkAsButton: boolean;
  publicReplyEnabled: boolean;
  publicReplies: string[];
  followGate: boolean;
  gateMessage: string | null;
  gateButton: string | null;
  followMessage: string | null;
  followButton: string | null;
  enabled: boolean;
  lockedThumb?: string | null;
};

export function AutomationForm({
  initial,
  posts,
  postsError,
  username,
}: {
  initial: AutomationInitial;
  posts: PostOption[];
  postsError?: string;
  username?: string | null;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveAutomation, {});
  const [trigger, setTrigger] = useState(initial.triggerType);
  const [mediaId, setMediaId] = useState(initial.mediaId ?? "");
  const [anyComment, setAnyComment] = useState(initial.anyComment);
  const [dm, setDm] = useState(initial.dmMessage);
  const [linkUrl, setLinkUrl] = useState(initial.linkUrl ?? "");
  const [linkLabel, setLinkLabel] = useState(initial.linkLabel ?? "");
  const [publicOn, setPublicOn] = useState(initial.publicReplyEnabled);
  const [gate, setGate] = useState(initial.followGate);
  const [gateMsg, setGateMsg] = useState(initial.gateMessage ?? DEFAULT_GATE_MESSAGE);
  const [gateBtn, setGateBtn] = useState(initial.gateButton ?? "Send me the link");
  const [followMsg, setFollowMsg] = useState(initial.followMessage ?? DEFAULT_FOLLOW_MESSAGE);
  const [followBtn, setFollowBtn] = useState(initial.followButton ?? "Followed ✅");

  const selected = posts.find((p) => p.id === mediaId);
  const fill = (t: string) => render(t, { username: "rahul_23", me: username ?? "yourname" });
  const preview = fill(dm);
  const bytes = utf8Bytes(dm);

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        {initial.id && <input type="hidden" name="id" value={initial.id} />}
        <input type="hidden" name="mediaId" value={trigger === "post" ? mediaId : ""} />
        <input type="hidden" name="mediaThumb" value={selected?.thumb ?? ""} />
        <input type="hidden" name="mediaPermalink" value={selected?.permalink ?? ""} />
        <input type="hidden" name="mediaCaption" value={selected?.caption ?? ""} />

        <Section n={1} title="Name">
          <input name="name" defaultValue={initial.name} className="input" placeholder="e.g. Reel – free guide link" required />
        </Section>

        <Section n={2} title="Which post?">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["post", "One post / reel"],
                ["all", "All posts"],
                ["next", "Next post I publish"],
              ] as const
            ).map(([v, l]) => (
              <label
                key={v}
                className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm transition ${
                  trigger === v ? "border-brand bg-brand/5 font-medium" : "border-line hover:bg-soft"
                }`}
              >
                <input type="radio" name="triggerType" value={v} checked={trigger === v} onChange={() => setTrigger(v)} className="sr-only" />
                {l}
              </label>
            ))}
          </div>

          {trigger === "post" && (
            <div className="mt-3">
              {postsError && <p className="mb-2 text-sm text-bad">{postsError}</p>}
              {posts.length === 0 && !postsError && <p className="text-sm text-muted">No posts found.</p>}
              <div className="grid max-h-96 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
                {posts.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setMediaId(p.id)}
                    title={p.caption}
                    className={`relative aspect-square cursor-pointer overflow-hidden rounded-xl bg-soft ring-offset-2 ring-offset-card transition ${
                      mediaId === p.id ? "ring-2 ring-brand" : "opacity-90 hover:opacity-100"
                    }`}
                  >
                    {p.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumb} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="p-2 text-xs text-muted">{p.caption.slice(0, 40)}</span>
                    )}
                    {p.isVideo && <span className="absolute right-1.5 top-1.5 rounded bg-black/60 px-1.5 text-[10px] text-white">REEL</span>}
                    {mediaId === p.id && (
                      <span className="absolute inset-0 grid place-items-center bg-brand/30 text-2xl font-bold text-white">✓</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
          {trigger === "next" && (
            <p className="hint">
              {initial.lockedThumb ? "Already locked to a post." : "The first new post you publish after saving will be used automatically."}
            </p>
          )}
        </Section>

        <Section n={3} title="Keywords">
          <label className="mb-2 flex items-center gap-2 text-sm">
            <input type="checkbox" name="anyComment" checked={anyComment} onChange={(e) => setAnyComment(e.target.checked)} className="accent-brand" />
            Reply to <b>any</b> comment
          </label>
          {!anyComment && (
            <>
              <input name="keywords" defaultValue={initial.keywords.join(", ")} className="input" placeholder="link, price, guide" />
              <p className="hint">Comma-separated. Not case-sensitive. “Link pls”, “LINK!!” and small typos also match.</p>
            </>
          )}
        </Section>

        <Section n={4} title="Follow-gate (link only for followers)">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="followGate" checked={gate} onChange={(e) => setGate(e.target.checked)} className="mt-0.5 accent-brand" />
            <span>
              <b>Link sirf followers ko bhejo.</b>{" "}
              <span className="text-muted">
                Pehle DM mein ek button jayega. Button dabane par hum check karenge: follow kiya hai to link, warna “pehle follow karo”.
              </span>
            </span>
          </label>
          {gate && (
            <div className="mt-4 space-y-4">
              <div>
                <label className="label">First DM (with button)</label>
                <textarea name="gateMessage" value={gateMsg} onChange={(e) => setGateMsg(e.target.value)} rows={2} className="input resize-y" />
                <input name="gateButton" value={gateBtn} onChange={(e) => setGateBtn(e.target.value)} maxLength={20} className="input mt-2" placeholder="Button text" />
              </div>
              <div>
                <label className="label">If NOT following</label>
                <textarea name="followMessage" value={followMsg} onChange={(e) => setFollowMsg(e.target.value)} rows={2} className="input resize-y" />
                <input name="followButton" value={followBtn} onChange={(e) => setFollowBtn(e.target.value)} maxLength={20} className="input mt-2" placeholder="Button text" />
                <p className="hint">
                  <code>{"{me}"}</code> = your username. They can tap the button again (or reply anything) after following.
                </p>
              </div>
            </div>
          )}
        </Section>

        <Section n={5} title={gate ? "Link message (sent when they follow)" : "DM message"}>
          <textarea
            name="dmMessage"
            value={dm}
            onChange={(e) => setDm(e.target.value)}
            rows={4}
            className="input resize-y"
            placeholder="Hey {username}! Here's the link you asked for 👇"
            required
          />
          <p className={`hint ${bytes > 900 ? "text-bad" : ""}`}>
            Use <code>{"{username}"}</code> for their @handle · {bytes}/900
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px]">
            <div>
              <label className="label">Your link</label>
              <input name="linkUrl" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} className="input" placeholder="https://your-link.com" inputMode="url" />
            </div>
            <div>
              <label className="label">Link text</label>
              <input name="linkLabel" value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} maxLength={20} className="input" placeholder="Get it here" />
            </div>
          </div>
          <p className="hint">We send a tracked short link so you can see clicks.</p>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" name="linkAsButton" defaultChecked={initial.linkAsButton} className="mt-0.5 accent-brand" />
            <span>
              Try sending the link as a <b>button</b> <span className="text-muted">(experimental — falls back to text if Instagram refuses; message must be ≤ 80 characters)</span>
            </span>
          </label>
        </Section>

        <Section n={6} title="Public reply under the comment (optional)">
          <label className="mb-2 flex items-center gap-2 text-sm">
            <input type="checkbox" name="publicReplyEnabled" checked={publicOn} onChange={(e) => setPublicOn(e.target.checked)} className="accent-brand" />
            Also reply publicly
          </label>
          {publicOn && (
            <>
              <textarea
                name="publicReplies"
                defaultValue={initial.publicReplies.join("\n")}
                rows={3}
                className="input resize-y"
                placeholder={"Sent you a DM {username} 📩\nCheck your DMs! 🙌\nDone ✅ check inbox"}
              />
              <p className="hint">One reply per line — a random one is picked each time (looks natural).</p>
            </>
          )}
        </Section>

        <div className="card flex flex-wrap items-center gap-3 p-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="enabled" defaultChecked={initial.enabled} className="accent-brand" />
            Automation ON
          </label>
          <div className="ml-auto flex items-center gap-3">
            <Submit>{initial.id ? "Save changes" : "Create automation"}</Submit>
          </div>
          <div className="w-full">
            <Notice state={state} />
          </div>
        </div>
      </div>

      {/* Live preview */}
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">DM preview</p>
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <span className="h-7 w-7 rounded-full bg-linear-to-br from-brand to-brand-2" />
            <span className="text-sm font-medium">{username ? `@${username}` : "You"}</span>
          </div>
          <div className="space-y-2 px-4 py-5">
            <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-soft px-3 py-2 text-sm text-muted">
              commented: “{anyComment ? "nice!" : "link pls"}”
            </div>
            {gate && (
              <>
                <Bubble text={fill(gateMsg)} button={gateBtn} />
                <Mine text={`taps “${gateBtn}”`} />
                <p className="text-center text-[11px] text-muted">not following yet ↓</p>
                <Bubble text={fill(followMsg)} button={followBtn} />
                <Mine text={`follows you + taps “${followBtn}”`} />
                <p className="text-center text-[11px] text-muted">following ✓ ↓</p>
              </>
            )}
            <div className="w-fit max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-linear-to-br from-brand to-brand-2 px-3 py-2 text-sm text-white">
              {preview || "Your message…"}
              {linkUrl && (
                <span className="mt-2 block underline opacity-90">
                  {linkLabel ? `${linkLabel}: ` : ""}
                  {linkUrl.replace(/^https?:\/\//, "").slice(0, 30)}
                </span>
              )}
            </div>
          </div>
        </div>
      </aside>
    </form>
  );
}

function Bubble({ text, button }: { text: string; button: string }) {
  return (
    <div className="w-fit max-w-[90%] overflow-hidden rounded-2xl rounded-bl-sm bg-linear-to-br from-brand to-brand-2 text-sm text-white">
      <p className="whitespace-pre-wrap px-3 py-2">{text}</p>
      <p className="border-t border-white/25 px-3 py-1.5 text-center font-medium">{button}</p>
    </div>
  );
}

function Mine({ text }: { text: string }) {
  return <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-soft px-3 py-2 text-xs text-muted">{text}</div>;
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 font-medium">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-soft text-xs">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}
