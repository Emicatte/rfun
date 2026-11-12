/**
 * Launch destinations are data (admins edit them), so every launch is checked here before the
 * portal redirects or embeds anything:
 *  - redirect mode: absolute https URL whose origin is in TRUSTED_LAUNCH_ORIGINS
 *    (http allowed only for localhost outside production);
 *  - embed mode: a same-origin path under /arcade/ (served by this app, sandboxed iframe).
 * Anything else is refused, so a bad catalog edit cannot turn the portal into an open redirect.
 */

export const DEFAULT_TRUSTED_ORIGINS = ["https://2dgame-8ds5.vercel.app", "https://rframe.vercel.app"];

export function trustedOrigins(env: Record<string, string | undefined> = process.env): Set<string> {
  const raw = env.TRUSTED_LAUNCH_ORIGINS;
  const list = raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_TRUSTED_ORIGINS;
  const out = new Set<string>();
  for (const item of list) {
    try {
      out.add(new URL(item).origin);
    } catch {
      /* ignore malformed entries */
    }
  }
  return out;
}

export type LaunchCheck =
  | { ok: true; mode: "redirect"; url: string }
  | { ok: true; mode: "embed"; path: string }
  | { ok: false; reason: string };

const EMBED_PATH = /^\/arcade\/[a-z0-9-]+\/[a-z0-9._/-]*$/;

export function checkLaunch(
  input: { launchUrl: string; launchMode: "redirect" | "embed" },
  opts: { origins?: Set<string>; production?: boolean } = {},
): LaunchCheck {
  const production = opts.production ?? process.env.NODE_ENV === "production";
  const origins = opts.origins ?? trustedOrigins();
  const raw = input.launchUrl.trim();

  if (input.launchMode === "embed") {
    if (!EMBED_PATH.test(raw) || raw.includes("..") || raw.includes("//")) {
      return { ok: false, reason: "Embedded games must be a path under /arcade/ on this site" };
    }
    return { ok: true, mode: "embed", path: raw };
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "Launch URL must be absolute" };
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local && !production)) {
    return { ok: false, reason: "Launch URL must use https" };
  }
  if (url.username || url.password) return { ok: false, reason: "Launch URL must not contain credentials" };
  if (!origins.has(url.origin)) return { ok: false, reason: `Origin ${url.origin} is not in TRUSTED_LAUNCH_ORIGINS` };
  return { ok: true, mode: "redirect", url: url.toString() };
}

/** Same-site relative path for post-login redirects; anything else becomes "/". */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f]/.test(value)) return "/";
  try {
    const u = new URL(value, "https://portal.invalid");
    if (u.origin !== "https://portal.invalid") return "/";
    return u.pathname + u.search + u.hash;
  } catch {
    return "/";
  }
}
