import { test } from "node:test";
import assert from "node:assert/strict";
import { extractLatestArenaCookie } from "../src/har-cookie.mjs";

const oldHeader = "arena-auth-prod-v1.0=old-a; arena-auth-prod-v1.1=old-b";
const newHeader = "arena-auth-prod-v1.0=new-a; arena-auth-prod-v1.1=new-b";

function request(url, cookie, startedDateTime) {
  return {
    startedDateTime,
    request: { url, headers: [{ name: "Cookie", value: cookie }] },
  };
}

test("HAR extraction selects the latest authenticated arena.ai request", () => {
  const result = extractLatestArenaCookie({ log: { entries: [
    request("https://arena.ai/agent", oldHeader, "2026-01-01T00:00:00Z"),
    request("https://arena.ai/agent", newHeader, "2026-02-01T00:00:00Z"),
  ] } });
  assert.equal(result, newHeader);
});

test("HAR extraction ignores other domains and unrelated Arena cookies", () => {
  const result = extractLatestArenaCookie({ log: { entries: [
    request("https://accounts.google.com/", newHeader, "2026-03-01T00:00:00Z"),
    request("https://arena.ai/agent", "locale=en", "2026-01-01T00:00:00Z"),
    { startedDateTime: "2026-02-01T00:00:00Z", request: {
      url: "https://arena.ai/agent",
      cookies: [
        { name: "arena-auth-prod-v1.0", value: "jar-a" },
        { name: "arena-auth-prod-v1.1", value: "jar-b" },
      ],
    } },
  ] } });
  assert.equal(result, "arena-auth-prod-v1.0=jar-a; arena-auth-prod-v1.1=jar-b");
});

test("HAR extraction refuses malformed or unauthenticated archives without exposing values", () => {
  assert.throws(() => extractLatestArenaCookie({ log: { entries: [
    request("https://arena.ai/agent", "locale=en", "2026-01-01T00:00:00Z"),
  ] } }), /没有找到.*Arena 登录 Cookie/);
  assert.throws(() => extractLatestArenaCookie({ log: { entries: "invalid" } }), /没有有效的 log.entries/);
});
