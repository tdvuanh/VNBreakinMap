# UC-06: Xem vị trí hiện tại & địa điểm gần tôi

## Thông tin chung

- **Actor:** Người dùng (không cần đăng nhập — geolocation không phụ thuộc auth)
- **Trigger:** Mở app (tự động) — hoặc bấm nút "Định vị tôi" trên màn Bản đồ/Danh sách
- **Precondition:** Màn Bản đồ/Danh sách đã tải xong danh sách địa điểm đã duyệt (`status = 'approved'`) đang trong khung nhìn
- **Phạm vi đã chốt (2026-07-26):**
  - Có chấm vị trí trên bản đồ **+** tính năng "Địa điểm gần tôi" (sort danh sách theo khoảng cách)
  - Kích hoạt qua **nút riêng**, không tự động xin quyền khi vào màn
  - **Không lưu** vị trí lên Supabase — chỉ dùng tạm trong client state
  - Lọc theo bán kính (X km) để lại giai đoạn sau
- **Cập nhật 2026-07-27 — tự động định vị khi mở app + hỏi quyền đúng 1 lần:**
  - Mở app lên là tự động định vị ngay, **không cần bấm nút** — nếu người dùng đã từng đồng ý trước đó.
  - Quyền vị trí **chỉ hỏi đúng 1 lần trong đời** (không hỏi lại mỗi lần mở app), lưu quyết định bằng `localStorage` trên thiết bị (`bmv_location_consent = "granted" | "declined"`).
  - Vì app **chưa có đăng nhập SĐT thật** (write path còn mock), tạm lưu ở `localStorage` — chưa gắn được vào tài khoản/`profiles`. Khi xác thực SĐT thật được xây xong, sẽ **migrate** giá trị này sang một cột trong `profiles` để đồng bộ quyết định qua nhiều thiết bị (không đổi UX, chỉ đổi nơi lưu).
  - Nếu người dùng từng chọn "Để sau": app **không tự hỏi lại** ở các lần mở sau, nhưng bấm nút "Định vị tôi" thủ công sẽ hỏi lại đúng 1 lần cho lượt bấm đó — vẫn có đường quay lại đổi ý.
  - Nếu trình duyệt/OS thu hồi quyền thật (dù app từng lưu "granted"): hạ trạng thái về "declined" để ngừng tự thử lại im lặng, báo toast hướng dẫn bật lại trong cài đặt trình duyệt.
- **Cập nhật tiếp theo cùng ngày (2026-07-27) — bản đồ phải khởi tạo đúng vị trí ngay từ đầu:** khi mở app/reload và đã từng "granted", việc mount bản đồ được **hoãn lại** (hiện overlay "Đang định vị...") cho tới khi có toạ độ thật (hoặc xác định lỗi/timeout), rồi mới tạo bản đồ với `center`/`zoom` đã đúng ngay từ đầu — thay vì tạo bản đồ ở center mặc định (TP.HCM) rồi mới `flyTo` sau (gây cảm giác "focus sai chỗ" trong chốc lát). Chỉ áp dụng cho trường hợp đã từng đồng ý; lần đầu tiên chưa quyết định hoặc đã từng "Để sau" thì bản đồ vẫn mount ngay ở center mặc định như cũ (không hoãn, vì chưa chắc sẽ có vị trí).
- **Cập nhật tiếp theo cùng ngày (2026-07-27) — "Dải gần bạn" (`NearbyStrip`), giải quyết vấn đề bản đồ trống xung quanh:** Giữ nguyên mức zoom mặc định của Mapbox khi focus vào vị trí người dùng (không tự động zoom ra để "ép" thấy marker — quyết định đã chốt). Thay vào đó, thêm một dải **cố định** (không phải bottom sheet kéo được — 2 phương án UI đã so sánh, chốt phương án đơn giản hơn) neo ở đáy màn Bản đồ, chỉ hiện khi đã có `userLocation`:
  - Luôn hiện "Gần nhất: X km" + dải thẻ cuộn ngang (tối đa 5 địa điểm) tính khoảng cách trên **toàn bộ dữ liệu đã duyệt** (không giới hạn theo khung nhìn/viewport hiện tại của bản đồ) — nên kể cả khi khung nhìn không có marker nào, người dùng vẫn biết được điểm gần nhất cách bao xa.
  - Bấm 1 thẻ → điều hướng thẳng tới `/locations/[id]`. Bấm "Xem tất cả" → chuyển sang tab Danh sách đầy đủ (tái dùng UI đang có, không xây thêm màn mới).
  - Không giới hạn hiện dải này theo việc viewport đang trống hay không (bỏ qua việc phải đồng bộ dữ liệu điểm đang vẽ trên bản đồ với Home) — đơn giản hoá: hiện luôn mỗi khi có vị trí, kể cả khi khung nhìn đang có sẵn marker. Có thể tinh chỉnh lại nếu sau này thấy dư thừa.
  - Nút zoom Mapbox (`NavigationControl`) chuyển từ góc dưới-phải sang **trên-phải** để không bị dải này và nút "Đăng địa điểm" che mất.

## Main flow (đã cập nhật 2026-07-27)

1. Người dùng mở app (vào màn Bản đồ/Danh sách).
2. Hệ thống đọc `localStorage` để biết quyết định trước đó:
   - Nếu **chưa từng được hỏi** (lần đầu tiên): tự động hiện modal giải thích ngắn gọn — lý do cần vị trí + cam kết không lưu trữ + "chỉ hỏi 1 lần" — với 2 lựa chọn "Đồng ý" / "Để sau". **Không cần người dùng bấm nút định vị trước.**
   - Nếu đã từng **"Đồng ý"**: bỏ qua modal, tự động gọi `navigator.geolocation.getCurrentPosition` ngay (chạy im lặng, không hiện toast nếu thành công).
   - Nếu đã từng **"Để sau"**: không làm gì tự động; người dùng có thể tự bấm nút "Định vị tôi" bất cứ lúc nào để được hỏi lại.
3. Người dùng chọn "Đồng ý" (ở modal, dù tự động hiện hay do bấm nút thủ công) → lưu `granted` vào `localStorage` → gọi `getCurrentPosition`.
4. Trình duyệt hiện popup xin quyền định vị (native permission prompt của OS/trình duyệt) — chỉ xảy ra thật sự lần đầu do trình duyệt tự quản lý, các lần sau trình duyệt tự nhớ không hỏi lại.
5. Người dùng chọn "Cho phép".
6. Hệ thống nhận toạ độ `(lat, lng)`, hiển thị chấm xanh "vị trí của bạn" trên bản đồ, tự động pan/zoom bản đồ về vị trí đó.
7. Hệ thống tính khoảng cách (công thức Haversine, xử lý thuần client-side) từ vị trí người dùng đến từng địa điểm đã duyệt đang hiển thị.
8. Danh sách địa điểm tự sắp xếp lại theo khoảng cách gần → xa, mỗi thẻ hiện thêm nhãn khoảng cách (VD: "1.2 km").
9. Use case kết thúc thành công.

## Alternate / exception flows

| Bước | Tình huống | Xử lý |
|---|---|---|
| 2a | Người dùng chọn "Để sau" ở modal giải thích (dù hiện tự động hay do bấm nút) | Lưu `declined` vào `localStorage`, đóng modal, không xin quyền, bản đồ/danh sách giữ nguyên trạng thái mặc định. Không tự hiện lại modal ở lần mở app kế tiếp. |
| 5a | Người dùng từ chối quyền ở popup trình duyệt | Lưu `declined`, toast: "Bạn đã từ chối quyền vị trí. Bạn có thể bật lại trong cài đặt trình duyệt." Giữ nguyên center/thứ tự mặc định |
| 6a | Trình duyệt trả lỗi (timeout, vị trí không xác định, thiết bị không hỗ trợ) khi đang tự động chạy im lặng (đã từng "granted") | Không hiện toast (tránh làm phiền lúc mở app), fallback về center mặc định (TP.HCM) |
| 6a' | Cùng lỗi trên nhưng xảy ra do người dùng chủ động bấm nút | Hiện toast lỗi phù hợp |
| 6b | Vị trí trả về nằm ngoài phạm vi có dữ liệu (VD: khác tỉnh/thành chưa có địa điểm nào) | Vẫn hiện đúng chấm vị trí thực tế, hiện gợi ý "Địa điểm gần bạn hiện chưa có dữ liệu ở khu vực này" thay vì ép sort danh sách rỗng |
| 6c | Trình duyệt/OS đã thu hồi quyền thật (permission denied) dù `localStorage` đang lưu "granted" | Hạ trạng thái về `declined`, toast: "Quyền vị trí đã bị tắt ở trình duyệt. Bấm nút định vị để cấp lại." |
| — | Người dùng bấm lại nút "Định vị tôi" khi đã có `granted` sẵn | Lấy lại toạ độ mới (refresh), KHÔNG hiện lại modal giải thích |
| — | Người dùng bấm nút "Định vị tôi" sau khi đã từng "Để sau" | Hiện lại modal giải thích đúng 1 lần cho lượt bấm này |

## Postcondition

Vị trí hiện tại (toạ độ lat/lng) được giữ tạm trong React state/context của client — **không** gửi lên Supabase, mất khi tải lại trang. Riêng **quyết định consent** (đồng ý hay từ chối, không phải toạ độ) được lưu bền trong `localStorage` trên thiết bị để tránh hỏi lại — đây là điểm khác biệt so với thiết kế gốc (vốn không lưu gì cả).

## Lưu ý kỹ thuật & pháp lý

- Dùng Geolocation Web API chuẩn (`navigator.geolocation`) — hoạt động trên PWA, cần HTTPS ở production (localhost dev vẫn work vì trình duyệt coi là secure context).
- Không cần thay đổi ERD/schema Supabase cho toạ độ — toàn bộ xử lý ở client. Quyết định consent hiện lưu `localStorage`; khi có xác thực SĐT thật sẽ cân nhắc thêm cột `location_consent_status`/`location_consent_at` vào `profiles` để đồng bộ đa thiết bị (chưa làm ở giai đoạn này).
- Tính khoảng cách bằng Haversine thuần JS, không gọi API bên ngoài, không tốn chi phí.
- Modal giải thích trước khi trigger permission prompt là điểm "consent" cấp ứng dụng — phù hợp tinh thần Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (consent rõ ràng khi thu thập vị trí, đảm bảo quyền được biết mục đích thu thập), dù dữ liệu không được lưu trữ nên rủi ro pháp lý ở mức thấp nhất. Việc chỉ hỏi 1 lần vẫn tôn trọng quyền đổi ý: người dùng luôn có thể bấm lại nút định vị để được hỏi lại nếu đã từng từ chối.
