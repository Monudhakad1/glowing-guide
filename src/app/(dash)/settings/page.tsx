import { requireLogin } from "@/lib/auth";
import { daysUntil, getSettings } from "@/lib/account";
import { appUrl } from "@/lib/processor";
import { IG_API_VERSION } from "@/lib/instagram";
import { disconnectAction } from "../actions";
import { ConnectForm, RefreshButton, SubscribeButton } from "./forms";

export default async function SettingsPage() {
  await requireLogin();
  const s = await getSettings();
  const connected = !!s?.accessTokenEnc;
  const daysLeft = daysUntil(s?.tokenExpiresAt);
  const base = appUrl();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>

      {/* Step 1 */}
      <section className="card p-5">
        <Step n={1} title="Connect your Instagram" done={connected} />
        {connected ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {s?.igProfilePic ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.igProfilePic} alt="" className="h-12 w-12 rounded-full object-cover" />
            ) : (
              <span className="h-12 w-12 rounded-full bg-linear-to-br from-brand to-brand-2" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium">@{s?.igUsername}</p>
              <p className="text-xs text-muted">
                ID {s?.igUserId} · token valid ~{daysLeft} days · auto-refreshed daily
              </p>
              {s?.tokenError && <p className="mt-1 text-xs text-bad">Token error: {s.tokenError}</p>}
            </div>
            <RefreshButton />
            <form action={disconnectAction}>
              <button className="btn-danger">Disconnect</button>
            </form>
          </div>
        ) : null}
        <details className="mt-4" open={!connected}>
          <summary className="cursor-pointer text-sm text-muted">{connected ? "Replace token" : "How to get your token"}</summary>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted">
            <li>developers.facebook.com → your app → Instagram → <b>API setup with Instagram login</b>.</li>
            <li>Under “Generate access tokens”, click <b>Add account</b> and log in with your Instagram.</li>
            <li>Click <b>Generate token</b>, copy it and paste it below.</li>
          </ol>
          <ConnectForm />
        </details>
      </section>

      {/* Step 2 */}
      <section className="card p-5">
        <Step n={2} title="Webhook (so Instagram tells us about new comments)" done={!!s?.webhookSubscribedAt} />
        <p className="mt-3 text-sm text-muted">
          In the Meta dashboard → Instagram → API setup → <b>Configure webhooks</b>, paste these two values, click{" "}
          <b>Verify and save</b>, then subscribe to <b>comments</b>, <b>messages</b> and <b>messaging_postbacks</b> (the last two are for follow-gate).
        </p>
        <div className="mt-3 space-y-2">
          <Copy label="Callback URL" value={`${base}/api/webhook`} />
          <Copy label="Verify token" value={process.env.WEBHOOK_VERIFY_TOKEN ? "(the WEBHOOK_VERIFY_TOKEN from your .env)" : "⚠ WEBHOOK_VERIFY_TOKEN not set"} />
        </div>
        <p className="mt-4 text-sm text-muted">Then switch webhooks on for your account:</p>
        <div className="mt-2">
          <SubscribeButton disabled={!connected} />
        </div>
      </section>

      {/* Info */}
      <section className="card p-5 text-sm">
        <h2 className="font-medium">Other URLs Meta asks for</h2>
        <div className="mt-3 space-y-2">
          <Copy label="Privacy policy" value={`${base}/privacy`} />
          <Copy label="Data deletion instructions" value={`${base}/privacy#deletion`} />
          <Copy label="OAuth redirect (if asked)" value={`${base}/settings`} />
        </div>
        <p className="mt-4 text-xs text-muted">API version {IG_API_VERSION}</p>
      </section>
    </div>
  );
}

function Step({ n, title, done }: { n: number; title: string; done: boolean }) {
  return (
    <h2 className="flex items-center gap-2 font-medium">
      <span className={`grid h-6 w-6 place-items-center rounded-full text-xs ${done ? "bg-ok text-white" : "bg-soft"}`}>{done ? "✓" : n}</span>
      {title}
    </h2>
  );
}

function Copy({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <code className="mt-0.5 block break-all rounded-lg bg-soft px-3 py-2 font-mono text-xs">{value}</code>
    </div>
  );
}
