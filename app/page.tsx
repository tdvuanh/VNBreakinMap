"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Plus, List, Map as MapIcon, Loader2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useRemoteLocations } from "@/hooks/use-remote-locations";
import { useUserLocation } from "@/hooks/use-user-location";
import { haversineKm } from "@/lib/geo";
import MapView from "@/components/MapView";
import LocationCard from "@/components/LocationCard";
import BottomTabBar from "@/components/BottomTabBar";
import LocateMeButton from "@/components/LocateMeButton";
import NearbyStrip from "@/components/NearbyStrip";

export default function HomePage() {
  // Bản đồ/Danh sách công khai giờ đọc thẳng từ Supabase thật (chỉ đọc —
  // xem ghi chú trong lib/use-remote-locations.ts). Check-in (UC-07) vẫn
  // dùng mock store client-side như trước, hoạt động bình thường trên id
  // thật vì chỉ cần locationId dạng string.
  const { getActiveCheckinCount } = useStore();
  const { locations: approved, loading, error } = useRemoteLocations();
  const router = useRouter();
  const [tab, setTab] = useState<"map" | "list">("map");
  const [query, setQuery] = useState("");
  // UC-06: vị trí hiện tại — chỉ giữ tạm trong state client, không lưu
  // Supabase. `resolvingInitial` = true trong lúc đang cố lấy vị trí thật
  // ngay khi mở app (đã từng "granted") — mount MapView bị hoãn lại cho tới
  // khi có kết quả, để bản đồ khởi tạo đúng ngay tại vị trí người dùng thay
  // vì vẽ tạm ở TP.HCM rồi mới bay tới (xem hooks/use-user-location.ts).
  const {
    userLocation,
    locating,
    resolvingInitial,
    showConsent,
    toast,
    requestLocate,
    agree,
    dismiss,
  } = useUserLocation();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = !q
      ? approved
      : approved.filter(
          (l) =>
            l.name.toLowerCase().includes(q) ||
            l.city.toLowerCase().includes(q) ||
            l.floorType.toLowerCase().includes(q),
        );

    if (!userLocation) return base;
    // Sắp xếp gần → xa theo vị trí hiện tại của người dùng.
    return [...base].sort(
      (a, b) => haversineKm(userLocation, a) - haversineKm(userLocation, b),
    );
  }, [approved, query, userLocation]);

  // UC-07: locationId -> số người đang check-in (ẩn danh), cho badge trên
  // marker/thẻ danh sách. Phụ thuộc getActiveCheckinCount để tự tính lại
  // khi store.checkIns đổi (xem lib/store.tsx).
  const checkinCounts = useMemo(
    () =>
      Object.fromEntries(
        filtered.map((l) => [l.id, getActiveCheckinCount(l.id)]),
      ),
    [filtered, getActiveCheckinCount],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-14 flex-shrink-0 items-center gap-2 border-b border-border px-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-accent font-display text-[13px] text-white">
          B
        </div>
        <span className="font-display text-[15px] tracking-wide">
          BREAKING MAP VN
        </span>
      </header>

      <div className="flex-shrink-0 px-4 pt-3">
        <div className="flex h-10 items-center gap-2 rounded-full border border-border bg-surface-soft px-3.5">
          <Search size={15} className="text-ink-mute" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm khu vực, tên địa điểm, loại sàn..."
            className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-ink-mute"
          />
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <div className="flex h-9 flex-1 rounded-full border border-border bg-surface-soft p-1">
            <button
              onClick={() => setTab("map")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full text-[11.5px] font-bold ${
                tab === "map" ? "bg-accent text-white" : "text-ink-mute"
              }`}
            >
              <MapIcon size={13} /> Bản đồ
            </button>
            <button
              onClick={() => setTab("list")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full text-[11.5px] font-bold ${
                tab === "list" ? "bg-accent text-white" : "text-ink-mute"
              }`}
            >
              <List size={13} /> Danh sách
            </button>
          </div>
          <LocateMeButton
            active={!!userLocation}
            locating={locating}
            onClick={requestLocate}
            showConsent={showConsent}
            onAgree={agree}
            onDismiss={dismiss}
            toast={toast}
          />
        </div>
      </div>

      {error && (
        <p className="mx-4 mt-2 rounded-xl2 border border-danger/30 bg-danger/10 px-3 py-2 text-[11.5px] font-medium text-danger">
          Không tải được địa điểm từ Supabase: {error}
        </p>
      )}

      <div className="relative min-h-0 flex-1 px-4 py-3 mt-5">
        {tab === "map" ? (
          <>
            {resolvingInitial ? (
              // Đang cố lấy vị trí thật ngay khi mở app (đã từng "granted")
              // — hoãn mount bản đồ để tránh vẽ tạm ở center mặc định
              // (TP.HCM) rồi mới bay tới vị trí thật, gây giật hình.
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl2 border border-border bg-surface-soft">
                <Loader2 size={20} className="animate-spin text-accent" />
                <p className="text-[12px] font-medium text-ink-mute">
                  Đang định vị...
                </p>
              </div>
            ) : (
              <>
                <MapView
                  locations={[]}
                  clustered
                  search={query}
                  onSelect={(id) => router.push(`/locations/${id}`)}
                  center={
                    userLocation
                      ? [userLocation.lng, userLocation.lat]
                      : undefined
                  }
                  zoom={userLocation ? 14 : undefined}
                  userLocation={userLocation}
                  checkinCounts={checkinCounts}
                />
                <NearbyStrip
                  locations={filtered}
                  userLocation={userLocation}
                  onSelect={(id) => router.push(`/locations/${id}`)}
                  onViewAll={() => setTab("list")}
                />
              </>
            )}
            <button
              onClick={() => router.push("/submit")}
              className={`absolute right-6 flex h-12 items-center gap-2 rounded-full bg-accent px-4 text-[12.5px] font-bold text-white shadow-lg shadow-accent/30 ${
                userLocation && filtered.length > 0 ? "bottom-[196px]" : "bottom-6"
              }`}
            >
              <Plus size={16} /> Đăng địa điểm
            </button>
          </>
        ) : (
          <div className="h-full overflow-y-auto">
            {loading && (
              <p className="mt-8 text-center text-[12px] text-ink-mute">
                Đang tải địa điểm...
              </p>
            )}
            {!loading && filtered.length === 0 && (
              <p className="mt-8 text-center text-[12px] text-ink-mute">
                {userLocation && !query
                  ? "Địa điểm gần bạn hiện chưa có dữ liệu ở khu vực này."
                  : "Không tìm thấy địa điểm phù hợp."}
              </p>
            )}
            {filtered.map((loc) => (
              <LocationCard
                key={loc.id}
                location={loc}
                distanceKm={
                  userLocation ? haversineKm(userLocation, loc) : undefined
                }
                checkinCount={checkinCounts[loc.id]}
              />
            ))}
          </div>
        )}
      </div>

      <BottomTabBar />
    </div>
  );
}
