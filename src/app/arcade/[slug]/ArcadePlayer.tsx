"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconArrow } from "@/components/icons";

/**
 * Same-origin game in a sandboxed iframe (scripts only: it runs with an opaque origin, so it can
 * read neither our cookies nor our storage). It may report a best score; we keep it per game.
 */
export function ArcadePlayer({ slug, name, src, controls }: { slug: string; name: string; src: string; controls: { input: string; action: string }[] }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [best, setBest] = useState<number | null>(null);
  const key = `rworld:best:${slug}`;

  useEffect(() => {
    let stored = 0;
    try {
      stored = Number(localStorage.getItem(key)) || 0;
    } catch {
      /* storage blocked */
    }
    setBest(stored || null);
    const onMessage = (e: MessageEvent) => {
      // Only our own iframe, and only the one message type we understand.
      if (e.source !== frame.current?.contentWindow) return;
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
    return () => window.removeEventListener("message", onMessage);
  }, [key, slug]);

  const onLoad = () => {
    // The sandboxed frame has an opaque origin, so "*" is the only valid target; the payload is a number.
    let stored = 0;
    try {
      stored = Number(localStorage.getItem(key)) || 0;
    } catch {
      /* storage blocked */
    }
    frame.current?.contentWindow?.postMessage({ type: "rworld:init", best: stored }, "*");
    frame.current?.focus();
  };

  return (
    <div ref={wrap} className="flex h-[calc(100dvh-4rem)] flex-col bg-ink-0">
      <div className="shell flex h-14 shrink-0 items-center gap-4">
        <Link href={`/games/${slug}`} className="btn btn-quiet text-sm">
          <IconArrow size={16} className="rotate-180" /> Back to {name}
        </Link>
        <span className="hidden text-sm text-mute md:inline">{controls.map((c) => `${c.input}: ${c.action}`).join(" · ")}</span>
        <span className="ml-auto text-sm text-mute" aria-live="polite">
          {best ? `Your best: ${best}` : ""}
        </span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void wrap.current?.requestFullscreen?.().catch(() => {})}>
          Full screen
        </button>
      </div>
      <iframe
        ref={frame}
        src={src}
        title={`${name} game`}
        sandbox="allow-scripts"
        allow="fullscreen"
        referrerPolicy="no-referrer"
        onLoad={onLoad}
        className="min-h-0 w-full flex-1 border-0"
        data-testid="arcade-frame"
      />
    </div>
  );
}
