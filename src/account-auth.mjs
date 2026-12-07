// account-auth.mjs — how to revalidate a stored Arena account without
// requiring a password when it was linked through Google OAuth.
export async function refreshAccountCredential(browser, account, loginSecret) {
  if (loginSecret?.email && loginSecret?.password) {
    return browser.login(loginSecret.email, loginSecret.password);
  }
  if (!account?.email || !account?.cookieHeader) {
    throw new Error("No usable Arena cookie is available for account verification.");
  }
  return browser.loginWithCookie(account.email, account.cookieHeader);
}

/** Poll often enough to refresh short-lived OAuth-backed auth cookies in time. */
export function refreshPollIntervalMs(refreshMarginSec) {
  const configured = Number(refreshMarginSec);
  const interval = Number.isFinite(configured) && configured > 0 ? configured * 1000 : 60_000;
  return Math.min(5 * 60_000, Math.max(60_000, interval));
}
