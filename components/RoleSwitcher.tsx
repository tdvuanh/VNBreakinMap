"use client";

import { useStore } from "@/lib/store";

// Chỉ phục vụ demo (chưa có auth thật) — để bấm thử cả góc nhìn user thường và admin.
export default function RoleSwitcher() {
  const { role, setRole } = useStore();
  return (
    <div className="fixed left-1/2 top-2 z-50 -translate-x-1/2 rounded-full border border-border bg-surface/95 px-1 py-1 text-[11px] font-bold shadow-lg backdrop-blur">
      <button
        onClick={() => setRole("user")}
        className={`rounded-full px-3 py-1 ${role === "user" ? "bg-accent text-white" : "text-ink-mute"}`}
      >
        Xem: User
      </button>
      <button
        onClick={() => setRole("admin")}
        className={`rounded-full px-3 py-1 ${role === "admin" ? "bg-accent text-white" : "text-ink-mute"}`}
      >
        Xem: Admin
      </button>
    </div>
  );
}
