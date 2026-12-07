// Find a fresh Arena Cookie header in a locally exported HAR. Never log or
// return a URL: HARs can contain account identifiers as well as auth material.
import { validateArenaCookieHeader } from "./cookie.mjs";

function isArenaHost(url) {
  try {
    const host = new URL(String(url || "")).hostname.toLowerCase();
    return host === "arena.ai" || host.endsWith(".arena.ai");
  } catch {
    return false;
  }
}

function cookieFromEntry(entry) {
  const request = entry?.request || {};
  const candidates = [];
  for (const header of Array.isArray(request.headers) ? request.headers : []) {
    if (String(header?.name || "").toLowerCase() === "cookie" && typeof header.value === "string") {
      candidates.push(header.value);
    }
  }
  const jarCookies = (Array.isArray(request.cookies) ? request.cookies : [])
    .filter((cookie) => cookie && typeof cookie.name === "string" && typeof cookie.value === "string")
    .map((cookie) => `${cookie.name}=${cookie.value}`);
  if (jarCookies.length) candidates.push(jarCookies.join("; "));

  for (const candidate of candidates) {
    try {
      return validateArenaCookieHeader(candidate);
    } catch {
      // This request may have no Arena auth cookie; try another cookie source.
    }
  }
  return "";
}

/** Return the most recent usable Arena Cookie header found in a HAR object. */
export function extractLatestArenaCookie(har) {
  const entries = har?.log?.entries;
  if (!Array.isArray(entries)) throw new Error("HAR 文件中没有有效的 log.entries 请求列表。");

  let selected = null;
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!isArenaHost(entry?.request?.url)) continue;
    const cookieHeader = cookieFromEntry(entry);
    if (!cookieHeader) continue;
    const parsedTime = Date.parse(String(entry?.startedDateTime || ""));
    const time = Number.isFinite(parsedTime) ? parsedTime : index;
    if (!selected || time > selected.time || (time === selected.time && index > selected.index)) {
      selected = { cookieHeader, time, index };
    }
  }
  if (!selected) {
    throw new Error("没有找到包含 Arena 登录 Cookie 的请求。请在已登录的 arena.ai 页面重新录制并导出 HAR。");
  }
  return selected.cookieHeader;
}
