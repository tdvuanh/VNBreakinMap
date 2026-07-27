"use client";

import { useCallback, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

// Từ mức zoom này trở lên, server hết clustering (mỗi điểm luôn đứng riêng —
// xem CLUSTER_BREAK_ZOOM trong get_locations_clustered) nên client mới đáng
// hiện pill đầy đủ ảnh+tên. Dưới ngưỡng này LUÔN hiện dạng bong bóng số
// lượng, kể cả với các "cụm" chỉ có 1 điểm — tránh tình trạng bong bóng số
// và pill to xen lẫn nhau gây rối mắt/chồng lấn ở zoom thấp.
export const CLUSTER_BREAK_ZOOM = 15;

export interface ClusterPoint {
  clusterId: string;
  isCluster: boolean;
  locationCount: number;
  lat: number;
  lng: number;
  /** null khi isCluster = true, hoặc khi đang ở chế độ bong bóng (zoom thấp) */
  name: string | null;
  floorType: string | null;
  representativeId: string;
  /** ảnh của representativeId — chỉ điền khi thật sự sẽ hiện dạng pill */
  photoUrl?: string;
}

interface RawRow {
  cluster_id: string;
  is_cluster: boolean;
  location_count: number;
  lat: number;
  lng: number;
  name: string | null;
  floor_type: string | null;
  active_checkin_count: number;
  representative_id: string;
}

interface Bounds {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

/**
 * UC phi chức năng: tối ưu query size theo zoom (xem
 * artifacts/breaking-map-marker-clustering-design.md). Trả về 1 hàm
 * `fetchClustered` để MapView tự gọi mỗi khi viewport đổi (load/moveend),
 * thay vì fetch 1 lần toàn bộ dữ liệu như useRemoteLocations.
 */
export function useClusteredLocations() {
  const [points, setPoints] = useState<ClusterPoint[]>([]);
  const [fetchedZoom, setFetchedZoom] = useState(0);
  const [loading, setLoading] = useState(false);
  const requestIdRef = useRef(0);

  const fetchClustered = useCallback(
    async (bounds: Bounds, zoom: number, search?: string) => {
      const requestId = ++requestIdRef.current;
      const roundedZoom = Math.round(zoom);
      setLoading(true);

      const { data, error } = await supabase.rpc("get_locations_clustered", {
        min_lat: bounds.minLat,
        min_lng: bounds.minLng,
        max_lat: bounds.maxLat,
        max_lng: bounds.maxLng,
        zoom: roundedZoom,
        search: search?.trim() || null,
      });

      // Bỏ qua kết quả nếu đã có request mới hơn bắn đi sau đó (tránh
      // race condition khi kéo/zoom bản đồ liên tục).
      if (requestId !== requestIdRef.current) return;

      if (error) {
        console.error("[get_locations_clustered]", error.message);
        setLoading(false);
        return;
      }

      const rows = (data ?? []) as RawRow[];
      const showPills = roundedZoom >= CLUSTER_BREAK_ZOOM;

      // Chỉ cần ảnh khi thật sự sẽ hiện dạng pill (zoom đủ cao) — ở zoom
      // thấp mọi điểm đều hiện dạng bong bóng số, không cần ảnh, đỡ thêm
      // 1 round-trip không cần thiết (đúng tinh thần "tối ưu query size").
      const photoByLocation = new Map<string, string>();
      if (showPills) {
        const singleIds = rows.filter((r) => !r.is_cluster).map((r) => r.representative_id);
        if (singleIds.length > 0) {
          const { data: photoRows } = await supabase
            .from("location_photos")
            .select("location_id, url, sort_order")
            .in("location_id", singleIds)
            .order("sort_order", { ascending: true });

          for (const p of (photoRows ?? []) as { location_id: string; url: string }[]) {
            if (!photoByLocation.has(p.location_id)) photoByLocation.set(p.location_id, p.url);
          }
        }
      }

      if (requestId !== requestIdRef.current) return;

      setPoints(
        rows.map((r) => ({
          clusterId: r.cluster_id,
          isCluster: r.is_cluster,
          locationCount: r.location_count,
          lat: r.lat,
          lng: r.lng,
          name: r.name,
          floorType: r.floor_type,
          representativeId: r.representative_id,
          photoUrl: photoByLocation.get(r.representative_id),
        })),
      );
      setFetchedZoom(roundedZoom);
      setLoading(false);
    },
    [],
  );

  return { points, fetchedZoom, loading, fetchClustered };
}
