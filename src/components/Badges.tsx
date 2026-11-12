import { DEVICE_ICON, DEVICE_LABEL } from "./icons";

export function StatusBadge({ status }: { status: "active" | "coming_soon" | "disabled" }) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[0.8rem] font-semibold text-paper">
        <span className="size-2 rounded-full bg-volt" aria-hidden="true" />
        Live
      </span>
    );
  }
  if (status === "coming_soon") {
    return <span className="inline-flex items-center rounded-full border border-white/20 px-2.5 py-0.5 text-[0.75rem] font-semibold text-mute">Coming soon</span>;
  }
  return <span className="inline-flex items-center rounded-full bg-ink-3 px-2.5 py-0.5 text-[0.75rem] font-semibold text-faint">Unavailable</span>;
}

export function DeviceList({ devices, compact = false }: { devices: string[]; compact?: boolean }) {
  const label = devices.map((d) => DEVICE_LABEL[d] ?? d).join(", ");
  return (
    <span className="inline-flex items-center gap-1.5 text-mute" title={label}>
      {(["desktop", "tablet", "mobile"] as const).map((d) => {
        const Icon = DEVICE_ICON[d];
        const on = devices.includes(d);
        return <Icon key={d} size={compact ? 15 : 17} className={on ? "text-paper" : "text-ink-4"} />;
      })}
      <span className="sr-only">Plays on: {label}</span>
    </span>
  );
}

export const TYPE_LABEL = { game: "Game", "ai-tool": "Creative tool" } as const;
