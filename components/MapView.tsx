"use client";

import { useCallback, useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import { Location } from "@/lib/types";
import {
  useClusteredLocations,
  ClusterPoint,
  CLUSTER_BREAK_ZOOM,
} from "@/hooks/use-clustered-locations";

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
  /** UC-07: locationId -> số người đang check-in (ẩn danh) */
  checkinCounts?: Record<string, number>;
  /**
   * Tối ưu query size theo zoom (xem
   * artifacts/breaking-map-marker-clustering-design.md): khi bật, MapView
   * tự gọi RPC get_locations_clustered theo viewport hiện tại (load +
   * moveend, debounce) thay vì vẽ marker từ prop `locations`.
   */
  clustered?: boolean;
  /** Từ khoá tìm kiếm — chỉ dùng khi clustered=true, lọc ngay ở server. */
  search?: string;
}

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

/** Dựng DOM cho 1 pin "ảnh + tên địa điểm" — dùng chung cho chế độ prop-based
 * (locations) và chế độ clustered (điểm lẻ, is_cluster=false). */
function createLocationPinElement(opts: {
  name: string;
  photoUrl?: string;
  checkinCount: number;
}): HTMLDivElement {
  const { name, photoUrl, checkinCount } = opts;
  const isLive = checkinCount > 0;
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  const el = document.createElement("div");
  el.style.position = "relative";
  el.style.display = "flex";
  el.style.flexDirection = "column";
  el.style.alignItems = "center";
  el.style.cursor = "pointer";

  const pill = document.createElement("div");
  pill.style.display = "flex";
  pill.style.alignItems = "center";
  pill.style.gap = "6px";
  pill.style.background = isLive ? "#fff5f4" : "#fff";
  pill.style.borderRadius = "999px";
  pill.style.padding = "3px 12px 3px 3px";
  pill.style.boxShadow = "0 3px 10px rgba(0,0,0,.25)";
  pill.style.border = isLive ? "1.5px solid #d84a3f" : "1px solid #e7e5e0";
  pill.style.maxWidth = "160px";
  pill.style.transition = "transform .15s ease";

  // Wrapper giữ vòng pulse (::after) + badge — overflow visible, không bị
  // cắt bởi bo tròn của avatar bên trong (avatar cần overflow hidden để
  // clip ảnh, nên tách riêng 2 lớp).
  const avatarWrap = document.createElement("div");
  avatarWrap.style.position = "relative";
  avatarWrap.style.width = "26px";
  avatarWrap.style.height = "26px";
  avatarWrap.style.flexShrink = "0";
  if (isLive) avatarWrap.className = "checkin-live-ring";

  const avatar = document.createElement("div");
  avatar.style.width = "100%";
  avatar.style.height = "100%";
  avatar.style.borderRadius = "50%";
  avatar.style.border = `2px solid ${isLive ? "#d84a3f" : "#ff7a1a"}`;
  avatar.style.overflow = "hidden";
  avatar.style.display = "flex";
  avatar.style.alignItems = "center";
  avatar.style.justifyContent = "center";
  avatar.style.background = isLive ? "#d84a3f" : "#ff7a1a";
  avatar.style.color = "#fff";
  avatar.style.fontSize = "11px";
  avatar.style.fontWeight = "800";

  if (photoUrl) {
    const img = document.createElement("img");
    img.src = photoUrl;
    img.alt = name;
    img.style.width = "100%";
    img.style.height = "100%";
    img.style.objectFit = "cover";
    avatar.appendChild(img);
  } else {
    avatar.textContent = initial;
  }
  avatarWrap.appendChild(avatar);

  if (isLive) {
    const badge = document.createElement("div");
    badge.textContent = String(checkinCount);
    badge.style.position = "absolute";
    badge.style.top = "-6px";
    badge.style.right = "-6px";
    badge.style.minWidth = "16px";
    badge.style.height = "16px";
    badge.style.padding = "0 3px";
    badge.style.borderRadius = "999px";
    badge.style.background = "#d84a3f";
    badge.style.color = "#fff";
    badge.style.fontSize = "10px";
    badge.style.fontWeight = "800";
    badge.style.display = "flex";
    badge.style.alignItems = "center";
    badge.style.justifyContent = "center";
    badge.style.border = "2px solid #fff";
    badge.style.boxShadow = "0 1px 4px rgba(0,0,0,.3)";
    avatarWrap.appendChild(badge);
  }

  const label = document.createElement("span");
  label.textContent = name;
  label.style.fontSize = "11px";
  label.style.fontWeight = "700";
  label.style.color = "#1a1a1a";
  label.style.whiteSpace = "nowrap";
  label.style.overflow = "hidden";
  label.style.textOverflow = "ellipsis";

  pill.appendChild(avatarWrap);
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

  return el;
}

/** Bong bóng cụm (nhiều địa điểm gộp lại ở zoom thấp) — chỉ hiện số lượng.
 * Lưu ý: `el` (gốc trả về) là phần tử Mapbox dùng để định vị marker bằng
 * transform/translate3d riêng của nó — TUYỆT ĐỐI không set `el.style.transform`
 * ở đây (sẽ ghi đè mất vị trí, marker bật về góc trên-trái bản đồ). Hiệu ứng
 * hover phải scale 1 lớp con riêng (`bubble`), giống cách createLocationPinElement
 * đã làm với `pill`. */
function createClusterBubbleElement(count: number): HTMLDivElement {
  const size = count >= 50 ? 46 : count >= 10 ? 40 : 34;

  const el = document.createElement("div");
  el.style.display = "flex";
  el.style.alignItems = "center";
  el.style.justifyContent = "center";
  el.style.cursor = "pointer";

  const bubble = document.createElement("div");
  bubble.style.width = `${size}px`;
  bubble.style.height = `${size}px`;
  bubble.style.borderRadius = "50%";
  bubble.style.background = "#ff7a1a";
  bubble.style.border = "3px solid #fff";
  bubble.style.boxShadow = "0 3px 10px rgba(0,0,0,.35)";
  bubble.style.display = "flex";
  bubble.style.alignItems = "center";
  bubble.style.justifyContent = "center";
  bubble.style.color = "#fff";
  bubble.style.fontWeight = "800";
  bubble.style.fontSize = count >= 100 ? "12px" : "13px";
  bubble.style.transition = "transform .15s ease";
  bubble.textContent = String(count);

  el.appendChild(bubble);
  el.addEventListener("mouseenter", () => (bubble.style.transform = "scale(1.1)"));
  el.addEventListener("mouseleave", () => (bubble.style.transform = "scale(1)"));
  return el;
}

export default function MapView({
  locations,
  onSelect,
  pickable = false,
  pickedPosition,
  onPick,
  center = [106.6917, 10.7877],
  zoom = 12,
  userLocation = null,
  checkinCounts = {},
  clustered = false,
  search = "",
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const pickMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const userMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const searchRef = useRef(search);
  const onSelectRef = useRef(onSelect);

  const { points, fetchedZoom, fetchClustered } = useClusteredLocations();

  useEffect(() => {
    searchRef.current = search;
  }, [search]);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  const refetchFromMap = useCallback(
    (map: mapboxgl.Map) => {
      const b = map.getBounds();
      if (!b) return;
      fetchClustered(
        {
          minLat: b.getSouth(),
          minLng: b.getWest(),
          maxLat: b.getNorth(),
          maxLng: b.getEast(),
        },
        map.getZoom(),
        searchRef.current,
      );
    },
    [fetchClustered],
  );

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
    // Đặt ở góc trên-phải (thay vì bottom-right mặc định) để không bị đè bởi
    // NearbyStrip (dải "gần nhất") + nút FAB "Đăng địa điểm" ở đáy bản đồ.
    map.addControl(
      new mapboxgl.NavigationControl({ showCompass: false }),
      "top-right",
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
    map.on("load", () => {
      map.resize();
      if (clustered) refetchFromMap(map);
    });
    const resizeTimeout = setTimeout(() => map.resize(), 300);

    // Tối ưu query size: gọi lại RPC clustered mỗi khi pan/zoom xong,
    // debounce 300ms để không bắn dồn dập lúc đang kéo/zoom liên tục.
    let moveendTimeout: ReturnType<typeof setTimeout> | undefined;
    const handleMoveEnd = () => {
      if (!clustered) return;
      clearTimeout(moveendTimeout);
      moveendTimeout = setTimeout(() => refetchFromMap(map), 300);
    };
    map.on("moveend", handleMoveEnd);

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
      clearTimeout(moveendTimeout);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Search đổi (chế độ clustered) -> fetch lại ngay theo viewport hiện tại,
  // không cần đợi pan/zoom.
  useEffect(() => {
    if (!clustered || !mapRef.current) return;
    refetchFromMap(mapRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clustered, search]);

  // Cập nhật pin địa điểm — chế độ prop-based (danh sách địa điểm truyền
  // thẳng qua prop `locations`, không tối ưu theo zoom). Bỏ qua khi
  // clustered=true (dùng effect riêng bên dưới).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || pickable || clustered) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    locations.forEach((loc) => {
      const el = createLocationPinElement({
        name: loc.name,
        photoUrl: loc.photos[0]?.url,
        checkinCount: checkinCounts[loc.id] ?? 0,
      });
      const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([loc.lng, loc.lat])
        .addTo(map);
      el.addEventListener("click", () => onSelect?.(loc.id));
      markersRef.current.push(marker);
    });
  }, [locations, onSelect, pickable, clustered, checkinCounts]);

  // Cập nhật pin — chế độ clustered: dữ liệu tới từ RPC get_locations_clustered
  // (xem lib/use-clustered-locations.ts), tự đổi theo viewport + zoom.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || pickable || !clustered) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // Dưới ngưỡng CLUSTER_BREAK_ZOOM, LUÔN hiện dạng bong bóng số — kể cả
    // "cụm" chỉ có 1 điểm — để tránh pill to (ảnh+tên) đứng lẫn với bong
    // bóng số ở cùng 1 mức zoom, gây rối mắt/chồng lấn trên bản đồ.
    const showAsPill = fetchedZoom >= CLUSTER_BREAK_ZOOM;

    points.forEach((p: ClusterPoint) => {
      if (!showAsPill || p.isCluster) {
        const el = createClusterBubbleElement(p.locationCount);
        const marker = new mapboxgl.Marker({ element: el, anchor: "center" })
          .setLngLat([p.lng, p.lat])
          .addTo(map);
        el.addEventListener("click", () => {
          if (p.locationCount > 1) {
            map.flyTo({
              center: [p.lng, p.lat],
              zoom: Math.min(map.getZoom() + 4, CLUSTER_BREAK_ZOOM + 1),
              speed: 1.2,
            });
          } else {
            onSelectRef.current?.(p.representativeId);
          }
        });
        markersRef.current.push(marker);
      } else {
        const el = createLocationPinElement({
          name: p.name ?? "Địa điểm",
          photoUrl: p.photoUrl,
          checkinCount: checkinCounts[p.representativeId] ?? 0,
        });
        const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
          .setLngLat([p.lng, p.lat])
          .addTo(map);
        el.addEventListener("click", () =>
          onSelectRef.current?.(p.representativeId),
        );
        markersRef.current.push(marker);
      }
    });
  }, [points, fetchedZoom, pickable, clustered, checkinCounts]);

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
      userMarkerRef.current = new mapboxgl.Marker({
        element: el,
        anchor: "center",
      })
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
