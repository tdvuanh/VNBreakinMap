"use client";

import { Loader2, LocateFixed } from "lucide-react";

interface LocateMeButtonProps {
  /** Đang có vị trí hiện tại hay chưa — dùng để đổi màu icon. */
  active: boolean;
  /** Đang trong quá trình gọi geolocation (từ useUserLocation). */
  locating: boolean;
  /** Bấm nút — component cha (dùng useUserLocation) quyết định hỏi lại modal hay refresh vị trí. */
  onClick: () => void;
  /** Modal xin quyền đang hiện hay không (điều khiển từ useUserLocation). */
  showConsent: boolean;
  onAgree: () => void;
  onDismiss: () => void;
  /** Toast lỗi/ghi chú, nếu có (điều khiển từ useUserLocation). */
  toast: string | null;
}

// UC-06: nút "Định vị tôi" — thuần hiển thị, không tự giữ state/localStorage
// nữa. Toàn bộ logic (hỏi quyền 1 lần, tự định vị khi mở app, lưu consent)
// đã chuyển vào hooks/use-user-location.ts để trang cha (Bản đồ) có thể
// hoãn việc mount MapView cho tới khi có vị trí ban đầu — tránh hiện tượng
// bản đồ vẽ tạm ở center mặc định rồi mới bay tới vị trí thật.
export default function LocateMeButton({
  active,
  locating,
  onClick,
  showConsent,
  onAgree,
  onDismiss,
  toast,
}: LocateMeButtonProps) {
  return (
    <>
      <button
        type="button"
        onClick={onClick}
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
              Chúng tôi chỉ hỏi quyền này một lần trên máy này — bạn có thể đổi
              ý bất cứ lúc nào bằng cách bấm lại nút định vị.
            </p>
            <div className="flex gap-2">
              <button
                onClick={onDismiss}
                className="h-10 flex-1 rounded-xl2 border border-border text-[12.5px] font-bold text-ink-mute"
              >
                Để sau
              </button>
              <button
                onClick={onAgree}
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
