"use client";

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import TopBar from "@/components/TopBar";
import BottomTabBar from "@/components/BottomTabBar";
import LocationCard from "@/components/LocationCard";

export default function MyLocationsPage() {
  const { locations, currentUserId } = useStore();
  const mine = useMemo(
    () => locations.filter((l) => l.submittedBy === currentUserId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [locations, currentUserId]
  );

  return (
    <div className="flex flex-1 flex-col">
      <TopBar title="Địa điểm của tôi" />
      <div className="flex-1 overflow-y-auto pt-3">
        {mine.length === 0 && (
          <p className="mt-8 text-center text-[12px] text-ink-mute">Bạn chưa đăng địa điểm nào.</p>
        )}
        {mine.map((loc) => (
          <LocationCard key={loc.id} location={loc} showStatus />
        ))}
      </div>
      <BottomTabBar />
    </div>
  );
}
