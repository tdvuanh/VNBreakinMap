"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { INITIAL_LOCATIONS, CURRENT_USER_ID } from "./mock-data";
import { Location, NewLocationInput, Role, CheckIn } from "./types";

interface StoreValue {
  locations: Location[];
  role: Role;
  setRole: (r: Role) => void;
  currentUserId: string;
  addLocation: (input: NewLocationInput) => Location;
  approveLocation: (id: string) => void;
  rejectLocation: (id: string, note: string) => void;
  getById: (id: string) => Location | undefined;
  // UC-07: check-in "Tôi đang tập ở đây"
  myActiveCheckIn: CheckIn | null;
  checkIn: (locationId: string) => void;
  checkOut: () => void;
  getActiveCheckinCount: (locationId: string) => number;
}

const StoreContext = createContext<StoreValue | null>(null);

let idCounter = 100;
let checkinIdCounter = 100;
const CHECKIN_TTL_MS = 3 * 60 * 60 * 1000; // 3 giờ, khớp breaking-map-schema.sql

export function LocationsProvider({ children }: { children: React.ReactNode }) {
  const [locations, setLocations] = useState<Location[]>(INITIAL_LOCATIONS);
  const [role, setRole] = useState<Role>("user");

  const addLocation = useCallback((input: NewLocationInput): Location => {
    const newLoc: Location = {
      id: `loc-${idCounter++}`,
      ...input,
      hasShelter: input.hasShelter,
      status: "pending",
      submittedBy: CURRENT_USER_ID,
      reviewedBy: null,
      reviewedAt: null,
      rejectNote: null,
      photos: [],
      createdAt: new Date().toISOString(),
    };
    setLocations((prev) => [newLoc, ...prev]);
    return newLoc;
  }, []);

  // Chỉ admin mới approve/reject được — RPC approve_location / reject_location
  // trong breaking-map-schema.sql chặn tương tự ở tầng DB thật.
  const approveLocation = useCallback((id: string) => {
    setLocations((prev) =>
      prev.map((loc) =>
        loc.id === id
          ? { ...loc, status: "approved", reviewedBy: "admin-1", reviewedAt: new Date().toISOString(), rejectNote: null }
          : loc
      )
    );
  }, []);

  const rejectLocation = useCallback((id: string, note: string) => {
    setLocations((prev) =>
      prev.map((loc) =>
        loc.id === id
          ? { ...loc, status: "rejected", reviewedBy: "admin-1", reviewedAt: new Date().toISOString(), rejectNote: note }
          : loc
      )
    );
  }, []);

  const getById = useCallback((id: string) => locations.find((l) => l.id === id), [locations]);

  // ---------- UC-07: check-in "Tôi đang tập ở đây" ----------
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  // Tick định kỳ để tự phát hiện check-in hết hạn (mô phỏng expires_at > now()
  // của Postgres) mà không cần user thao tác gì hay reload trang.
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const isLive = useCallback(
    (c: CheckIn) => c.isActive && new Date(c.expiresAt).getTime() > nowTick,
    [nowTick]
  );

  // Bấm "Tôi đang tập ở đây": tắt check-in active cũ của user (dù ở địa
  // điểm nào, kể cả đã hết hạn nhưng chưa được dọn) rồi tạo bản ghi mới —
  // mô phỏng đúng logic RPC check_in_location + unique partial index
  // idx_checkins_one_active_per_user trong breaking-map-schema.sql.
  const checkIn = useCallback((locationId: string) => {
    const startedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + CHECKIN_TTL_MS).toISOString();
    setCheckIns((prev) => [
      ...prev.map((c) =>
        c.userId === CURRENT_USER_ID && c.isActive
          ? { ...c, isActive: false, endedAt: startedAt }
          : c
      ),
      {
        id: `checkin-${checkinIdCounter++}`,
        userId: CURRENT_USER_ID,
        locationId,
        startedAt,
        expiresAt,
        endedAt: null,
        isActive: true,
      },
    ]);
  }, []);

  // Bấm "Rời đi": check-out thủ công — mô phỏng RPC check_out_location.
  const checkOut = useCallback(() => {
    const endedAt = new Date().toISOString();
    setCheckIns((prev) =>
      prev.map((c) => (c.userId === CURRENT_USER_ID && c.isActive ? { ...c, isActive: false, endedAt } : c))
    );
  }, []);

  const myActiveCheckIn = useMemo(
    () => checkIns.find((c) => c.userId === CURRENT_USER_ID && isLive(c)) ?? null,
    [checkIns, isLive]
  );

  // Mô phỏng RPC get_checkin_count / field active_checkin_count — chỉ trả
  // số lượng, không lộ user_id nào ra component gọi hàm này.
  const getActiveCheckinCount = useCallback(
    (locationId: string) => checkIns.filter((c) => c.locationId === locationId && isLive(c)).length,
    [checkIns, isLive]
  );

  const value = useMemo(
    () => ({
      locations,
      role,
      setRole,
      currentUserId: CURRENT_USER_ID,
      addLocation,
      approveLocation,
      rejectLocation,
      getById,
      myActiveCheckIn,
      checkIn,
      checkOut,
      getActiveCheckinCount,
    }),
    [locations, role, addLocation, approveLocation, rejectLocation, getById, myActiveCheckIn, checkIn, checkOut, getActiveCheckinCount]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within LocationsProvider");
  return ctx;
}
