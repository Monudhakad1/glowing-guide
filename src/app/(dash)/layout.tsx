import Link from "next/link";
import { requireLogin } from "@/lib/auth";
import { getSettings } from "@/lib/account";
import { Logo } from "@/components/logo";
import { Nav } from "@/components/nav";
import { logoutAction } from "./actions";

export default async function DashLayout({ children }: LayoutProps<"/">) {
  await requireLogin();
  const s = await getSettings();
  const connected = !!s?.accessTokenEnc;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-line bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link href="/">
            <Logo />
          </Link>
          <div className="ml-2 min-w-0 flex-1">
            <Nav />
          </div>
          {connected && s?.igUsername && (
            <span className="hidden text-sm text-muted sm:inline">@{s.igUsername}</span>
          )}
          <form action={logoutAction}>
            <button className="text-sm text-muted hover:text-fg">Log out</button>
          </form>
        </div>
      </header>

      {(!connected || s?.tokenError) && (
        <div className="border-b border-line bg-warn/10">
          <div className="mx-auto max-w-5xl px-4 py-2.5 text-sm text-warn">
            {!connected ? "Instagram is not connected yet. " : "Instagram token problem — please reconnect. "}
            <Link href="/settings" className="font-medium underline">
              Open Settings
            </Link>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
