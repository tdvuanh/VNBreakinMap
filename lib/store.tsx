"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { INITIAL_LOCATIONS, CURRENT_USER_ID } from "./mock-data";
import { Location, NewLocationInput, Role } from "./types";

interface StoreValue {
  locations: Location[];
  role: Role;
  setRole: (r: Role) => void;
  currentUserId: string;
  addLocation: (input: NewLocationInput) => Location;
  approveLocation: (id: string) => void;
  rejectLocation: (id: string, note: string) => void;
  getById: (id: string) => Location | undefined;
}

const StoreContext = createContext<StoreValue | null>(null);

let idCounter = 100;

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

  const value = useMemo(
    () => ({ locations, role, setRole, currentUserId: CURRENT_USER_ID, addLocation, approveLocation, rejectLocation, getById }),
    [locations, role, addLocation, approveLocation, rejectLocation, getById]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within LocationsProvider");
  return ctx;
}
