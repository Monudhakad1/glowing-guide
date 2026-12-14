import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Meta signs every webhook body: header `X-Hub-Signature-256: sha256=<hex HMAC-SHA256(rawBody, appSecret)>`.
 * We accept any of the given secrets (Instagram app secret and/or Meta app secret).
 */
export function verifySignature(
  rawBody: string,
  header: string | null,
  secrets: string[],
): boolean {
  if (!header || !header.startsWith("sha256=")) return false;
  const given = Buffer.from(header.slice(7), "hex");
  if (given.length !== 32) return false;
  return secrets.filter(Boolean).some((secret) => {
    const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
    return timingSafeEqual(expected, given);
  });
}

export function sign(rawBody: string, secret: string): string {
  return "sha256=" + createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}
