// Tiện ích tính khoảng cách phía client cho tính năng "Định vị tôi" (UC-06).
// Toàn bộ tính toán chạy trên máy người dùng — không gọi API bên ngoài,
// không gửi toạ độ lên Supabase.

export interface LatLng {
  lat: number;
  lng: number;
}

/** Khoảng cách đường chim bay giữa 2 toạ độ (km), công thức Haversine. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371; // bán kính Trái Đất (km)
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  return R * c;
}

/** Format khoảng cách: dưới 1km hiện theo mét, từ 1km trở lên hiện 1 số thập phân. */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}
