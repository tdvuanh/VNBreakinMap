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
  /** UC-06: vị trí hiện tại của người dùng (chỉ giữ tạm client-side) */
  userLocation?: { lat: number; lng: number } | null;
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
  userLocation = null,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const pickMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const userMarkerRef = useRef<mapboxgl.Marker | null>(null);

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
      const photoUrl = loc.photos[0]?.url;
      const initial = loc.name.trim().charAt(0).toUpperCase() || "?";

      const el = document.createElement("div");
      el.style.display = "flex";
      el.style.flexDirection = "column";
      el.style.alignItems = "center";
      el.style.cursor = "pointer";

      const pill = document.createElement("div");
      pill.style.display = "flex";
      pill.style.alignItems = "center";
      pill.style.gap = "6px";
      pill.style.background = "#fff";
      pill.style.borderRadius = "999px";
      pill.style.padding = "3px 12px 3px 3px";
      pill.style.boxShadow = "0 3px 10px rgba(0,0,0,.25)";
      pill.style.border = "1px solid #e7e5e0";
      pill.style.maxWidth = "160px";
      pill.style.transition = "transform .15s ease";

      const avatar = document.createElement("div");
      avatar.style.width = "26px";
      avatar.style.height = "26px";
      avatar.style.borderRadius = "50%";
      avatar.style.flexShrink = "0";
      avatar.style.border = "2px solid #ff7a1a";
      avatar.style.overflow = "hidden";
      avatar.style.display = "flex";
      avatar.style.alignItems = "center";
      avatar.style.justifyContent = "center";
      avatar.style.background = "#ff7a1a";
      avatar.style.color = "#fff";
      avatar.style.fontSize = "11px";
      avatar.style.fontWeight = "800";

      if (photoUrl) {
        const img = document.createElement("img");
        img.src = photoUrl;
        img.alt = loc.name;
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "cover";
        avatar.appendChild(img);
      } else {
        avatar.textContent = initial;
      }

      const label = document.createElement("span");
      label.textContent = loc.name;
      label.style.fontSize = "11px";
      label.style.fontWeight = "700";
      label.style.color = "#1a1a1a";
      label.style.whiteSpace = "nowrap";
      label.style.overflow = "hidden";
      label.style.textOverflow = "ellipsis";

      pill.appendChild(avatar);
      pill.appendChild(label);

      const tail = document.createElement("div");
      tail.style.width = "0";
      tail.style.height = "0";
      tail.style.borderLeft = "5px solid transparent";
      tail.style.borderRight = "5px solid transparent";
      tail.style.borderTop = "6px solid #fff";
      tail.style.marginTop = "-1px";
      tail.style.filter = "drop-shadow(0 2px 1px rgba(0,0,0,.15))";

      el.appendChild(pill);
      el.appendChild(tail);

      el.addEventListener("mouseenter", () => {
        pill.style.transform = "scale(1.08)";
        el.style.zIndex = "10";
      });
      el.addEventListener("mouseleave", () => {
        pill.style.transform = "scale(1)";
        el.style.zIndex = "0";
      });

      const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([loc.lng, loc.lat])
        .addTo(map);
      el.addEventListener("click", () => onSelect?.(loc.id));
      markersRef.current.push(marker);
    });
  }, [locations, onSelect, pickable]);

  // UC-06: hiện chấm "vị trí của bạn" + pan/zoom bản đồ về đó khi có vị trí mới.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!userLocation) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }

    if (!userMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "user-location-dot";
      userMarkerRef.current = new mapboxgl.Marker({ element: el, anchor: "center" })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lng, userLocation.lat]);
    }

    map.flyTo({
      center: [userLocation.lng, userLocation.lat],
      zoom: Math.max(map.getZoom(), 14),
      speed: 1.2,
    });
  }, [userLocation]);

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
