/**
 * Launch destinations are data (admins edit them), so every launch is checked here before the
 * portal redirects or embeds anything:
 *  - redirect mode: absolute https URL whose origin is in TRUSTED_LAUNCH_ORIGINS
 *    (http allowed only for localhost outside production);
 *  - embed mode: a same-origin path under /embed/ (static files of this app, sandboxed iframe).
 *    Not /arcade/: that is the player page, and a static folder with the same path shadows it
 *    on hosts that serve a directory's index.html (Vercel does);
 *  - frame mode: absolute URL on a games host whose origin is in TRUSTED_FRAME_ORIGINS and is
 *    NOT the portal's own origin. Shown in an iframe that keeps the game on its own origin, so
 *    builds that need storage (Unity saves in IndexedDB) work without touching the portal's.
 * Anything else is refused, so a bad catalog edit cannot turn the portal into an open redirect.
 */

export const DEFAULT_TRUSTED_ORIGINS = ["https://2dgame-8ds5.vercel.app", "https://rframe.vercel.app"];

/** Where the separate games host serves its player (games-host/serve.mjs locally). */
export const DEFAULT_GAMES_HOST_URL = "http://localhost:3400";

type Env = Record<string, string | undefined>;

export function gamesHostUrl(env: Env = process.env): string {
  return (env.GAMES_HOST_URL?.trim() || DEFAULT_GAMES_HOST_URL).replace(/\/+$/, "");
}

export function trustedOrigins(env: Env = process.env): Set<string> {
  return toOrigins(env.TRUSTED_LAUNCH_ORIGINS, DEFAULT_TRUSTED_ORIGINS);
}

/** Origins frame-mode games may be loaded from. Defaults to the games host. */
export function trustedFrameOrigins(env: Env = process.env): Set<string> {
  return toOrigins(env.TRUSTED_FRAME_ORIGINS, [gamesHostUrl(env)]);
}

function toOrigins(raw: string | undefined, fallback: string[]): Set<string> {
  const list = raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : fallback;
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

export type LaunchMode = "redirect" | "embed" | "frame";

export type LaunchCheck =
  | { ok: true; mode: "redirect"; url: string }
  | { ok: true; mode: "frame"; url: string }
  | { ok: true; mode: "embed"; path: string }
  | { ok: false; reason: string };

const EMBED_PATH = /^\/embed\/[a-z0-9-]+\/[a-z0-9._/-]*$/;

export function checkLaunch(
  input: { launchUrl: string; launchMode: LaunchMode },
  opts: { origins?: Set<string>; frameOrigins?: Set<string>; appOrigin?: string; production?: boolean } = {},
): LaunchCheck {
  const production = opts.production ?? process.env.NODE_ENV === "production";
  const frame = input.launchMode === "frame";
  const origins = frame ? (opts.frameOrigins ?? trustedFrameOrigins()) : (opts.origins ?? trustedOrigins());
  const raw = input.launchUrl.trim();

  if (input.launchMode === "embed") {
    if (!EMBED_PATH.test(raw) || raw.includes("..") || raw.includes("//")) {
      return { ok: false, reason: "Embedded games must be a path under /embed/ on this site" };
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
  if (frame) {
    // A framed game gets allow-same-origin so it can keep its saves: on our own origin that
    // would hand it the portal. It must live on a separate games host.
    const app = opts.appOrigin ?? appOriginOf(process.env.APP_ORIGIN);
    if (app && url.origin === app) return { ok: false, reason: "Framed games must be served from a separate origin" };
    if (!origins.has(url.origin)) return { ok: false, reason: `Origin ${url.origin} is not in TRUSTED_FRAME_ORIGINS` };
    return { ok: true, mode: "frame", url: url.toString() };
  }
  if (!origins.has(url.origin)) return { ok: false, reason: `Origin ${url.origin} is not in TRUSTED_LAUNCH_ORIGINS` };
  return { ok: true, mode: "redirect", url: url.toString() };
}

function appOriginOf(value: string | undefined): string | undefined {
  try {
    return value ? new URL(value).origin : undefined;
  } catch {
    return undefined;
  }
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
