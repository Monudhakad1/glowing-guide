"use client";

import { useActionState } from "react";
import { refreshAction, saveToken, subscribeAction, type FormState } from "../actions";
import { Notice, Submit } from "@/components/submit";

export function ConnectForm() {
  const [state, action] = useActionState<FormState, FormData>(saveToken, {});
  return (
    <form action={action} className="mt-3 space-y-2">
      <textarea name="token" rows={3} className="input font-mono text-xs" placeholder="IGAA…" required autoComplete="off" />
      <Submit pendingText="Checking…">Save & connect</Submit>
      <Notice state={state} />
    </form>
  );
}

export function SubscribeButton({ disabled }: { disabled?: boolean }) {
  const [state, action] = useActionState<FormState>(subscribeAction, {});
  return (
    <form action={action} className="space-y-2">
      <Submit className="btn-primary" pendingText="Turning on…">
        {disabled ? "Connect Instagram first" : "Turn on webhooks for my account"}
      </Submit>
      <Notice state={state} />
    </form>
  );
}

export function RefreshButton() {
  const [state, action] = useActionState<FormState>(refreshAction, {});
  return (
    <form action={action} className="space-y-2">
      <Submit className="btn-ghost" pendingText="Refreshing…">
        Refresh token
      </Submit>
      <Notice state={state} />
    </form>
  );
}
