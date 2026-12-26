/**
 * The organiser's JWT lives in localStorage for the API client and in a
 * same-name cookie that only proxy.ts reads, to gate protected routes before
 * they render. Both are written and cleared together, here and nowhere else.
 */

export const AUTH_COOKIE = "hermes_token";
const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24;

export function getStoredAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(AUTH_COOKIE);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string) {
  localStorage.setItem(AUTH_COOKIE, token);
  document.cookie = `${AUTH_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${AUTH_COOKIE_MAX_AGE}; SameSite=Lax`;
}

export function clearStoredAuthToken() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(AUTH_COOKIE);
  } catch {
    // Storage refused: there was never a token in it.
  }
  document.cookie = `${AUTH_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

const HERE = "http://same.site";

/**
 * Where to send an organiser after sign-in. Only same-site paths are honoured,
 * read the way a browser reads them ("//evil.example" and "/\\evil.example"
 * both leave the site), so the login page is never an open redirect.
 */
export function safeReturnPath(next: string | null | undefined): string {
  if (!next?.startsWith("/") || !URL.canParse(next, HERE)) return "/dashboard";
  const url = new URL(next, HERE);
  if (url.origin !== HERE || url.pathname.startsWith("/auth")) {
    return "/dashboard";
  }
  return url.pathname + url.search + url.hash;
}
