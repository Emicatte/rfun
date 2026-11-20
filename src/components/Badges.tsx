"use client";

import { useI18n } from "@/i18n/client";
import { formatList } from "@/i18n/format";
import { DEVICE_ICON } from "./icons";
import { deviceNames } from "./product-view";

/** Availability: a dot plus a word, never colour alone. `onMedia` for dark panels. */
export function StatusBadge({ status, onMedia = false }: { status: "active" | "coming_soon" | "disabled"; onMedia?: boolean }) {
  const { d } = useI18n();
  const text = status === "active" ? d.status.active : status === "coming_soon" ? d.status.comingSoon : d.status.unavailable;
  const dot = status === "active" ? "bg-success" : status === "coming_soon" ? "bg-warning" : "bg-ink-3";
  return (
    <span className={`inline-flex items-center gap-1.5 text-label ${onMedia ? "text-on-media" : status === "active" ? "text-success" : "text-ink-2"}`}>
      <span className={`size-1.5 rounded-full ${onMedia && status === "active" ? "bg-[#4fd39a]" : dot}`} aria-hidden="true" />
      {text}
    </span>
  );
}

export function DeviceList({ devices, compact = false, onMedia = false }: { devices: string[]; compact?: boolean; onMedia?: boolean }) {
  const { d, t, locale } = useI18n();
  const label = t(d.devices.playsOnList, { list: formatList(deviceNames(devices, d.devices), locale) });
  return (
    <span className="inline-flex items-center gap-1" title={label}>
      {(["desktop", "tablet", "mobile"] as const).map((dv) => {
        const Icon = DEVICE_ICON[dv];
        const on = devices.includes(dv);
        const tone = onMedia ? (on ? "text-on-media" : "text-on-media/30") : on ? "text-ink" : "text-line-strong";
        return <Icon key={dv} size={compact ? 15 : 17} className={tone} />;
      })}
      <span className="sr-only">{label}</span>
    </span>
  );
}
