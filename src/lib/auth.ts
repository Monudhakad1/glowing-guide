import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkSession, makeSession, safeEqual } from "./crypto";

export const SESSION_COOKIE = "ig_autodm_session";
const TTL = 30 * 24 * 3600 * 1000;

export async function isLoggedIn() {
  return checkSession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** Call at the top of every dashboard page and server action. */
export async function requireLogin() {
  if (!(await isLoggedIn())) redirect("/login");
}

export async function login(password: string) {
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) throw new Error("DASHBOARD_PASSWORD is not set");
  if (!safeEqual(password, expected)) return false;
  (await cookies()).set(SESSION_COOKIE, makeSession(TTL), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TTL / 1000,
  });
  return true;
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
}
