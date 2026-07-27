"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { Location, LocationPhoto } from "../lib/types";

// Bounding box phủ toàn bộ lãnh thổ Việt Nam (kể cả Hoàng Sa/Trường Sa lệch
// một chút cũng không sao vì chỉ dùng để lọc, không hiển thị ranh giới).
const VN_BOUNDS = { minLat: 8.0, maxLat: 24.0, minLng: 101.5, maxLng: 110.5 };

// Kiểu dữ liệu thô trả về từ RPC get_locations_in_bounds (snake_case, có
// kèm active_checkin_count — xem breaking-map-schema.sql). Cột này KHÔNG
// được dùng ở đây vì UC-07 (check-in) vẫn đang mô phỏng phía client
// (lib/store.tsx) — check_ins thật trong Supabase hiện luôn = 0.
interface RemoteLocationRow {
  id: string;
  name: string;
  description: string | null;
  lat: number;
  lng: number;
  address: string | null;
  city: string | null;
  floor_type: string | null;
  has_shelter: boolean | null;
  active_hours: string | null;
  status: string;
  submitted_by: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  active_checkin_count: number;
}

function mapRow(
  row: RemoteLocationRow,
  photosByLocation: Map<string, LocationPhoto[]>,
): Location {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    lat: row.lat,
    lng: row.lng,
    address: row.address ?? "",
    city: row.city ?? "",
    floorType: row.floor_type ?? "",
    hasShelter: row.has_shelter ?? false,
    activeHours: row.active_hours ?? "",
    status: row.status as Location["status"],
    submittedBy: row.submitted_by,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    rejectNote: null, // real schema chưa có cột này (xem ghi chú bàn giao)
    facebookGroup: null, // real schema chưa có cột này (xem ghi chú bàn giao)
    photos: photosByLocation.get(row.id) ?? [],
    createdAt: row.created_at,
  };
}

/**
 * UC: xem bản đồ/danh sách công khai — đọc thẳng từ Supabase thật
 * (bảng locations + location_photos qua RPC get_locations_in_bounds).
 * CHỈ đọc — các luồng cần đăng nhập (đăng địa điểm, check-in, report,
 * của tôi, admin duyệt) vẫn dùng mock store (lib/store.tsx) cho tới khi
 * có xác thực SĐT thật.
 */
export function useRemoteLocations() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const { data: rows, error: rpcError } = await supabase.rpc(
        "get_locations_in_bounds",
        {
          min_lat: VN_BOUNDS.minLat,
          min_lng: VN_BOUNDS.minLng,
          max_lat: VN_BOUNDS.maxLat,
          max_lng: VN_BOUNDS.maxLng,
        },
      );

      if (cancelled) return;

      if (rpcError) {
        setError(rpcError.message);
        setLoading(false);
        return;
      }

      const locationIds = (rows as RemoteLocationRow[]).map((r) => r.id);
      const photosByLocation = new Map<string, LocationPhoto[]>();

      if (locationIds.length > 0) {
        const { data: photoRows, error: photoError } = await supabase
          .from("location_photos")
          .select("id, location_id, url, sort_order")
          .in("location_id", locationIds)
          .order("sort_order", { ascending: true });

        if (!photoError && photoRows) {
          for (const p of photoRows as {
            id: string;
            location_id: string;
            url: string;
            sort_order: number;
          }[]) {
            const list = photosByLocation.get(p.location_id) ?? [];
            list.push({ id: p.id, url: p.url, sortOrder: p.sort_order });
            photosByLocation.set(p.location_id, list);
          }
        }
      }

      if (cancelled) return;
      setLocations(
        (rows as RemoteLocationRow[]).map((r) => mapRow(r, photosByLocation)),
      );
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return { locations, loading, error };
}

/**
 * Lấy 1 địa điểm theo id trực tiếp từ Supabase (kèm ảnh) — dùng cho trang
 * chi tiết khi id không khớp với mock store (tức là địa điểm tới từ Bản
 * đồ/Danh sách công khai, không phải từ luồng "Của tôi"/mock).
 * RLS locations_select tự giới hạn: anon chỉ thấy được status='approved'.
 */
export function useRemoteLocationById(id: string | undefined) {
  const [location, setLocation] = useState<Location | null>(null);
  const [loading, setLoading] = useState(!!id);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from("locations")
        .select(
          "id, name, description, lat, lng, address, city, floor_type, has_shelter, active_hours, status, submitted_by, reviewed_by, reviewed_at, created_at, updated_at, location_photos(id, url, sort_order)",
        )
        .eq("id", id)
        .maybeSingle();

      if (cancelled) return;

      if (fetchError) {
        setError(fetchError.message);
        setLoading(false);
        return;
      }
      if (!data) {
        setLocation(null);
        setLoading(false);
        return;
      }

      const photos: LocationPhoto[] = (
        (data.location_photos as {
          id: string;
          url: string;
          sort_order: number;
        }[]) ?? []
      )
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((p) => ({ id: p.id, url: p.url, sortOrder: p.sort_order }));

      setLocation({
        id: data.id,
        name: data.name,
        description: data.description ?? "",
        lat: data.lat,
        lng: data.lng,
        address: data.address ?? "",
        city: data.city ?? "",
        floorType: data.floor_type ?? "",
        hasShelter: data.has_shelter ?? false,
        activeHours: data.active_hours ?? "",
        status: data.status as Location["status"],
        submittedBy: data.submitted_by,
        reviewedBy: data.reviewed_by,
        reviewedAt: data.reviewed_at,
        rejectNote: null,
        facebookGroup: null,
        photos,
        createdAt: data.created_at,
      });
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return { location, loading, error };
}
