#!/usr/bin/env node
// Import a locally captured Arena session from a fresh HAR without printing
// cookie values. The running local Bridge verifies the session and stores it
// in the encrypted credential store.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig, loadDotEnv } from "../src/config.mjs";
import { extractLatestArenaCookie } from "../src/har-cookie.mjs";

function parseArgs(args) {
  const values = new Map();
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag === "--har" || flag === "--email") {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
      values.set(flag, value);
      index += 1;
    } else {
      throw new Error(`Unknown option ${flag}`);
    }
  }
  const harPath = values.get("--har");
  const email = String(values.get("--email") || "").trim();
  if (!harPath || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Usage: node bin/import-har-cookie.mjs --har <fresh-local.har> --email <arena-email>");
  }
  return { harPath: path.resolve(harPath), email };
}

async function main() {
  const { harPath, email } = parseArgs(process.argv.slice(2));
  const stat = fs.statSync(harPath);
  if (!stat.isFile() || stat.size > 100 * 1024 * 1024) {
    throw new Error("HAR must be a regular file no larger than 100 MB.");
  }

  let har;
  try {
    har = JSON.parse(fs.readFileSync(harPath, "utf8"));
  } catch {
    throw new Error("Could not parse the HAR file as JSON.");
  }
  // Do not retain the full HAR object longer than needed. The returned header
  // is still treated as a secret and is never written to stdout or logs.
  const cookieHeader = extractLatestArenaCookie(har);
  har = null;

  const dataDir = process.env.DATA_DIR || path.join(os.homedir(), ".arena-bridge");
  const envPath = path.join(dataDir, ".env");
  const dotEnv = loadDotEnv(envPath);
  const config = loadConfig({ ...dotEnv, ...process.env }, { requireBridgeKey: false });
  if (!config.bridgeKey) {
    throw new Error(`No bridge key found. Set ARENA_AGENT_BRIDGE_KEY or configure it in ${config.envPath}.`);
  }

  let response;
  try {
    response = await fetch(`http://127.0.0.1:${config.port}/api/accounts/cookie-login`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.bridgeKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, cookieHeader }),
      signal: AbortSignal.timeout(70_000),
    });
  } catch {
    throw new Error(`Could not reach the local Bridge at 127.0.0.1:${config.port}. Start it first.`);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`The local Bridge returned an unexpected response (HTTP ${response.status}).`);
  }
  if (!response.ok || !result?.ok) {
    throw new Error(result?.error?.message || `Cookie verification failed (HTTP ${response.status}).`);
  }
  console.log(`Arena account ${result.account?.email || email} verified and saved in the encrypted local credential store.`);
  console.log("The HAR may still contain live session data; remove the local HAR securely and never commit or share it.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "HAR cookie import failed.");
  process.exit(1);
});
