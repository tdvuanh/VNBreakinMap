import Link from "next/link";
import { Location } from "@/lib/types";
import StatusBadge from "./StatusBadge";

export default function LocationCard({ location, showStatus = false }: { location: Location; showStatus?: boolean }) {
  const thumb = location.photos[0]?.url;
  return (
    <Link
      href={`/locations/${location.id}`}
      className="mb-3 flex gap-3 rounded-2xl border border-border bg-surface p-2.5 shadow-sm"
    >
      <div
        className="h-14 w-14 flex-shrink-0 rounded-xl bg-surface-soft bg-cover bg-center"
        style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
      />
      <div className="flex flex-col justify-center gap-1">
        <div className="text-[13px] font-bold leading-tight">{location.name}</div>
        <div className="text-[11px] text-ink-mute">{location.city}</div>
        {showStatus && (
          <div className="mt-0.5">
            <StatusBadge status={location.status} note={location.rejectNote} />
          </div>
        )}
      </div>
    </Link>
  );
}
