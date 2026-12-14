import { redirect } from "next/navigation";
import { isLoggedIn, login } from "@/lib/auth";
import { Logo } from "@/components/logo";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await isLoggedIn()) redirect("/");
  const { e } = await searchParams;

  async function doLogin(fd: FormData) {
    "use server";
    const ok = await login(String(fd.get("password") ?? ""));
    redirect(ok ? "/" : "/login?e=1");
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form action={doLogin} className="card w-full max-w-sm p-6">
        <Logo />
        <h1 className="mt-5 text-xl font-semibold">Welcome back</h1>
        <p className="mt-1 text-sm text-muted">Enter your dashboard password.</p>
        <input name="password" type="password" required autoFocus className="input mt-5" placeholder="Password" />
        {e && <p className="mt-2 text-sm text-bad">Wrong password.</p>}
        <button className="btn-primary mt-4 w-full">Log in</button>
      </form>
    </main>
  );
}
