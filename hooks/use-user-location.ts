"use client";

import { useEffect, useRef, useState } from "react";

// Lưu quyết định consent trên thiết bị này (chưa có đăng nhập SĐT thật nên
// chưa gắn được vào tài khoản/profiles — xem ghi chú migrate trong
// artifacts/breaking-map-usecase-geolocation.md). Giá trị: "granted" | "declined".
const CONSENT_KEY = "bmv_location_consent";

function readConsent(): string | null {
  try {
    return window.localStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
}

function writeConsent(value: "granted" | "declined") {
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // localStorage không khả dụng (VD chế độ ẩn danh) — bỏ qua, chấp nhận
    // hỏi lại ở lần mở tiếp theo, chỉ ảnh hưởng tới trải nghiệm, không hỏng.
  }
}

export interface UserLocation {
  lat: number;
  lng: number;
}

/**
 * UC-06 (cập nhật 2026-07-27): quyền vị trí chỉ hỏi ĐÚNG 1 LẦN trong đời,
 * và mở app lên tự động định vị ngay nếu đã từng đồng ý.
 *
 * Cập nhật tiếp theo cùng ngày: bản đồ phải khởi tạo NGAY tại vị trí người
 * dùng khi mở app/reload — không được vẽ map ở center mặc định (TP.HCM) rồi
 * mới bay tới vị trí thật sau (gây cảm giác "focus sai chỗ" 1 nhịp trước khi
 * fly-to). Vì vậy hook này expose `resolvingInitial`: true trong khoảng thời
 * gian đang cố lấy vị trí lần đầu (khi đã từng "granted") — trang gọi hook
 * nên hoãn việc mount MapView cho tới khi `resolvingInitial` về false (có
 * toạ độ thật hoặc xác định là sẽ không có), rồi mount MapView với `center`
 * đã đúng ngay từ đầu thay vì mount trước rồi flyTo sau.
 */
export function useUserLocation() {
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [resolvingInitial, setResolvingInitial] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const hasBootedRef = useRef(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  // Vị trí "nhanh": dựa Wi-Fi/IP, không ép bật GPS — trả về nhanh và đáng
  // tin cậy hơn trên desktop/laptop (không có GPS) hoặc khi thiết bị mất
  // nhiều thời gian "cold start" GPS. Đủ chính xác cho nhu cầu "địa điểm gần
  // tôi" (sai số vài trăm mét không đáng kể so với bán kính tìm địa điểm).
  const GEO_OPTS_FAST: PositionOptions = {
    enableHighAccuracy: false,
    timeout: 6000,
    maximumAge: 60000,
  };
  // Chỉ dùng làm phương án dự phòng khi vị trí nhanh thất bại — cố lấy toạ
  // độ chính xác cao hơn (có thể chậm hơn vì chờ GPS).
  const GEO_OPTS_PRECISE: PositionOptions = {
    enableHighAccuracy: true,
    timeout: 8000,
    maximumAge: 60000,
  };

  const runGeolocation = (opts?: { silent?: boolean; isInitial?: boolean }) => {
    if (!("geolocation" in navigator)) {
      if (opts?.isInitial) setResolvingInitial(false);
      if (!opts?.silent) showToast("Trình duyệt này không hỗ trợ định vị.");
      return;
    }
    setLocating(true);

    const finish = (pos: GeolocationPosition) => {
      setLocating(false);
      if (opts?.isInitial) setResolvingInitial(false);
      setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    };

    const fail = (err: GeolocationPositionError) => {
      setLocating(false);
      if (opts?.isInitial) setResolvingInitial(false);
      if (err.code === err.PERMISSION_DENIED) {
        // Trình duyệt/OS đã thu hồi quyền thật dù app từng lưu "granted" —
        // hạ trạng thái để ngừng tự thử lại im lặng ở các lần mở sau.
        writeConsent("declined");
        showToast(
          "Quyền vị trí đã bị tắt ở trình duyệt. Bấm nút định vị để cấp lại.",
        );
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        // Trình duyệt ĐÃ cấp quyền (không phải PERMISSION_DENIED) nhưng vẫn
        // không xác định được toạ độ — hầu như luôn do quyền vị trí cấp HỆ
        // ĐIỀU HÀNH đang tắt cho trình duyệt đó (System Settings > Privacy &
        // Security > Location Services trên macOS, hoặc App permissions >
        // Location trên Windows), hoặc Wi-Fi phần cứng đang tắt (macOS dùng
        // quét Wi-Fi để định vị dù không cần kết nối mạng nào). Đây không
        // phải lỗi có thể sửa bằng code trong app.
        if (!opts?.silent) {
          showToast(
            "Không xác định được vị trí. Kiểm tra Location Services (Cài đặt hệ điều hành) đã bật cho trình duyệt và Wi-Fi đang bật chưa.",
          );
        }
      } else if (!opts?.silent) {
        // TIMEOUT hoặc lỗi khác chưa phân loại.
        showToast("Định vị mất quá lâu. Vui lòng thử lại.");
      }
    };

    navigator.geolocation.getCurrentPosition(
      finish,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          fail(err);
          return;
        }
        // Lần thử "nhanh" thất bại (thường do timeout/không xác định được)
        // — thử lại đúng 1 lần với độ chính xác cao trước khi báo lỗi hẳn.
        navigator.geolocation.getCurrentPosition(finish, fail, GEO_OPTS_PRECISE);
      },
      GEO_OPTS_FAST,
    );
  };

  // Chạy đúng 1 lần khi mở app (mount) — mô phỏng "mở app lên là định vị ngay".
  useEffect(() => {
    if (hasBootedRef.current) return;
    hasBootedRef.current = true;

    const stored = readConsent();
    if (stored === "granted") {
      // Đã từng đồng ý — hoãn mount bản đồ, cố lấy vị trí thật ngay để bản
      // đồ khởi tạo đúng chỗ từ đầu (không có bước fly-to gây giật).
      setResolvingInitial(true);
      runGeolocation({ silent: true, isInitial: true });
    } else if (stored === null) {
      // Chưa từng được hỏi trong đời — hỏi đúng 1 lần ngay bây giờ. Không
      // hoãn mount bản đồ vì chưa chắc người dùng sẽ đồng ý.
      setShowConsent(true);
    }
    // stored === "declined": im lặng, chờ người dùng tự bấm nút định vị.
  }, []);

  const requestLocate = () => {
    if (locating) return;
    if (readConsent() === "granted") {
      // Đã từng đồng ý — chỉ lấy lại toạ độ mới, không hỏi lại modal.
      runGeolocation();
      return;
    }
    setShowConsent(true);
  };

  const agree = () => {
    writeConsent("granted");
    setShowConsent(false);
    runGeolocation();
  };

  const dismiss = () => {
    writeConsent("declined");
    setShowConsent(false);
  };

  return {
    userLocation,
    locating,
    resolvingInitial,
    showConsent,
    toast,
    requestLocate,
    agree,
    dismiss,
  };
}
