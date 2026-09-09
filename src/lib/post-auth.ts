// Remembers where a signed-out visitor was heading (e.g. "Buy Now" -> checkout)
// so that after any sign-in path (password, OTP, Google popup, full redirect)
// we can send them there instead of dropping them on the homepage.

const KEY = "wk.postauth.next.v1";
const MAX_AGE_MS = 15 * 60_000;

export function isSafeInAppPath(path: string | null | undefined): path is string {
  if (!path) return false;
  const v = path.trim();
  if (!v.startsWith("/")) return false;
  if (v.startsWith("//") || v.startsWith("/\\")) return false;
  if (/[\u0000-\u001f\u007f]/.test(v)) return false;
  if (v.startsWith("/auth")) return false;
  return true;
}

export function setPostAuthTarget(path: string) {
  if (!isSafeInAppPath(path)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {}
}

export function peekPostAuthTarget(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { path?: string; at?: number };
    if (!parsed?.at || Date.now() - parsed.at > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return isSafeInAppPath(parsed.path) ? parsed.path! : null;
  } catch {
    return null;
  }
}

export function clearPostAuthTarget() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
