const styles: Record<string, string> = {
  sent: "bg-ok/10 text-ok",
  failed: "bg-bad/10 text-bad",
  skipped: "bg-soft text-muted",
  received: "bg-warn/10 text-warn",
};
const labels: Record<string, string> = { received: "waiting" };

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${styles[status] ?? "bg-soft"}`}>
      {labels[status] ?? status}
    </span>
  );
}
