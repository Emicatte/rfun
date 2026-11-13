import { DEVICE_ICON, DEVICE_LABEL } from "./icons";

/** Availability: a dot plus a word, never colour alone. `onMedia` for dark panels. */
export function StatusBadge({ status, onMedia = false }: { status: "active" | "coming_soon" | "disabled"; onMedia?: boolean }) {
  const text = status === "active" ? "Available" : status === "coming_soon" ? "Coming soon" : "Unavailable";
  const dot = status === "active" ? "bg-success" : status === "coming_soon" ? "bg-warning" : "bg-ink-3";
  return (
    <span className={`inline-flex items-center gap-1.5 text-label ${onMedia ? "text-on-media" : status === "active" ? "text-success" : "text-ink-2"}`}>
      <span className={`size-1.5 rounded-full ${onMedia && status === "active" ? "bg-[#4fd39a]" : dot}`} aria-hidden="true" />
      {text}
    </span>
  );
}

export function DeviceList({ devices, compact = false, onMedia = false }: { devices: string[]; compact?: boolean; onMedia?: boolean }) {
  const label = devices.map((d) => DEVICE_LABEL[d] ?? d).join(", ");
  return (
    <span className="inline-flex items-center gap-1" title={`Plays on: ${label}`}>
      {(["desktop", "tablet", "mobile"] as const).map((d) => {
        const Icon = DEVICE_ICON[d];
        const on = devices.includes(d);
        const tone = onMedia ? (on ? "text-on-media" : "text-on-media/30") : on ? "text-ink" : "text-line-strong";
        return <Icon key={d} size={compact ? 15 : 17} className={tone} />;
      })}
      <span className="sr-only">Plays on: {label}</span>
    </span>
  );
}

/** What kind of experience this is: the main distinction users navigate by. */
export const TYPE_LABEL = { game: "Game", "ai-tool": "Creative tool" } as const;

export function KindTag({ kind, multiplayer }: { kind: "game" | "ai-tool"; multiplayer?: boolean }) {
  const label = kind === "ai-tool" ? "Creative tool" : multiplayer ? "Multiplayer game" : "Browser game";
  return <span className="text-label text-ink-2">{label}</span>;
}
