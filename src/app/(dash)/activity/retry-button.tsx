"use client";

import { useActionState } from "react";
import { retryPendingAction, type FormState } from "../actions";
import { Submit } from "@/components/submit";

export function RetryButton() {
  const [state, action] = useActionState<FormState>(retryPendingAction, {});
  return (
    <form action={action} className="flex items-center gap-2">
      {state.message && <span className="text-xs text-muted">{state.message}</span>}
      <Submit className="btn-ghost" pendingText="Working…">
        Retry waiting
      </Submit>
    </form>
  );
}
