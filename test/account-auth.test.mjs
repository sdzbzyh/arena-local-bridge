import { test } from "node:test";
import assert from "node:assert/strict";
import { refreshAccountCredential, refreshPollIntervalMs } from "../src/account-auth.mjs";

test("refreshAccountCredential uses saved password when one exists", async () => {
  const calls = [];
  const browser = {
    async login(...args) { calls.push(["password", ...args]); return { email: "a@example.com" }; },
    async loginWithCookie(...args) { calls.push(["cookie", ...args]); },
  };
  const account = { email: "a@example.com", cookieHeader: "arena-auth-prod-v1=stored" };
  const secret = { email: "a@example.com", password: "password" };
  const result = await refreshAccountCredential(browser, account, secret);
  assert.deepEqual(calls, [["password", "a@example.com", "password"]]);
  assert.deepEqual(result, { email: "a@example.com" });
});

test("refreshAccountCredential revalidates an OAuth-only account with its saved cookie", async () => {
  const calls = [];
  const browser = {
    async login() { assert.fail("OAuth account must not require a password"); },
    async loginWithCookie(...args) { calls.push(args); return { email: "oauth@example.com" }; },
  };
  const account = { email: "oauth@example.com", cookieHeader: "arena-auth-prod-v1=stored" };
  await refreshAccountCredential(browser, account, null);
  assert.deepEqual(calls, [["oauth@example.com", "arena-auth-prod-v1=stored"]]);
});

test("refreshAccountCredential rejects a record with no usable cookie", async () => {
  await assert.rejects(refreshAccountCredential({}, { email: "oauth@example.com" }, null), /No usable Arena cookie/);
});

test("OAuth refresh polling is capped at five minutes and never below one minute", () => {
  assert.equal(refreshPollIntervalMs(1200), 300_000);
  assert.equal(refreshPollIntervalMs(180), 180_000);
  assert.equal(refreshPollIntervalMs(15), 60_000);
  assert.equal(refreshPollIntervalMs(0), 60_000);
});
