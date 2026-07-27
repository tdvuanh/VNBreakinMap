"use client";

import { useState } from "react";
import { Flame, LogOut } from "lucide-react";
import { useStore } from "@/lib/store";

// UC-07: nút "Tôi đang tập ở đây" trên trang chi tiết địa điểm.
// Quyết định đã chốt: kích hoạt thủ công, TTL cố định 3h, chỉ hiện số
// lượng ẩn danh cho người khác (badge riêng, xem CheckinCountBadge),
// 1 địa điểm/thời điểm — chuyển chỗ mới tự động check-out chỗ cũ.
export default function CheckInButton({ locationId }: { locationId: string }) {
  const { myActiveCheckIn, checkIn, checkOut, getById } = useStore();
  const [showConsent, setShowConsent] = useState(false);
  const [hasConsented, setHasConsented] = useState(false);

  const isHere = myActiveCheckIn?.locationId === locationId;
  const elsewhereName =
    myActiveCheckIn && !isHere ? getById(myActiveCheckIn.locationId)?.name : null;

  const doCheckIn = () => checkIn(locationId);

  const handleClick = () => {
    if (isHere) {
      checkOut();
      return;
    }
    if (!hasConsented) {
      setShowConsent(true);
      return;
    }
    doCheckIn();
  };

  const handleAgree = () => {
    setHasConsented(true);
    setShowConsent(false);
    doCheckIn();
  };

  const expiresLabel =
    isHere && myActiveCheckIn
      ? new Date(myActiveCheckIn.expiresAt).toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

  return (
    <div className="mb-2">
      <button
        onClick={handleClick}
        className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl2 text-[13.5px] font-bold transition ${
          isHere
            ? "border border-accent bg-accent/10 text-accent"
            : "border border-border text-ink-mute"
        }`}
      >
        {isHere ? (
          <>
            <LogOut size={16} /> Đang tập ở đây · Rời đi
          </>
        ) : (
          <>
            <Flame size={16} /> Tôi đang tập ở đây
          </>
        )}
      </button>

      {isHere && expiresLabel && (
        <p className="mt-1.5 text-center text-[10.5px] text-ink-mute">
          Còn hiệu lực đến {expiresLabel} — tự hết hạn nếu bạn không "Rời đi"
        </p>
      )}
      {elsewhereName && (
        <p className="mt-1.5 text-center text-[10.5px] text-ink-mute">
          Bạn đang check-in tại <b className="text-ink">{elsewhereName}</b> —
          bấm để chuyển sang đây
        </p>
      )}

      {showConsent && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 px-4 pb-8 sm:items-center">
          <div className="w-full max-w-xs rounded-2xl bg-white p-5 shadow-xl">
            <p className="mb-1.5 text-[14px] font-bold">Check-in tại địa điểm này?</p>
            <p className="mb-4 text-[12px] leading-relaxed text-ink-mute">
              Những người khác sẽ thấy <b className="text-ink">số lượng ẩn danh</b>{" "}
              đang tập ở đây (không hiện tên/ảnh của bạn). Check-in tự hết hiệu lực
              sau 3 giờ, hoặc bạn có thể bấm "Rời đi" bất cứ lúc nào.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowConsent(false)}
                className="h-10 flex-1 rounded-xl2 border border-border text-[12.5px] font-bold text-ink-mute"
              >
                Để sau
              </button>
              <button
                onClick={handleAgree}
                className="h-10 flex-1 rounded-xl2 bg-accent text-[12.5px] font-bold text-white"
              >
                Đồng ý
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
