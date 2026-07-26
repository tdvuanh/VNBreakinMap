"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { MapPin, Clock, Users, Navigation, AlertTriangle } from "lucide-react";
import { useStore } from "@/lib/store";
import TopBar from "@/components/TopBar";
import StatusBadge from "@/components/StatusBadge";

export default function LocationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { getById, currentUserId } = useStore();
  const [reported, setReported] = useState(false);
  const location = getById(id);

  if (!location) {
    return (
      <div className="flex flex-1 flex-col">
        <TopBar title="Không tìm thấy" backHref="/" />
        <p className="p-6 text-center text-[12px] text-ink-mute">Địa điểm này không tồn tại (có thể đã bị gỡ).</p>
      </div>
    );
  }

  const isOwner = location.submittedBy === currentUserId;
  const photo = location.photos[0]?.url;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}`;

  return (
    <div className="flex flex-1 flex-col">
      <TopBar title="Chi tiết địa điểm" backHref="/" />

      <div
        className="h-48 flex-shrink-0 bg-cover bg-center bg-surface-soft"
        style={photo ? { backgroundImage: `url(${photo})` } : undefined}
      />

      <div className="flex-1 overflow-y-auto p-4">
        <div className="mb-1 flex items-start justify-between gap-2">
          <h1 className="font-display text-[19px] leading-tight tracking-wide">{location.name}</h1>
        </div>
        <p className="mb-3 text-[12px] text-ink-mute">{location.city}</p>

        {isOwner && (
          <div className="mb-3">
            <StatusBadge status={location.status} note={location.rejectNote} />
          </div>
        )}

        <div className="mb-4 flex flex-wrap gap-1.5">
          <span className="rounded-full border border-border bg-surface-soft px-3 py-1 text-[11px] font-semibold">
            🟫 {location.floorType}
          </span>
          {location.hasShelter && (
            <span className="rounded-full border border-border bg-surface-soft px-3 py-1 text-[11px] font-semibold">
              ☂ Có mái che
            </span>
          )}
          <span className="rounded-full border border-border bg-surface-soft px-3 py-1 text-[11px] font-semibold">
            🕒 {location.activeHours}
          </span>
        </div>

        <p className="mb-4 text-[12.5px] leading-relaxed">{location.description}</p>

        <div className="mb-3 flex gap-2.5 text-[12.5px]">
          <MapPin size={16} className="mt-0.5 flex-shrink-0 opacity-55" />
          <div>
            <span className="mb-0.5 block text-[10.5px] text-ink-mute">Địa chỉ</span>
            {location.address}
          </div>
        </div>
        <div className="mb-3 flex gap-2.5 text-[12.5px]">
          <Clock size={16} className="mt-0.5 flex-shrink-0 opacity-55" />
          <div>
            <span className="mb-0.5 block text-[10.5px] text-ink-mute">Giờ hoạt động</span>
            {location.activeHours}
          </div>
        </div>
        {location.facebookGroup && (
          <div className="mb-3 flex gap-2.5 text-[12.5px]">
            <Users size={16} className="mt-0.5 flex-shrink-0 opacity-55" />
            <div>
              <span className="mb-0.5 block text-[10.5px] text-ink-mute">Nhóm cộng đồng</span>
              Facebook: {location.facebookGroup}
            </div>
          </div>
        )}
      </div>

      <div className="flex-shrink-0 border-t border-border p-4 pb-6">
        <a
          href={directionsUrl}
          target="_blank"
          rel="noreferrer"
          className="mb-2 flex h-12 items-center justify-center gap-2 rounded-xl2 bg-accent text-[13.5px] font-bold text-white"
        >
          <Navigation size={16} /> Chỉ đường
        </a>
        <button
          disabled={reported}
          onClick={() => setReported(true)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl2 border border-border text-[13.5px] font-bold text-ink-mute disabled:opacity-60"
        >
          <AlertTriangle size={16} />
          {reported ? "Đã gửi báo cáo — cảm ơn bạn" : "Báo cáo sai thông tin"}
        </button>
      </div>
    </div>
  );
}
