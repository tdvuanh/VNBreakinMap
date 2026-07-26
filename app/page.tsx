"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Plus, List, Map as MapIcon } from "lucide-react";
import { useStore } from "@/lib/store";
import { haversineKm } from "@/lib/geo";
import MapView from "@/components/MapView";
import LocationCard from "@/components/LocationCard";
import BottomTabBar from "@/components/BottomTabBar";
import LocateMeButton from "@/components/LocateMeButton";

export default function HomePage() {
  const { locations } = useStore();
  const router = useRouter();
  const [tab, setTab] = useState<"map" | "list">("map");
  const [query, setQuery] = useState("");
  // UC-06: vị trí hiện tại — chỉ giữ tạm trong state client, không lưu Supabase.
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);

  const approved = useMemo(
    () => locations.filter((l) => l.status === "approved"),
    [locations],
  );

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
          <LocateMeButton onLocate={setUserLocation} active={!!userLocation} />
        </div>
      </div>

      <div className="relative min-h-0 flex-1 px-4 py-3">
        {tab === "map" ? (
          <>
            <MapView
              locations={filtered}
              onSelect={(id) => router.push(`/locations/${id}`)}
              userLocation={userLocation}
            />
            <button
              onClick={() => router.push("/submit")}
              className="absolute bottom-6 right-6 flex h-12 items-center gap-2 rounded-full bg-accent px-4 text-[12.5px] font-bold text-white shadow-lg shadow-accent/30"
            >
              <Plus size={16} /> Đăng địa điểm
            </button>
          </>
        ) : (
          <div className="h-full overflow-y-auto">
            {filtered.length === 0 && (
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
                distanceKm={userLocation ? haversineKm(userLocation, loc) : undefined}
              />
            ))}
          </div>
        )}
      </div>

      <BottomTabBar />
    </div>
  );
}
