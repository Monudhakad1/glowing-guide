/**
 * Keyword matching: case-insensitive, ignores punctuation/emoji/accents,
 * and tolerates 1 typo in words of 4+ letters ("lnik" ~ "link").
 *   "link!"     matches keyword "link"
 *   "Link pls"  matches keyword "link"
 *   "send price list" matches keyword "price list"
 */
export function normalize(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // accents
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ") // anything not letter/number -> space
    .trim()
    .replace(/\s+/g, " ");
}

/** Edit distance where swapping two neighbouring letters ("lnik") counts as one typo. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

function wordsMatch(commentWord: string, keywordWord: string): boolean {
  if (commentWord === keywordWord) return true;
  if (keywordWord.length < 4) return false;
  return editDistance(commentWord, keywordWord) <= 1;
}

/** True if the keyword (one or more words) appears as consecutive words in the comment. */
export function matchesKeyword(comment: string, keyword: string): boolean {
  const c = normalize(comment).split(" ").filter(Boolean);
  const k = normalize(keyword).split(" ").filter(Boolean);
  if (!k.length || !c.length) return false;
  for (let i = 0; i + k.length <= c.length; i++) {
    if (k.every((kw, j) => wordsMatch(c[i + j], kw))) return true;
  }
  return false;
}

export function matchesAny(comment: string, keywords: string[]): boolean {
  return keywords.some((k) => matchesKeyword(comment, k));
}

/** "link, price,  Link " -> ["link", "price"] */
export function parseKeywords(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,\n]/)) {
    const k = part.trim();
    const key = normalize(k);
    if (k && key && !seen.has(key)) {
      seen.add(key);
      out.push(k);
    }
  }
  return out;
}
