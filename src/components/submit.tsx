"use client";

import { useFormStatus } from "react-dom";

export function Submit({
  children,
  pendingText = "Saving…",
  className = "btn-primary",
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingText : children}
    </button>
  );
}

export function Notice({ state }: { state: { error?: string; message?: string } }) {
  if (state.error) return <p className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">{state.error}</p>;
  if (state.message) return <p className="rounded-xl bg-ok/10 px-3 py-2 text-sm text-ok">{state.message}</p>;
  return null;
}
