"use client";

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import TopBar from "@/components/TopBar";
import BottomTabBar from "@/components/BottomTabBar";

export default function AdminPage() {
  const { locations, role, approveLocation, rejectLocation } = useStore();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const pending = useMemo(
    () => locations.filter((l) => l.status === "pending").sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)),
    [locations]
  );

  const canAct = role === "admin";

  return (
    <div className="flex flex-1 flex-col">
      <TopBar
        title="Chờ duyệt"
        right={
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-extrabold text-white">
            {pending.length}
          </span>
        }
      />

      {!canAct && (
        <p className="mx-4 mt-3 rounded-xl2 border border-warning-bg bg-warning-bg px-3 py-2 text-[11px] font-semibold text-warning">
          Bạn đang xem như User — bấm &quot;Xem: Admin&quot; ở góc trên để duyệt/từ chối bài (đúng quyền chỉ admin mới approve).
        </p>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {pending.length === 0 && (
          <p className="mt-8 text-center text-[12px] text-ink-mute">Không có bài nào đang chờ duyệt 🎉</p>
        )}

        {pending.map((loc) => {
          const thumb = loc.photos[0]?.url;
          const isRejecting = rejectingId === loc.id;
          return (
            <div key={loc.id} className="mb-3.5 rounded-2xl border border-border bg-surface p-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[13px] font-bold">{loc.name}</div>
                  <div className="text-[10.5px] text-ink-mute">{loc.city} · gửi {new Date(loc.createdAt).toLocaleDateString("vi-VN")}</div>
                </div>
                <span className="flex-shrink-0 rounded-full bg-warning-bg px-2.5 py-1 text-[10px] font-bold text-warning">
                  Mới
                </span>
              </div>

              <div
                className="mt-2.5 h-24 w-full rounded-xl bg-surface-soft bg-cover bg-center"
                style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
              />

              {isRejecting ? (
                <div className="mt-2.5">
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Lý do từ chối (bắt buộc)..."
                    rows={2}
                    className="w-full rounded-xl border border-border px-3 py-2 text-[12px] outline-none focus:border-accent"
                  />
                  <div className="mt-2 flex gap-2">
                    <button
                      disabled={!note.trim()}
                      onClick={() => {
                        rejectLocation(loc.id, note.trim());
                        setRejectingId(null);
                        setNote("");
                      }}
                      className="h-10 flex-1 rounded-xl2 bg-danger text-[12.5px] font-bold text-white disabled:opacity-40"
                    >
                      Xác nhận từ chối
                    </button>
                    <button
                      onClick={() => {
                        setRejectingId(null);
                        setNote("");
                      }}
                      className="h-10 flex-1 rounded-xl2 border border-border text-[12.5px] font-bold text-ink-mute"
                    >
                      Huỷ
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2.5 flex gap-2">
                  <button
                    disabled={!canAct}
                    onClick={() => approveLocation(loc.id)}
                    className="h-10 flex-1 rounded-xl2 bg-accent text-[12.5px] font-bold text-white disabled:opacity-40"
                  >
                    Duyệt
                  </button>
                  <button
                    disabled={!canAct}
                    onClick={() => setRejectingId(loc.id)}
                    className="h-10 flex-1 rounded-xl2 border border-danger-bg text-[12.5px] font-bold text-danger disabled:opacity-40"
                  >
                    Từ chối
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <BottomTabBar />
    </div>
  );
}
