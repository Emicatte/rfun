"use client";

import { useI18n } from "@/i18n/client";
import { useEffect, useRef, useState } from "react";
import { IconArrow, IconCollapse, IconExpand, IconRestart } from "@/components/icons";

type Mode = "embed" | "frame";
type GameState = "loading" | "ready" | "error";
/** off; native: the browser's full screen; window: the game fills the browser window (iPhone). */
type Full = "off" | "native" | "window";

// The Fullscreen API, with the WebKit names older Safari still uses (Mac, iPad). Safari on iPhone
// has neither for page elements, only for video: there the game fills the window instead.
type FsDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
const fullscreenElement = () => {
  const d = document as FsDocument;
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
};

/**
 * Two kinds of in-portal games:
 *  - embed: our own small games under /embed/, in a scripts-only sandbox (opaque origin: no
 *    access to our cookies or storage). They may report a best score, kept per game here.
 *  - frame: builds served by the separate games host. The iframe keeps them on that origin
 *    (allow-same-origin there is the games host's origin, never ours), so their own saves work.
 *    The player page tells us its aspect ratio and load state; nothing else is exchanged.
 */
export function ArcadePlayer({
  slug,
  name,
  mode,
  src,
  controls,
}: {
  slug: string;
  name: string;
  mode: Mode;
  src: string;
  controls: { input: string; action: string }[];
}) {
  const { d, t } = useI18n();
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [best, setBest] = useState<number | null>(null);
  const [state, setState] = useState<GameState>("loading");
  const [aspect, setAspect] = useState<number | null>(null);
  const [full, setFull] = useState<Full>("off");
  const key = `rworld:best:${slug}`;
  const frameOrigin = mode === "frame" ? new URL(src).origin : null;

  // Ask the game page to report its state again. Only once it is there: before that the frame
  // still holds our own about:blank, and posting to it with the games origin logs a warning.
  const pingFrame = () => {
    const w = frame.current?.contentWindow;
    if (!w || !frameOrigin) return;
    try {
      if (w.location.href === "about:blank") return;
    } catch {
      /* cross-origin: the game page has loaded */
    }
    w.postMessage({ type: "rworld:frame-ping" }, frameOrigin);
  };

  useEffect(() => {
    let stored = 0;
    if (mode === "embed") {
      try {
        stored = Number(localStorage.getItem(key)) || 0;
      } catch {
        /* storage blocked */
      }
      setBest(stored || null);
    }
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      if (mode === "frame") {
        if (e.origin !== frameOrigin) return;
        const d = e.data as { type?: string; state?: unknown; aspect?: unknown };
        if (d?.type !== "rworld:frame") return;
        if (d.state === "loading" || d.state === "ready" || d.state === "error") setState(d.state);
        const a = Number(d.aspect);
        if (Number.isFinite(a) && a >= 0.2 && a <= 5) setAspect(a);
        return;
      }
      // Embedded games: only the one message type we understand.
      const d = e.data as { type?: string; game?: string; best?: unknown };
      if (d?.type !== "rworld:score" || d.game !== slug) return;
      const b = Math.floor(Number(d.best));
      if (!Number.isFinite(b) || b < 0 || b > 1e7) return;
      setBest((prev) => {
        const next = Math.max(prev ?? 0, b);
        try {
          localStorage.setItem(key, String(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    };
    window.addEventListener("message", onMessage);
    // A cached game can be ready before we listen: ask the frame to report again.
    pingFrame();
    return () => window.removeEventListener("message", onMessage);
  }, [key, slug, mode, frameOrigin]);

  const onLoad = () => {
    if (mode === "embed") {
      // The sandboxed frame has an opaque origin, so "*" is the only valid target; the payload is a number.
      let stored = 0;
      try {
        stored = Number(localStorage.getItem(key)) || 0;
      } catch {
        /* storage blocked */
      }
      frame.current?.contentWindow?.postMessage({ type: "rworld:init", best: stored }, "*");
    } else {
      pingFrame();
    }
    frame.current?.focus();
  };

  const reload = () => {
    if (!frame.current) return;
    setState("loading");
    frame.current.src = src;
  };

  const enterFull = async () => {
    const el = wrap.current as FsElement | null;
    if (!el) return;
    const d = document as FsDocument;
    const request =
      d.fullscreenEnabled && el.requestFullscreen
        ? () => el.requestFullscreen({ navigationUI: "hide" })
        : d.webkitFullscreenEnabled && el.webkitRequestFullscreen
          ? () => el.webkitRequestFullscreen!()
          : null;
    // Browsers say no in different ways: a rejected promise, an error event, or (some embedded
    // browsers) a promise that never settles. Whatever does not end in full screen within a
    // moment falls back to filling the window, so the button always does something.
    const ok =
      request !== null &&
      (await new Promise<boolean>((resolve) => {
        const events = ["fullscreenchange", "webkitfullscreenchange", "fullscreenerror", "webkitfullscreenerror"];
        const settle = (value: boolean) => {
          clearTimeout(timer);
          for (const name of events) document.removeEventListener(name, onEvent);
          resolve(value);
        };
        const onEvent = () => settle(Boolean(fullscreenElement()));
        const timer = setTimeout(() => settle(Boolean(fullscreenElement())), 1500);
        for (const name of events) document.addEventListener(name, onEvent);
        try {
          // The old WebKit call returns nothing: then only the events or the timeout tell.
          const pending = request();
          if (pending && typeof pending.then === "function") pending.then(() => settle(true), () => settle(false));
        } catch {
          settle(false);
        }
      }));
    setFull(ok ? "native" : "window");
    // Clicking the button moved the focus to our page. Some games (Unity with "Run In Background"
    // off: Tomino, Ball Sort) stop drawing while their window is not focused, and the canvas,
    // cleared by the new size, would stay black. Give the focus back to the game.
    frame.current?.focus();
  };

  const exitFull = () => {
    const d = document as FsDocument;
    if (d.fullscreenElement) void d.exitFullscreen().catch(() => {});
    else if (d.webkitFullscreenElement) void d.webkitExitFullscreen?.();
    setFull("off");
    frame.current?.focus();
  };

  // Leaving the browser's full screen with Esc or a system gesture.
  useEffect(() => {
    const onChange = () => {
      if (!fullscreenElement()) {
        setFull((f) => (f === "native" ? "off" : f));
        frame.current?.focus();
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);

  // Filling the window: nothing scrolls behind the game, and Esc (on our page) leaves.
  useEffect(() => {
    if (full !== "window") return;
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull("off");
    };
    window.addEventListener("keydown", onKey);
    return () => {
      html.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);

  const isFull = full !== "off";
  const controlText = controls.map((c) => `${c.input}: ${c.action}`).join(" · ");

  return (
    <div
      ref={wrap}
      className={`flex flex-col ${
        isFull
          ? "fixed inset-0 z-[70] h-[100dvh] w-full bg-media"
          : `h-[calc(100dvh-var(--header-h))] ${mode === "frame" ? "bg-surface-2" : "bg-media"}`
      }`}
      data-testid="arcade-stage"
      data-mode={mode}
      data-full={full}
      data-game-state={mode === "frame" ? state : undefined}
    >
      {isFull ? (
        // Full screen keeps one slim bar: the way out has to be visible on touch screens (no Esc).
        <div className="flex h-11 shrink-0 items-center gap-1 bg-media ps-4 pe-1 text-on-media">
          <span className="min-w-0 truncate text-body-sm font-semibold">{name}</span>
          {mode === "frame" ? (
            <button type="button" className="btn btn-ghost-media btn-sm ms-auto" onClick={reload} aria-label={d.arcade.restartGame}>
              <IconRestart size={18} />
            </button>
          ) : (
            <span className="ms-auto" />
          )}
          <button type="button" className="btn btn-ghost-media btn-sm" onClick={exitFull} data-testid="arcade-exit-fullscreen">
            <IconCollapse size={18} /> {d.arcade.exitFullscreen}
          </button>
        </div>
      ) : (
        <div className="flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-[var(--gutter)] sm:gap-3">
          {/* A full navigation on purpose: leaving unloads the game at once instead of waiting for a
              client-side transition to get main-thread time next to a running WebGL game. */}
          <a href={`/games/${slug}`} className="btn btn-text min-w-0 text-body-sm">
            <IconArrow size={16} className="shrink-0 rotate-180" /> <span className="max-sm:sr-only">{d.arcade.backTo}</span>{" "}
            <span className="truncate">{name}</span>
          </a>
          {controlText ? <span className="hidden min-w-0 truncate text-body-sm text-ink-2 lg:inline">{controlText}</span> : null}
          <span className="ms-auto shrink-0 text-body-sm text-ink-2 max-sm:hidden" aria-live="polite">
            {mode === "embed" && best ? t(d.arcade.yourBest, { n: best }) : mode === "frame" && state === "loading" ? d.arcade.loading : ""}
          </span>
          {mode === "frame" ? (
            <button type="button" className="btn btn-text btn-sm shrink-0 max-sm:ms-auto" onClick={reload} aria-label={d.arcade.restartGame}>
              <IconRestart size={18} /> <span className="max-sm:hidden">{d.arcade.restart}</span>
            </button>
          ) : null}
          <button
            type="button"
            className={`btn btn-secondary btn-sm shrink-0 ${mode === "frame" ? "" : "max-sm:ms-auto"}`}
            onClick={() => void enterFull()}
            data-testid="arcade-fullscreen"
          >
            <IconExpand size={18} /> {d.arcade.fullscreen}
          </button>
        </div>
      )}
      {mode === "frame" ? (
        <div className={`flex min-h-0 flex-1 items-center justify-center ${isFull ? "" : "sm:p-5"}`}>
          <iframe
            ref={frame}
            src={src}
            title={t(d.arcade.gameTitle, { name })}
            sandbox="allow-scripts allow-same-origin allow-pointer-lock"
            allow="fullscreen; autoplay; gamepad"
            referrerPolicy="no-referrer"
            onLoad={onLoad}
            className={`block h-full max-w-full border-0 bg-media ${isFull ? "" : "sm:rounded-[var(--radius-lg)] sm:shadow-[var(--shadow-lift)]"}`}
            style={aspect ? { aspectRatio: String(aspect) } : { width: "100%" }}
            data-testid="arcade-frame"
          />
        </div>
      ) : (
        <iframe
          ref={frame}
          src={src}
          title={t(d.arcade.gameTitle, { name })}
          sandbox="allow-scripts"
          allow="fullscreen"
          referrerPolicy="no-referrer"
          onLoad={onLoad}
          className="min-h-0 w-full flex-1 border-0 bg-media"
          data-testid="arcade-frame"
        />
      )}
    </div>
  );
}
