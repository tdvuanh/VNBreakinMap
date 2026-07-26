"use client";

import { useState } from "react";
import { LocateFixed, Loader2 } from "lucide-react";

interface LocateMeButtonProps {
  /** Gọi khi lấy được vị trí thành công. */
  onLocate: (pos: { lat: number; lng: number }) => void;
  /** Đang có vị trí hiện tại hay chưa — dùng để đổi màu icon. */
  active: boolean;
}

// UC-06: Xem vị trí hiện tại & địa điểm gần tôi.
// Quyết định đã chốt: kích hoạt qua nút riêng (không tự xin quyền khi vào
// màn), có modal giải thích trước khi trigger permission prompt của trình
// duyệt, KHÔNG lưu vị trí lên server — chỉ truyền lên component cha qua
// onLocate để giữ tạm trong state.
export default function LocateMeButton({ onLocate, active }: LocateMeButtonProps) {
  const [showConsent, setShowConsent] = useState(false);
  const [hasConsented, setHasConsented] = useState(false);
  const [locating, setLocating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const runGeolocation = () => {
    if (!("geolocation" in navigator)) {
      showToast("Trình duyệt này không hỗ trợ định vị.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onLocate({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          showToast(
            "Bạn đã từ chối quyền vị trí. Bạn có thể bật lại trong cài đặt trình duyệt.",
          );
        } else {
          showToast("Không lấy được vị trí. Vui lòng thử lại.");
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  };

  const handleClick = () => {
    if (locating) return;
    if (!hasConsented) {
      setShowConsent(true);
      return;
    }
    runGeolocation();
  };

  const handleAgree = () => {
    setHasConsented(true);
    setShowConsent(false);
    runGeolocation();
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={locating}
        aria-label="Định vị tôi"
        className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border transition active:scale-95 disabled:opacity-60 ${
          active
            ? "border-accent bg-accent/10 text-accent"
            : "border-border bg-surface-soft text-ink-mute"
        }`}
      >
        {locating ? (
          <Loader2 size={15} className="animate-spin" />
        ) : (
          <LocateFixed size={15} />
        )}
      </button>

      {showConsent && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 px-4 pb-8 sm:items-center">
          <div className="w-full max-w-xs rounded-2xl bg-white p-5 shadow-xl">
            <p className="mb-1.5 text-[14px] font-bold">
              Cho phép truy cập vị trí?
            </p>
            <p className="mb-4 text-[12px] leading-relaxed text-ink-mute">
              Breaking Map VN dùng vị trí của bạn để hiện chấm vị trí trên bản
              đồ và sắp xếp các địa điểm gần bạn nhất. Vị trí{" "}
              <b className="text-ink">không được lưu trữ</b> trên máy chủ.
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

      {toast && (
        <div className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-xs rounded-xl2 bg-ink px-4 py-2.5 text-center text-[12px] font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </>
  );
}
