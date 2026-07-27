import Link from "next/link";
import { LocateFixed, Flame } from "lucide-react";
import { Location } from "@/lib/types";
import { formatDistance } from "@/lib/geo";
import StatusBadge from "./StatusBadge";

export default function LocationCard({
  location,
  showStatus = false,
  distanceKm,
  checkinCount,
}: {
  location: Location;
  showStatus?: boolean;
  /** UC-06: khoảng cách tới vị trí hiện tại của người dùng (km), nếu có */
  distanceKm?: number;
  /** UC-07: số người đang check-in tại địa điểm (ẩn danh), nếu có */
  checkinCount?: number;
}) {
  const thumb = location.photos[0]?.url;
  const isLive = !!checkinCount;
  return (
    <Link
      href={`/locations/${location.id}`}
      className={`mb-3 flex gap-3 rounded-2xl border p-2.5 shadow-sm ${
        isLive ? "border-danger/40 bg-danger/5" : "border-border bg-surface"
      }`}
    >
      <div className="relative h-14 w-14 flex-shrink-0">
        <div
          className="h-14 w-14 rounded-xl bg-surface-soft bg-cover bg-center"
          style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
        />
        {isLive && (
          <span className="absolute -left-1.5 -top-1.5 flex items-center gap-0.5 rounded-full border-2 border-surface bg-danger px-1.5 py-0.5 text-[9px] font-extrabold text-white shadow">
            <Flame size={9} /> {checkinCount}
          </span>
        )}
      </div>
      <div className="flex flex-col justify-center gap-1">
        <div className="text-[13px] font-bold leading-tight">{location.name}</div>
        <div className="flex flex-wrap items-center gap-1 text-[11px] text-ink-mute">
          <span>{location.city}</span>
          {distanceKm !== undefined && (
            <span className="flex items-center gap-0.5 font-semibold text-accent">
              <span aria-hidden>•</span>
              <LocateFixed size={10} />
              {formatDistance(distanceKm)}
            </span>
          )}
        </div>
        {isLive && (
          <span className="w-fit text-[11px] font-bold text-danger">
            {checkinCount} người đang tập ở đây
          </span>
        )}
        {showStatus && (
          <div className="mt-0.5">
            <StatusBadge status={location.status} note={location.rejectNote} />
          </div>
        )}
      </div>
    </Link>
  );
}
