/** Fill {username} in a message. */
/** Fill {username} (the commenter) and {me} (your own handle, without @). */
export function render(template: string, vars: { username?: string | null; me?: string | null }): string {
  return template
    .replace(/\{\s*username\s*\}/gi, vars.username ? `@${vars.username}` : "")
    .replace(/\{\s*me\s*\}/gi, vars.me ?? "")
    .replace(/[ \t]+([,.!?])/g, "$1")
    .trim();
}

export function pickRandom<T>(items: T[]): T | undefined {
  if (!items.length) return undefined;
  return items[Math.floor(Math.random() * items.length)];
}

/** Instagram DM text limit is 1000 bytes. */
export function utf8Bytes(s: string): number {
  return new TextEncoder().encode(s).length;
}

export const DEFAULT_GATE_MESSAGE = "Hey {username}! 👋 Link chahiye? Neeche button dabao (ya yahan koi bhi reply karo) 👇";
export const DEFAULT_FOLLOW_MESSAGE =
  "Link bhejne se pehle please @{me} ko follow karo 🙏 Follow karke neeche button dabao (ya 'DONE' reply karo) 👇";
