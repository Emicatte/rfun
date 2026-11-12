"use client";

import { IconDesktop, IconPlay } from "./icons";
import { useTouchOnly } from "./useClient";

type Props = {
  slug: string;
  name: string;
  status: "active" | "coming_soon" | "disabled";
  devices: string[];
  verb?: string;
  size?: "md" | "sm";
  variant?: "primary" | "ghost";
};

/** Launch button that never sends a phone to a desktop-only game. */
export function PlayButton({ slug, name, status, devices, verb = "Play", size = "md", variant = "primary" }: Props) {
  const touch = useTouchOnly();
  const cls = `btn btn-${variant}${size === "sm" ? " btn-sm" : ""}`;
  if (status !== "active") {
    return (
      <span className={`${cls} cursor-not-allowed opacity-60`} aria-disabled="true">
        {status === "coming_soon" ? "Coming soon" : "Unavailable"}
      </span>
    );
  }
  const desktopOnly = !devices.includes("mobile") && !devices.includes("tablet");
  if (touch && desktopOnly) {
    return (
      <span className={`btn btn-ghost${size === "sm" ? " btn-sm" : ""} cursor-default`} role="note" data-testid="desktop-only">
        <IconDesktop /> Needs a computer
      </span>
    );
  }
  return (
    <a href={`/play/${slug}`} className={cls} data-testid={`play-${slug}`}>
      <IconPlay size={size === "sm" ? 14 : 16} />
      {verb} {name}
    </a>
  );
}
