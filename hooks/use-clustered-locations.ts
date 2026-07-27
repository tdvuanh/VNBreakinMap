"use client";

import { useCallback, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

export interface ClusterPoint {
  clusterId: string;
  isCluster: boolean;
  locationCount: number;
  lat: number;
  lng: number;
  /** null khi isCluster = true */
  name: string | null;
  floorType: string | null;
  representativeId: string;
  /** ảnh của representativeId — chỉ điền cho điểm lẻ (isCluster=false) */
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
  const [loading, setLoading] = useState(false);
  const requestIdRef = useRef(0);

  const fetchClustered = useCallback(
    async (bounds: Bounds, zoom: number, search?: string) => {
      const requestId = ++requestIdRef.current;
      setLoading(true);

      const { data, error } = await supabase.rpc("get_locations_clustered", {
        min_lat: bounds.minLat,
        min_lng: bounds.minLng,
        max_lat: bounds.maxLat,
        max_lng: bounds.maxLng,
        zoom: Math.round(zoom),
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
      const singleIds = rows
        .filter((r) => !r.is_cluster)
        .map((r) => r.representative_id);

      const photoByLocation = new Map<string, string>();
      if (singleIds.length > 0) {
        const { data: photoRows } = await supabase
          .from("location_photos")
          .select("location_id, url, sort_order")
          .in("location_id", singleIds)
          .order("sort_order", { ascending: true });

        for (const p of (photoRows ?? []) as {
          location_id: string;
          url: string;
        }[]) {
          if (!photoByLocation.has(p.location_id))
            photoByLocation.set(p.location_id, p.url);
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
      setLoading(false);
    },
    [],
  );

  return { points, loading, fetchClustered };
}
