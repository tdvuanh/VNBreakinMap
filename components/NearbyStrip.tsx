"use client";

import { MapPin } from "lucide-react";
import { Location } from "@/lib/types";
import { haversineKm, formatDistance } from "@/lib/geo";

interface NearbyStripProps {
  /** Danh sách địa điểm đã duyệt (đã lọc theo tìm kiếm nếu có) — component tự sort lại theo khoảng cách. */
  locations: Location[];
  userLocation: { lat: number; lng: number } | null;
  onSelect: (id: string) => void;
  onViewAll: () => void;
  /** Số thẻ hiện trong dải cuộn ngang. */
  limit?: number;
}

// Giải quyết vấn đề: bản đồ hiển thị đúng vị trí hiện tại + giữ nguyên zoom
// mặc định của Mapbox, nhưng nếu xung quanh không có địa điểm nào trong
// khung nhìn thì người dùng không biết được. Thay vì đổi hành vi bản đồ (tự
// zoom ra...), thêm 1 dải CỐ ĐỊNH ở đáy bản đồ luôn cho biết địa điểm gần
// nhất (tính trên toàn bộ dữ liệu, không giới hạn viewport hiện tại) kèm
// khoảng cách thật — chốt phương án B (dải cố định, không phải bottom sheet
// kéo được) ngày 2026-07-27. Luôn hiện khi đã có userLocation (không giới
// hạn theo việc viewport đang trống hay không — để đơn giản hoá, xem trao
// đổi thiết kế trong hội thoại).
export default function NearbyStrip({
  locations,
  userLocation,
  onSelect,
  onViewAll,
  limit = 5,
}: NearbyStripProps) {
  if (!userLocation || locations.length === 0) return null;

  const nearest = [...locations]
    .map((loc) => ({ loc, km: haversineKm(userLocation, loc) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);

  if (nearest.length === 0) return null;

  return (
    <div className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-border bg-surface px-3 pb-4 pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-[12px] text-ink-mute">
          Gần nhất:{" "}
          <b className="font-bold text-ink">{formatDistance(nearest[0].km)}</b>
        </span>
        <button onClick={onViewAll} className="text-[12px] font-bold text-accent">
          Xem tất cả →
        </button>
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {nearest.map(({ loc, km }) => {
          const thumb = loc.photos[0]?.url;
          return (
            <button
              key={loc.id}
              onClick={() => onSelect(loc.id)}
              className="flex w-[132px] flex-shrink-0 flex-col gap-1.5 rounded-xl2 border border-border p-2 text-left"
            >
              <div
                className="h-16 w-full flex-shrink-0 rounded-lg bg-surface-soft bg-cover bg-center"
                style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
              >
                {!thumb && (
                  <div className="flex h-full w-full items-center justify-center">
                    <MapPin size={18} className="text-accent" />
                  </div>
                )}
              </div>
              <span className="truncate text-[11.5px] font-bold leading-tight">
                {loc.name}
              </span>
              <span className="text-[11px] text-ink-mute">{formatDistance(km)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
