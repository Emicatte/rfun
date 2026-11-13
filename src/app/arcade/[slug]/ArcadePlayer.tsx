"use client";

import { useEffect, useRef, useState } from "react";
import { IconArrow } from "@/components/icons";

type Mode = "embed" | "frame";
type GameState = "loading" | "ready" | "error";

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
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [best, setBest] = useState<number | null>(null);
  const [state, setState] = useState<GameState>("loading");
  const [aspect, setAspect] = useState<number | null>(null);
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

  const controlText = controls.map((c) => `${c.input}: ${c.action}`).join(" · ");

  return (
    <div
      ref={wrap}
      className={`flex h-[calc(100dvh-var(--header-h))] flex-col ${mode === "frame" ? "bg-surface-2" : "bg-media"}`}
      data-testid="arcade-stage"
      data-mode={mode}
      data-game-state={mode === "frame" ? state : undefined}
    >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-[var(--gutter)] sm:gap-3">
        {/* A full navigation on purpose: leaving unloads the game at once instead of waiting for a
            client-side transition to get main-thread time next to a running WebGL game. */}
        <a href={`/games/${slug}`} className="btn btn-text text-body-sm">
          <IconArrow size={16} className="rotate-180" /> <span className="max-sm:sr-only">Back to</span> <span className="max-w-[45vw] truncate">{name}</span>
        </a>
        {controlText ? <span className="hidden min-w-0 truncate text-body-sm text-ink-2 lg:inline">{controlText}</span> : null}
        <span className="ml-auto text-body-sm text-ink-2" aria-live="polite">
          {mode === "embed" && best ? `Your best: ${best}` : mode === "frame" && state === "loading" ? "Loading…" : ""}
        </span>
        {mode === "frame" ? (
          <button type="button" className="btn btn-text btn-sm" onClick={reload}>
            Restart
          </button>
        ) : null}
        {/* Phones already give the game the whole width, and iOS cannot full-screen a page element. */}
        <button type="button" className="btn btn-secondary btn-sm max-sm:hidden" onClick={() => void wrap.current?.requestFullscreen?.().catch(() => {})}>
          Full screen
        </button>
      </div>
      {mode === "frame" ? (
        <div className="flex min-h-0 flex-1 items-center justify-center sm:p-5">
          <iframe
            ref={frame}
            src={src}
            title={`${name} game`}
            sandbox="allow-scripts allow-same-origin allow-pointer-lock"
            allow="fullscreen; autoplay; gamepad"
            referrerPolicy="no-referrer"
            onLoad={onLoad}
            className="block h-full max-w-full border-0 bg-media sm:rounded-[var(--radius-lg)] sm:shadow-[var(--shadow-lift)]"
            style={aspect ? { aspectRatio: String(aspect) } : { width: "100%" }}
            data-testid="arcade-frame"
          />
        </div>
      ) : (
        <iframe
          ref={frame}
          src={src}
          title={`${name} game`}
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
