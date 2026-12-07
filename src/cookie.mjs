// cookie.mjs — arena.ai cookie header <-> Playwright cookie objects,
// plus auth-token expiry parsing. Pure module (testable).
export const AUTH_PREFIX = "arena-auth-prod-v1";

export function cookieHeaderToObjects(raw) {
  const cookies = [];
  for (const segment of String(raw ?? "").split(";")) {
    const pair = segment.trim();
    const separator = pair.indexOf("=");
    if (separator < 0) continue;
    cookies.push({
      name: pair.slice(0, separator),
      value: pair.slice(separator + 1),
      domain: "arena.ai",
      path: "/",
      secure: true,
      httpOnly: false,
      sameSite: "Lax",
    });
  }
  return cookies;
}

/** Validate and normalize an Arena Cookie header before it enters the credential store. */
export function validateArenaCookieHeader(raw) {
  const supplied = String(raw ?? "").trim();
  const header = supplied.replace(/^cookie:\s*/i, "");
  if (!header) throw new Error("请粘贴 Arena 的 Cookie 请求头。");
  if (header.length > 100_000 || /[\r\n\0]/.test(header)) {
    throw new Error("Cookie 格式无效或长度超限。");
  }
  const segments = header.split(";").map((part) => part.trim());
  if (segments.some((part) => !part || part.indexOf("=") < 1)) {
    throw new Error("Cookie 格式无效，请粘贴 name=value; name2=value2 格式。");
  }
  const cookies = cookieHeaderToObjects(header);
  if (!cookies.length || cookies.some(({ name, value }) => !name || /[;=\s]/.test(name) || /[\r\n\0]/.test(value))) {
    throw new Error("Cookie 格式无效，请粘贴 name=value; name2=value2 格式。");
  }
  const authCookies = cookies.filter(({ name, value }) => name === AUTH_PREFIX && value || /^arena-auth-prod-v1\.\d+$/.test(name) && value);
  if (!authCookies.length) {
    throw new Error(`Cookie 中未找到 ${AUTH_PREFIX} 登录凭据；请确认复制的是 arena.ai 的 Cookie，而不是 Google 域名 Cookie。`);
  }
  return cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
}

export function cookieObjectsToHeader(objects) {
  const list = Array.isArray(objects) ? objects : [];
  return list.map((c) => `${c.name}=${c.value}`).join("; ");
}

/** Extract the joined value of arena-auth-prod-v1[.N] chunks. */
export function getAuthValue(raw) {
  const cookies = cookieHeaderToObjects(raw);
  const direct = cookies.find(({ name }) => name === AUTH_PREFIX);
  if (direct?.value) return direct.value;

  const chunks = new Map();
  for (const { name, value } of cookies) {
    const match = /^arena-auth-prod-v1\.(\d+)$/.exec(name);
    if (match) chunks.set(Number(match[1]), value);
  }
  const ordered = [];
  while (chunks.has(ordered.length)) ordered.push(chunks.get(ordered.length));
  return ordered.join("");
}

/** Return the auth token's expires_at epoch-ms (0 when unparsable).
 *  Arena stores expires_at in SECONDS; normalize to ms. */
export function authExpiryMs(raw) {
  try {
    const value = getAuthValue(raw);
    if (!value.startsWith("base64-")) return 0;
    const json = Buffer.from(value.slice("base64-".length), "base64").toString("utf8");
    const expiresAt = Number(JSON.parse(json).expires_at || 0);
    return expiresAt > 0 && expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
  } catch {
    return 0;
  }
}

export function secondsToExpiry(raw, now = Date.now()) {
  const exp = authExpiryMs(raw);
  if (!exp) return null; // unknown -> treat as fresh
  return Math.round((exp - now) / 1000);
}

export function cookieObjectsForProfile(raw) {
  return cookieHeaderToObjects(raw);
}
