"use client";

import { useI18n } from "@/i18n/client";
import { useEffect, useRef, useState } from "react";
import { IconArrow, IconClock, IconCollapse, IconExpand, IconRestart } from "@/components/icons";
import { NoTimeDialog } from "@/components/NoTimeDialog";
import { formatGameTime } from "@/lib/duration";
import { useGameSession } from "./useGameSession";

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
 * With game time on (gameTime.enabled), the game loads only inside a session the server opened,
 * charging starts when it reports ready, and it is paused (its loop stopped) or removed from the
 * page when the server says so.
 */
export function ArcadePlayer({
  slug,
  name,
  mode,
  src,
  controls,
  gameTime = { enabled: false, partnerTopUpUrl: null, purchases: false, idleSeconds: 60 },
}: {
  slug: string;
  name: string;
  mode: Mode;
  src: string;
  controls: { input: string; action: string }[];
  gameTime?: { enabled: boolean; partnerTopUpUrl: string | null; purchases: boolean; idleSeconds?: number };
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
  const metered = gameTime.enabled;
  const gs = useGameSession({
    enabled: metered,
    slug,
    control: (msg) => frame.current?.contentWindow?.postMessage({ type: `rworld:${msg}` }, frameOrigin ?? "*"),
    idleSeconds: gameTime.idleSeconds,
  });
  const readyRef = useRef(gs.ready);
  readyRef.current = gs.ready;
  const unsupportedRef = useRef(gs.pauseUnsupported);
  unsupportedRef.current = gs.pauseUnsupported;
  const inputRef = useRef({ input: gs.input, reportsInput: gs.reportsInput });
  inputRef.current = { input: gs.input, reportsInput: gs.reportsInput };
  const gameSrc = metered ? gs.src : src;
  const showGame = gameSrc !== null && ["loading", "running", "paused", "reconnecting"].includes(gs.phase);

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
    // Our own embedded games report their input (same deployment as this page).
    if (mode === "embed") inputRef.current.reportsInput();
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      // Someone is playing (a tap, click, key or mouse move in the game): keeps the game from
      // pausing itself for lack of a player.
      if ((e.data as { type?: string } | null)?.type === "rworld:input" && (mode === "embed" || e.origin === frameOrigin)) {
        inputRef.current.input();
        return;
      }
      if (mode === "frame") {
        if (e.origin !== frameOrigin) return;
        const d = e.data as { type?: string; state?: unknown; aspect?: unknown; paused?: unknown; supported?: unknown; input?: unknown };
        // The player confirms each pause; one it could not apply closes the session instead.
        if (d?.type === "rworld:paused") {
          if (d.paused === true && d.supported === false) unsupportedRef.current();
          return;
        }
        if (d?.type !== "rworld:frame") return;
        if (d.input === true) inputRef.current.reportsInput();
        if (d.state === "loading" || d.state === "ready" || d.state === "error") setState(d.state);
        if (d.state === "ready") readyRef.current();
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
      readyRef.current(); // our own small games are ready as soon as they load
    } else {
      pingFrame();
    }
    frame.current?.focus();
  };

  const reload = () => {
    setState("loading");
    if (metered) return void gs.restart(); // a new session (and a fresh play grant)
    if (frame.current) frame.current.src = src;
  };

  // Out of time while in full screen: leave it so the dialog and the rest of the site are reachable.
  useEffect(() => {
    if (gs.phase === "no_time" && full !== "off") exitFull();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gs.phase]);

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

  const timeLeft = (muted: string) =>
    metered && gs.remaining !== null ? (
      <span role="timer" className="ms-auto flex shrink-0 items-center gap-1.5 text-body-sm tabular-nums" data-testid="game-time-left" data-phase={gs.phase} title={gs.synced ? d.gameTime.synced : d.gameTime.offline}>
        <IconClock size={16} className={muted} />
        <span className={`max-sm:sr-only ${muted}`}>{d.gameTime.timeLeft}</span>
        <span className="font-semibold" data-testid="game-time-figure">{formatGameTime(gs.remaining)}</span>
        <span aria-hidden className={`size-2 rounded-full ${gs.synced ? "bg-[var(--color-success,#3ecf8e)]" : "bg-[var(--color-warning,#f5a524)]"}`} />
        <span className="sr-only">{gs.synced ? d.gameTime.synced : d.gameTime.offline}</span>
      </span>
    ) : null;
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
          {/* The time left stays visible in full screen too. */}
          {timeLeft("text-on-media-2")}
          {mode === "frame" ? (
            <button type="button" className={`btn btn-ghost-media btn-sm ${metered ? "" : "ms-auto"}`} onClick={reload} aria-label={d.arcade.restartGame}>
              <IconRestart size={18} />
            </button>
          ) : metered ? null : (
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
          {timeLeft("text-ink-2")}
          <span className={`${metered ? "" : "ms-auto"} shrink-0 text-body-sm text-ink-2 max-sm:hidden`} aria-live="polite">
            {mode === "embed" && best ? t(d.arcade.yourBest, { n: best }) : mode === "frame" && state === "loading" && (!metered || showGame) ? d.arcade.loading : ""}
          </span>
          {mode === "frame" && (!metered || showGame) ? (
            <button type="button" className="btn btn-text btn-sm shrink-0 max-sm:ms-auto" onClick={reload} aria-label={d.arcade.restartGame}>
              <IconRestart size={18} /> <span className="max-sm:hidden">{d.arcade.restart}</span>
            </button>
          ) : null}
          {/* No game on screen (no time, another session, closed): nothing loading, nothing to enlarge. */}
          {!metered || showGame ? (
            <button
              type="button"
              className={`btn btn-secondary btn-sm shrink-0 ${mode === "frame" ? "" : "max-sm:ms-auto"}`}
              onClick={() => void enterFull()}
              data-testid="arcade-fullscreen"
            >
              <IconExpand size={18} /> {d.arcade.fullscreen}
            </button>
          ) : null}
        </div>
      )}
      {metered && !showGame ? (
        <SessionPanel phase={gs.phase} endReason={gs.endReason} other={gs.other} onRetry={gs.retry} onEndOther={() => void gs.endOtherAndStart()} />
      ) : mode === "frame" ? (
        <div className={`relative flex min-h-0 flex-1 items-center justify-center ${isFull ? "" : "sm:p-5"}`}>
          {metered && (gs.phase === "paused" || gs.phase === "reconnecting") && <PausedOverlay reconnecting={gs.phase === "reconnecting"} reason={gs.pauseReason} onResume={() => void gs.resume()} />}
          <iframe
            ref={frame}
            src={gameSrc!}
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
        <div className="relative flex min-h-0 flex-1">
        {metered && (gs.phase === "paused" || gs.phase === "reconnecting") && <PausedOverlay reconnecting={gs.phase === "reconnecting"} reason={gs.pauseReason} onResume={() => void gs.resume()} />}
        <iframe
          ref={frame}
          src={gameSrc!}
          title={t(d.arcade.gameTitle, { name })}
          sandbox="allow-scripts"
          allow="fullscreen"
          referrerPolicy="no-referrer"
          onLoad={onLoad}
          className="min-h-0 w-full flex-1 border-0 bg-media"
          data-testid="arcade-frame"
        />
        </div>
      )}
      {metered && gs.phase === "no_time" && <NoTimeDialog partnerTopUpUrl={gameTime.partnerTopUpUrl} purchases={gameTime.purchases} onPlay={gs.retry} />}
    </div>
  );
}

/** Over the (stopped) game: the loop is paused in the frame; this only explains it and offers Resume. */
function PausedOverlay({ reconnecting, reason, onResume }: { reconnecting: boolean; reason: string | null; onResume: () => void }) {
  const { d } = useI18n();
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/85 p-6 text-center text-on-media backdrop-blur-sm" data-testid="game-paused" role="status">
      <div className="max-w-sm">
        {reconnecting ? (
          <p className="text-h4">{d.gameTime.reconnecting}</p>
        ) : (
          <>
            <p className="text-h3">{d.gameTime.pausedTitle}</p>
            {(reason === "idle" || reason === "away") && (
              <p className="mt-2 text-body-sm" data-testid="game-paused-reason" data-reason={reason}>
                {reason === "idle" ? d.gameTime.pausedIdle : d.gameTime.pausedAway}
              </p>
            )}
            <p className="mt-2 text-body-sm opacity-80">{d.gameTime.pausedBody}</p>
            <button type="button" className="btn btn-primary mt-6" onClick={onResume} data-testid="game-resume" autoFocus>
              {d.gameTime.resume}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** Instead of the game: starting, another session open, closed, or an error. */
function SessionPanel({
  phase,
  endReason,
  other,
  onRetry,
  onEndOther,
}: {
  phase: string;
  endReason: string | null;
  other: { game: string } | null;
  onRetry: () => void;
  onEndOther: () => void;
}) {
  const { d, t } = useI18n();
  const box = "mx-auto mt-[12vh] max-w-lg px-[var(--gutter)] text-center";
  if (phase === "starting" || phase === "no_time") {
    return (
      <div className={box} data-testid="game-session-panel" data-phase={phase} aria-live="polite">
        <p className="text-body text-ink-2">{phase === "starting" ? d.gameTime.starting : null}</p>
      </div>
    );
  }
  const [title, body, action] =
    phase === "active_elsewhere"
      ? [d.gameTime.activeTitle, t(d.gameTime.activeBody, { game: other?.game ?? "" }), <button key="e" type="button" className="btn btn-primary" onClick={onEndOther} data-testid="end-other-session">{d.gameTime.endOther}</button>]
      : phase === "ended"
        ? [
            d.gameTime.endedTitle,
            endReason === "pause_unsupported"
              ? d.gameTime.pauseUnsupported
              : endReason === "ended_by_player" || endReason === "replaced"
                ? d.gameTime.endedElsewhere
                : d.gameTime.endedBody,
            <button key="p" type="button" className="btn btn-primary" onClick={onRetry}>
              {d.gameTime.playAgain}
            </button>,
          ]
        : [d.gameTime.couldNotStart, "", <button key="r" type="button" className="btn btn-primary" onClick={onRetry}>{d.gameTime.tryAgain}</button>];
  return (
    <div className={box} data-testid="game-session-panel" data-phase={phase}>
      <h2 className="text-h3">{title}</h2>
      {body ? <p className="mt-3 text-body text-ink-2">{body}</p> : null}
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        {action}
        <a href="/games" className="btn btn-text">
          {d.gameTime.backToGames}
        </a>
      </div>
    </div>
  );
}
