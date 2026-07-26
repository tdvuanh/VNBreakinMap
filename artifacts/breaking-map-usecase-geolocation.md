# UC-06: Xem vị trí hiện tại & địa điểm gần tôi

## Thông tin chung

- **Actor:** Người dùng (không cần đăng nhập — geolocation không phụ thuộc auth)
- **Trigger:** Người dùng bấm nút "Định vị tôi" trên màn Bản đồ/Danh sách
- **Precondition:** Màn Bản đồ/Danh sách đã tải xong danh sách địa điểm đã duyệt (`status = 'approved'`) đang trong khung nhìn
- **Phạm vi đã chốt (2026-07-26):**
  - Có chấm vị trí trên bản đồ **+** tính năng "Địa điểm gần tôi" (sort danh sách theo khoảng cách)
  - Kích hoạt qua **nút riêng**, không tự động xin quyền khi vào màn
  - **Không lưu** vị trí lên Supabase — chỉ dùng tạm trong client state
  - Lọc theo bán kính (X km) để lại giai đoạn sau

## Main flow

1. Người dùng bấm nút "Định vị tôi" (icon định vị, góc bản đồ).
2. Nếu đây là lần đầu xin quyền trong phiên: hệ thống hiện modal giải thích ngắn gọn — lý do cần vị trí + cam kết không lưu trữ — với 2 lựa chọn "Đồng ý" / "Để sau".
3. Người dùng chọn "Đồng ý" → hệ thống gọi `navigator.geolocation.getCurrentPosition`.
4. Trình duyệt hiện popup xin quyền định vị (native permission prompt của OS/trình duyệt).
5. Người dùng chọn "Cho phép".
6. Hệ thống nhận toạ độ `(lat, lng)`, hiển thị chấm xanh "vị trí của bạn" trên bản đồ, tự động pan/zoom bản đồ về vị trí đó.
7. Hệ thống tính khoảng cách (công thức Haversine, xử lý thuần client-side) từ vị trí người dùng đến từng địa điểm đã duyệt đang hiển thị.
8. Danh sách địa điểm tự sắp xếp lại theo khoảng cách gần → xa, mỗi thẻ hiện thêm nhãn khoảng cách (VD: "1.2 km").
9. Use case kết thúc thành công.

## Alternate / exception flows

| Bước | Tình huống | Xử lý |
|---|---|---|
| 3a | Người dùng chọn "Để sau" ở modal giải thích | Đóng modal, không xin quyền, bản đồ/danh sách giữ nguyên trạng thái mặc định |
| 5a | Người dùng từ chối quyền ở popup trình duyệt | Toast: "Bạn đã từ chối quyền vị trí. Bạn có thể bật lại trong cài đặt trình duyệt." Giữ nguyên center/thứ tự mặc định |
| 6a | Trình duyệt trả lỗi (timeout, vị trí không xác định, thiết bị không hỗ trợ) | Toast lỗi phù hợp, fallback về center mặc định (TP.HCM) |
| 6b | Vị trí trả về nằm ngoài phạm vi có dữ liệu (VD: khác tỉnh/thành chưa có địa điểm nào) | Vẫn hiện đúng chấm vị trí thực tế, hiện gợi ý "Địa điểm gần bạn hiện chưa có dữ liệu ở khu vực này" thay vì ép sort danh sách rỗng |
| — | Người dùng bấm lại nút "Định vị tôi" sau khi đã có vị trí | Lấy lại toạ độ mới (refresh), KHÔNG hiện lại modal giải thích (đã đồng ý trong phiên hiện tại) |

## Postcondition

Vị trí hiện tại được giữ tạm trong React state/context của client. **Không** gửi lên Supabase, **không** lưu `localStorage` lâu dài — mất khi tải lại trang, đúng theo quyết định "không lưu trữ" đã chốt.

## Lưu ý kỹ thuật & pháp lý

- Dùng Geolocation Web API chuẩn (`navigator.geolocation`) — hoạt động trên PWA, cần HTTPS ở production (localhost dev vẫn work vì trình duyệt coi là secure context).
- Không cần thay đổi ERD/schema Supabase — toàn bộ xử lý ở client, không phát sinh bảng mới.
- Tính khoảng cách bằng Haversine thuần JS, không gọi API bên ngoài, không tốn chi phí.
- Modal giải thích trước khi trigger permission prompt là điểm "consent" cấp ứng dụng — phù hợp tinh thần Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (consent rõ ràng khi thu thập vị trí), dù dữ liệu không được lưu trữ nên rủi ro pháp lý ở mức thấp nhất.
