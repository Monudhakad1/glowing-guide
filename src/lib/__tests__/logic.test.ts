import { describe, expect, it } from "vitest";
import { matchesAny, matchesKeyword, normalize, parseKeywords } from "../keywords";
import { sign, verifySignature } from "../signature";
import { chooseAutomation } from "../matcher";
import { extractComments } from "../webhook-payload";
import { render } from "../template";

describe("keywords", () => {
  it("normalizes punctuation, case, emoji", () => {
    expect(normalize("  LINK!!! 🙏 pls ")).toBe("link pls");
  });
  it.each([
    ["link!", "link", true],
    ["Link pls", "link", true],
    ["LINK", "link", true],
    ["lnik please", "link", true], // 1 typo
    ["send me the price list", "price list", true],
    ["linkedin is cool", "link", false],
    ["nice video", "link", false],
    ["hi", "hii", false], // short keywords must match exactly
  ])("%s ~ %s => %s", (comment, kw, expected) => {
    expect(matchesKeyword(comment, kw)).toBe(expected);
  });
  it("any of many", () => {
    expect(matchesAny("Guide chahiye", ["link", "guide"])).toBe(true);
  });
  it("parses + dedupes keyword list", () => {
    expect(parseKeywords("link, Link!, price ,\n guide,")).toEqual(["link", "price", "guide"]);
  });
});

describe("webhook signature", () => {
  const body = JSON.stringify({ object: "instagram", entry: [] });
  it("accepts correct signature", () => {
    expect(verifySignature(body, sign(body, "s3cret"), ["s3cret"])).toBe(true);
  });
  it("accepts either secret", () => {
    expect(verifySignature(body, sign(body, "b"), ["a", "b"])).toBe(true);
  });
  it("rejects wrong secret / tampered body / missing header", () => {
    expect(verifySignature(body, sign(body, "x"), ["s3cret"])).toBe(false);
    expect(verifySignature(body + " ", sign(body, "s3cret"), ["s3cret"])).toBe(false);
    expect(verifySignature(body, null, ["s3cret"])).toBe(false);
    expect(verifySignature(body, "sha256=zz", ["s3cret"])).toBe(false);
  });
});

describe("chooseAutomation", () => {
  const base = { enabled: true, anyComment: false, createdAt: new Date("2026-01-01") };
  const autos = [
    { ...base, id: 1, triggerType: "all" as const, mediaId: null, keywords: ["price"] },
    { ...base, id: 2, triggerType: "post" as const, mediaId: "M1", keywords: ["link"] },
    { ...base, id: 3, triggerType: "next" as const, mediaId: null, keywords: ["link"] },
  ];
  it("prefers the exact post", () => {
    expect(chooseAutomation({ text: "link pls", mediaId: "M1" }, autos, () => true)?.id).toBe(2);
  });
  it("uses next-post automation for a new post", () => {
    expect(chooseAutomation({ text: "link", mediaId: "M9" }, autos, () => true)?.id).toBe(3);
  });
  it("ignores next-post automation for an old post", () => {
    expect(chooseAutomation({ text: "link", mediaId: "M9" }, autos, () => false)).toBeNull();
  });
  it("falls back to all-posts", () => {
    expect(chooseAutomation({ text: "Price?", mediaId: "M1" }, autos, () => false)?.id).toBe(1);
  });
  it("skips disabled", () => {
    const off = autos.map((a) => ({ ...a, enabled: false }));
    expect(chooseAutomation({ text: "link", mediaId: "M1" }, off, () => true)).toBeNull();
  });
  it("any comment", () => {
    const any = [{ ...base, id: 9, triggerType: "post" as const, mediaId: "M1", keywords: [], anyComment: true }];
    expect(chooseAutomation({ text: "🔥🔥", mediaId: "M1" }, any, () => false)?.id).toBe(9);
  });
});

describe("webhook payload", () => {
  it("extracts comments only", () => {
    const out = extractComments({
      object: "instagram",
      entry: [
        {
          id: "1789",
          time: 1,
          changes: [
            { field: "comments", value: { id: "C1", text: "link", from: { id: "U1", username: "rahul" }, media: { id: "M1" } } },
            { field: "mentions", value: { id: "X" } },
          ],
        },
      ],
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ accountId: "1789", commentId: "C1", fromUsername: "rahul", mediaId: "M1" });
  });
  it("ignores garbage", () => {
    expect(extractComments({ foo: 1 })).toEqual([]);
    expect(extractComments({ object: "page", entry: [] })).toEqual([]);
  });
});

describe("template", () => {
  it("fills username", () => {
    expect(render("Hey {username}! here", { username: "rahul" })).toBe("Hey @rahul! here");
    expect(render("Hey {username}, here", { username: null })).toBe("Hey, here");
  });
});

describe("messaging webhook", () => {
  it("extracts postbacks, quick replies, text; drops echoes and own messages", async () => {
    const { extractMessages } = await import("../webhook-payload");
    const out = extractMessages({
      object: "instagram",
      entry: [
        {
          id: "ME",
          time: 1,
          messaging: [
            { sender: { id: "U1" }, recipient: { id: "ME" }, timestamp: 1, postback: { mid: "p1", title: "Send me the link", payload: "GATE:5" } },
            { sender: { id: "U2" }, recipient: { id: "ME" }, timestamp: 1, message: { mid: "m1", text: "Followed", quick_reply: { payload: "GATE:6" } } },
            { sender: { id: "U3" }, recipient: { id: "ME" }, timestamp: 1, message: { mid: "m2", text: "done" } },
            { sender: { id: "ME" }, recipient: { id: "U3" }, timestamp: 1, message: { mid: "m3", text: "hi", is_echo: true } },
          ],
        },
      ],
    });
    expect(out.map((m) => [m.mid, m.senderId, m.payload ?? null])).toEqual([
      ["p1", "U1", "GATE:5"],
      ["m1", "U2", "GATE:6"],
      ["m2", "U3", null],
    ]);
  });
  it("renders {me}", () => {
    expect(render("Follow @{me} first", { me: "shop" })).toBe("Follow @shop first");
  });
});
