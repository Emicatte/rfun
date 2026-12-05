"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GAME_TIME_EVENT, type GameTimeEventDetail } from "@/lib/duration";

/**
 * The browser side of a metered game session. It only reports what the game is doing (loaded,
 * paused, left) and shows the server's figures; what is charged is decided on the server clock.
 *
 * The countdown is extrapolated from the last server answer with performance.now(), so changing
 * the device clock changes nothing. The game may run only until the lease the server granted ends:
 * if no heartbeat has been answered by then, the game is frozen until one is.
 */

export type Phase = "starting" | "loading" | "running" | "paused" | "reconnecting" | "no_time" | "active_elsewhere" | "ended" | "error";
export type SessionView = {
  id: string;
  game: string;
  status: "pending" | "active" | "paused" | "completed" | "expired" | "insufficient_credits" | "terminated";
  endReason: string | null;
  remainingMs: number;
  leaseRemainingMs: number;
  heartbeatSeconds: number;
};

const STORE = "rworld:game-session";
const API = "/api/game-time/sessions";

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as { session?: SessionView; src?: string; error?: { code: string; session?: SessionView | null } } | null;
  return { status: res.status, data };
}

export function useGameSession({ enabled, slug, control }: { enabled: boolean; slug: string; control: (msg: "pause" | "resume") => void }) {
  const [phase, setPhase] = useState<Phase>(enabled ? "starting" : "running");
  const [src, setSrc] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [synced, setSynced] = useState(true);
  const [other, setOther] = useState<{ id: string; game: string } | null>(null);
  const [endReason, setEndReason] = useState<string | null>(null);

  const session = useRef<SessionView | null>(null);
  const base = useRef<{ at: number; remainingMs: number; leaseMs: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const controlRef = useRef(control);
  controlRef.current = control;

  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const forget = () => {
    stopTimer();
    session.current = null;
    try {
      sessionStorage.removeItem(STORE);
    } catch {
      /* storage blocked */
    }
  };

  /** Applies a server answer: the only source of the figures shown. */
  const apply = useCallback((v: SessionView) => {
    session.current = v;
    base.current = { at: performance.now(), remainingMs: v.remainingMs, leaseMs: v.leaseRemainingMs };
    setRemaining(Math.floor(v.remainingMs / 1000));
    setSynced(true);
    stopTimer();
    if (v.status === "active") {
      if (phaseRef.current === "reconnecting") controlRef.current("resume");
      setPhase("running");
      // Next heartbeat: every interval, or exactly when the lease ends if that is sooner.
      timer.current = setTimeout(() => void beat(), Math.max(250, Math.min(v.heartbeatSeconds * 1000, v.leaseRemainingMs)));
    } else if (v.status === "paused") {
      setPhase("paused");
    } else if (v.status === "pending") {
      setPhase("loading");
    } else {
      // Closed by the server: the game is removed from the page, not hidden.
      forget();
      setSrc(null);
      setEndReason(v.endReason);
      setPhase(v.status === "insufficient_credits" ? "no_time" : "ended");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = useCallback(
    async (action: "ready" | "heartbeat" | "pause" | "resume" | "end") => {
      const s = session.current;
      if (!s) return;
      try {
        const { status, data } = await post(`${API}/${s.id}/${action}`);
        if (data?.session) return apply(data.session);
        if (status === 404 || status === 401) {
          forget();
          setSrc(null);
          setPhase("ended");
          return;
        }
        throw new Error(String(status));
      } catch {
        // Network trouble: keep trying; the lease decides how long the game may keep running.
        setSynced(false);
        stopTimer();
        timer.current = setTimeout(() => void act(action), 2000);
      }
    },
    [apply],
  );
  const beat = () => act("heartbeat");

  const start = useCallback(async () => {
    forget();
    setEndReason(null);
    setPhase("starting");
    setSrc(null);
    setOther(null);
    let replace: string | null = null;
    try {
      replace = sessionStorage.getItem(STORE);
    } catch {
      /* storage blocked */
    }
    try {
      const { status, data } = await post(API, { game: slug, replace });
      if (status === 201 && data?.session && data.src) {
        session.current = data.session;
        try {
          sessionStorage.setItem(STORE, data.session.id);
        } catch {
          /* storage blocked */
        }
        setRemaining(Math.floor(data.session.remainingMs / 1000));
        setSrc(data.src);
        setPhase("loading");
      } else if (status === 402) {
        setRemaining(0);
        setPhase("no_time");
      } else if (status === 409) {
        const o = data?.error?.session;
        setOther(o ? { id: o.id, game: o.game } : null);
        setPhase("active_elsewhere");
      } else setPhase("error");
    } catch {
      setPhase("error");
    }
  }, [slug]);

  // Start once on mount (also under React's development double mount); close the session when
  // the page goes away.
  const started = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    if (!started.current) {
      started.current = true;
      void start();
    }
    const leave = () => {
      const s = session.current;
      if (!s) return;
      // keepalive: the request survives the page being unloaded (tab closed, reload, navigation).
      void fetch(`${API}/${s.id}/end`, { method: "POST", keepalive: true }).catch(() => {});
      forget();
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [enabled, start]);

  // Countdown between server answers, and the local end of the lease.
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      const b = base.current;
      if (!b || phaseRef.current !== "running") return;
      const elapsed = performance.now() - b.at;
      const secs = Math.max(0, Math.floor((b.remainingMs - elapsed) / 1000));
      setRemaining(secs);
      if (elapsed > b.leaseMs) {
        // No answer in time: freeze the game until the server confirms the session again.
        controlRef.current("pause");
        setPhase("reconnecting");
        setSynced(false);
      }
    }, 250);
    return () => clearInterval(id);
  }, [enabled]);

  // The header shows the same figure.
  useEffect(() => {
    if (!enabled || remaining === null) return;
    window.dispatchEvent(new CustomEvent<GameTimeEventDetail>(GAME_TIME_EVENT, { detail: { seconds: remaining } }));
  }, [enabled, remaining]);

  // A hidden tab pauses for real (the game's loop stops); coming back needs a click on Resume.
  useEffect(() => {
    if (!enabled) return;
    const onVis = () => {
      if (document.hidden && phaseRef.current === "running") {
        controlRef.current("pause");
        setPhase("paused");
        void act("pause");
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [enabled, act]);

  return {
    phase,
    src,
    remaining,
    synced,
    other,
    /** The game finished loading: charging starts now. */
    ready: () => {
      if (phaseRef.current === "loading") void act("ready");
    },
    pause: () => {
      if (phaseRef.current !== "running") return;
      controlRef.current("pause");
      setPhase("paused");
      void act("pause");
    },
    resume: async () => {
      await act("resume");
      if (session.current?.status === "active") controlRef.current("resume");
    },
    restart: async () => {
      await act("end");
      await start();
    },
    endOtherAndStart: async () => {
      if (other) await post(`${API}/${other.id}/end`).catch(() => null);
      await start();
    },
    retry: () => void start(),
    endReason,
    /** The game could not really pause: close the session (charged up to now), never leave it running. */
    pauseUnsupported: () => {
      void act("end").then(() => setEndReason("pause_unsupported"));
    },
  };
}
