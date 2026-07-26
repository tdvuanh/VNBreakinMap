"use client";

import { useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import { Location } from "@/lib/types";

interface MapViewProps {
  locations: Location[];
  onSelect?: (id: string) => void;
  /** Chế độ chọn vị trí cho form đăng địa điểm mới */
  pickable?: boolean;
  pickedPosition?: { lat: number; lng: number };
  onPick?: (pos: { lat: number; lng: number }) => void;
  center?: [number, number];
  zoom?: number;
}

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

export default function MapView({
  locations,
  onSelect,
  pickable = false,
  pickedPosition,
  onPick,
  center = [106.6917, 10.7877],
  zoom = 12,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const pickMarkerRef = useRef<mapboxgl.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    if (!TOKEN) {
      return; // sẽ hiện fallback báo thiếu token bên dưới
    }
    mapboxgl.accessToken = TOKEN;

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center,
      zoom,
    });
    map.addControl(
      new mapboxgl.NavigationControl({ showCompass: false }),
      "bottom-right",
    );
    mapRef.current = map;

    // Next.js dev mode đôi khi chèn CSS sau khi component đã mount, nên lúc
    // Mapbox đo kích thước khung chứa lần đầu có thể ra 0x0. ResizeObserver
    // đảm bảo mỗi khi khung chứa đổi kích thước thật (kể cả sau khi CSS load
    // xong) thì map tự resize lại, không phụ thuộc thời điểm CSS sẵn sàng.
    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerRef.current);

    // Lớp an toàn bổ sung: ép resize thêm 1 lần sau khi map load xong và
    // sau 300ms, phòng trường hợp lần đo đầu tiên bị 0x0 mà ResizeObserver
    // không kịp bắn lại (một số trình duyệt chỉ báo khi kích thước thực sự
    // đổi, nếu container "âm thầm" đã đúng kích thước ngay từ đầu thì
    // ResizeObserver không có gì để báo).
    map.on("load", () => map.resize());
    const resizeTimeout = setTimeout(() => map.resize(), 300);

    if (pickable) {
      const marker = new mapboxgl.Marker({ color: "#ff7a1a", draggable: true })
        .setLngLat(
          pickedPosition ? [pickedPosition.lng, pickedPosition.lat] : center,
        )
        .addTo(map);
      marker.on("dragend", () => {
        const pos = marker.getLngLat();
        onPick?.({ lat: pos.lat, lng: pos.lng });
      });
      map.on("click", (e) => {
        marker.setLngLat(e.lngLat);
        onPick?.({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      });
      pickMarkerRef.current = marker;
    }

    return () => {
      clearTimeout(resizeTimeout);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cập nhật pin địa điểm (chế độ xem bản đồ công khai)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || pickable) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    locations.forEach((loc) => {
      const el = document.createElement("div");
      el.style.width = "26px";
      el.style.height = "26px";
      el.style.borderRadius = "50% 50% 50% 0";
      el.style.transform = "rotate(-45deg)";
      el.style.background = "#ff7a1a";
      el.style.boxShadow = "0 3px 8px rgba(0,0,0,.35)";
      el.style.cursor = "pointer";

      const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([loc.lng, loc.lat])
        .addTo(map);
      el.addEventListener("click", () => onSelect?.(loc.id));
      markersRef.current.push(marker);
    });
  }, [locations, onSelect, pickable]);

  if (!TOKEN) {
    return (
      <div
        style={{ position: "absolute", inset: 0 }}
        className="flex flex-col items-center justify-center gap-2 rounded-xl2 border border-dashed border-border bg-surface-soft p-6 text-center"
      >
        <p className="text-[13px] font-bold">Thiếu Mapbox access token</p>
        <p className="text-[11px] text-ink-mute">
          Tạo file <code className="rounded bg-surface px-1">.env.local</code>{" "}
          từ <code className="rounded bg-surface px-1">.env.local.example</code>
          , dán token vào biến{" "}
          <code className="rounded bg-surface px-1">
            NEXT_PUBLIC_MAPBOX_TOKEN
          </code>{" "}
          rồi restart{" "}
          <code className="rounded bg-surface px-1">npm run dev</code>.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ position: "absolute", inset: 0 }}
      className="rounded-xl2 border border-border"
    />
  );
}
