"use client";

import { IconDesktop, IconExternal, IconPlay } from "./icons";
import { useTouchOnly } from "./useClient";

type Props = {
  slug: string;
  name: string;
  status: "active" | "coming_soon" | "disabled";
  devices: string[];
  verb?: string;
  size?: "md" | "sm" | "lg";
  variant?: "primary" | "secondary" | "soft" | "on-media";
  /** The product opens on its own site (shown with an outbound arrow). */
  external?: boolean;
};

/** Launch button: always the real /play route, and never sends a phone to a desktop-only game. */
export function PlayButton({ slug, name, status, devices, verb = "Play", size = "md", variant = "primary", external = false }: Props) {
  const touch = useTouchOnly();
  const sizeCls = size === "sm" ? " btn-sm" : size === "lg" ? " btn-lg" : "";
  const cls = `btn btn-${variant}${sizeCls}`;
  if (status !== "active") {
    return (
      <span className={`btn btn-secondary${sizeCls}`} aria-disabled="true">
        {status === "coming_soon" ? "Coming soon" : "Unavailable"}
      </span>
    );
  }
  const desktopOnly = !devices.includes("mobile") && !devices.includes("tablet");
  if (touch && desktopOnly) {
    return (
      <span className={`btn btn-secondary${sizeCls} cursor-default`} role="note" data-testid="desktop-only">
        <IconDesktop size={16} /> Needs a computer
      </span>
    );
  }
  const label = `${verb}${name ? ` ${name}` : ""}`;
  return (
    <a href={`/play/${slug}`} className={cls} data-testid={`play-${slug}`}>
      {!external && <IconPlay size={size === "sm" ? 13 : size === "lg" ? 17 : 15} />}
      {label}
      {external && <IconExternal size={size === "sm" ? 14 : 16} />}
      {external && <span className="sr-only">(opens {name || "the product"}&apos;s own site)</span>}
    </a>
  );
}
