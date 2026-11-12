"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "./useClient";

/**
 * Poster first; the clip loads only when the user shows interest (hover/focus on the tile) or,
 * with `autoPlay`, when it is on screen. Always muted, paused offscreen and with reduced motion.
 */
export function HoverVideo({
  src,
  poster,
  alt,
  autoPlay = false,
  className = "",
}: {
  src: string;
  poster: string;
  alt: string;
  autoPlay?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tile = el.closest(".group") ?? el;
    const on = () => setHover(true);
    const off = () => setHover(false);
    tile.addEventListener("pointerenter", on);
    tile.addEventListener("pointerleave", off);
    tile.addEventListener("focusin", on);
    tile.addEventListener("focusout", off);
    return () => {
      tile.removeEventListener("pointerenter", on);
      tile.removeEventListener("pointerleave", off);
      tile.removeEventListener("focusin", on);
      tile.removeEventListener("focusout", off);
    };
  }, []);

  const shouldPlay = !reduced && visible && (autoPlay || hover);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (shouldPlay) {
      if (el.preload !== "auto") el.preload = "auto";
      void el.play().catch(() => {});
    } else el.pause();
  }, [shouldPlay]);

  return (
    <video
      ref={ref}
      className={className}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      aria-label={alt}
      disablePictureInPicture
    />
  );
}
