export type LocationStatus = "pending" | "approved" | "rejected" | "removed";

export interface LocationPhoto {
  id: string;
  url: string;
  sortOrder: number;
}

export interface Location {
  id: string;
  name: string;
  description: string;
  lat: number;
  lng: number;
  address: string;
  city: string;
  floorType: string; // string tự do, không enum (theo quyết định đã chốt)
  hasShelter: boolean;
  activeHours: string;
  status: LocationStatus;
  submittedBy: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectNote: string | null;
  facebookGroup: string | null;
  photos: LocationPhoto[];
  createdAt: string;
}

export type NewLocationInput = Pick<
  Location,
  "name" | "description" | "lat" | "lng" | "address" | "city" | "floorType" | "hasShelter" | "activeHours" | "facebookGroup"
>;

export type Role = "user" | "admin";

// UC-07: Check-in "Tôi đang tập ở đây" — mirror của bảng check_ins trong
// breaking-map-schema.sql. TTL cố định 3h, không lưu toạ độ GPS.
export interface CheckIn {
  id: string;
  userId: string;
  locationId: string;
  startedAt: string;
  expiresAt: string;
  endedAt: string | null;
  isActive: boolean;
}
