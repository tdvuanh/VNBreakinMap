# UC-07: Check-in "Tôi đang tập ở đây"

## Thông tin chung

- **Actor:** Người dùng đã đăng nhập (xác thực qua số điện thoại)
- **Trigger:** Người dùng bấm nút "Tôi đang tập ở đây" trên trang chi tiết một địa điểm đã duyệt
- **Precondition:**
  - Người dùng đã đăng nhập
  - Địa điểm đang ở trạng thái `approved`
- **Quyết định đã chốt (2026-07-26):**
  - Kích hoạt: **nút thủ công** tại trang chi tiết địa điểm (không tự động theo GPS nền)
  - Thời lượng hiệu lực: **TTL cố định 3 giờ**, không cho user tự chọn
  - Hiển thị cho người khác: **chỉ số lượng ẩn danh** (VD "3 người đang tập ở đây"), không hiện danh tính
  - Giới hạn: **chỉ 1 địa điểm tại một thời điểm** — check-in chỗ mới tự động check-out chỗ cũ

## Khác biệt quan trọng so với UC-06 (Định vị tôi)

UC-06 chỉ dùng vị trí GPS tạm thời trên client để tính khoảng cách, không lưu gì lên server. UC-07 thì **ngược lại — bắt buộc phải lưu trên Supabase**, vì mục đích của check-in là chia sẻ trạng thái "đang có người tập" cho những người dùng khác thấy. Đây là điểm cần lưu ý pháp lý riêng (xem mục cuối).

## Main flow

1. Người dùng mở trang chi tiết một địa điểm đã duyệt.
2. Nếu chưa đăng nhập, hệ thống điều hướng tới màn đăng nhập SĐT; sau khi đăng nhập thành công, quay lại trang chi tiết.
3. Nếu người dùng **chưa** có check-in nào đang hiệu lực tại địa điểm này, nút hiện "Tôi đang tập ở đây".
4. Người dùng bấm nút.
5. Hệ thống kiểm tra: người dùng có check-in nào khác đang hiệu lực (ở địa điểm khác) không?
   - Có → tự động check-out địa điểm cũ (âm thầm, không cần hỏi xác nhận lại vì đã chốt giới hạn 1 chỗ/thời điểm)
   - Không → bỏ qua bước này
6. Hệ thống tạo bản ghi check-in mới: `started_at = now()`, `expires_at = now() + 3 giờ`, `is_active = true`.
7. Nút đổi thành "Đang tập ở đây · Rời đi", kèm dòng phụ "Còn hiệu lực đến HH:mm".
8. Số lượng check-in đang hiệu lực tại địa điểm (đếm các bản ghi `is_active = true AND expires_at > now()`) hiển thị công khai — trên trang chi tiết, thẻ danh sách, và marker bản đồ — dạng "X người đang tập ở đây", không kèm danh tính.
9. Sau 3 giờ nếu không gia hạn, check-in tự động được coi là hết hiệu lực (tính bằng so sánh `expires_at` với thời điểm truy vấn — không cần cron job trong bản demo, nhưng thiết kế tương thích để sau này có thể thêm job dọn dữ liệu cũ).

## Alternate / exception flows

| Bước | Tình huống | Xử lý |
|---|---|---|
| 2a | Người dùng chưa đăng nhập | Điều hướng màn đăng nhập SĐT, quay lại trang chi tiết sau khi thành công, giữ nguyên ý định check-in |
| 3a | Người dùng mở lại trang chi tiết địa điểm mình đang check-in | Nút hiện sẵn trạng thái "Đang tập ở đây · Rời đi", không tạo bản ghi trùng |
| 5a | Người dùng đang check-in tại địa điểm A, bấm check-in tại địa điểm B | Tự động check-out A (`is_active = false`, `ended_at = now()`), tạo check-in B mới — không hỏi xác nhận |
| 7a | Người dùng bấm "Rời đi" | Check-out thủ công ngay lập tức (`is_active = false`), số đếm tại địa điểm giảm ngay, nút quay về "Tôi đang tập ở đây" |
| — | Check-in hết hạn tự nhiên (quá 3h, không thao tác gì) | Bản ghi không còn được tính vào số đếm hiển thị (do điều kiện `expires_at > now()`), nút tự quay về "Tôi đang tập ở đây" ở lần tải trang kế tiếp |

## Postcondition

Bản ghi check-in **được lưu trên Supabase** (khác UC-06). Dữ liệu lưu tối thiểu: `user_id`, `location_id`, `started_at`, `expires_at`, `is_active`. **Không lưu toạ độ GPS thô của người dùng** — chỉ liên kết tới `location_id` đã có sẵn trong hệ thống (data minimization).

## Lưu ý pháp lý & UX cần xử lý ở bước ERD/schema

- Vì đây là dữ liệu cá nhân gắn với thời gian + địa điểm cụ thể của một người dùng, cần **consent rõ ràng ở lần bấm nút đầu tiên** (tương tự UC-06): giải thích check-in sẽ hiển thị công khai dưới dạng số lượng ẩn danh, và tự hết hạn sau 3 giờ.
- Người dùng cần có khả năng **check-out (xoá hiệu lực) bất cứ lúc nào** — đáp ứng quyền xoá dữ liệu theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15.
- RLS cần đảm bảo: ai cũng đọc được **số đếm tổng hợp** theo địa điểm, nhưng **không ai đọc được danh sách `user_id` đã check-in** tại một địa điểm ngoài chính chủ bản ghi và admin (tránh lộ danh tính, đúng quyết định "chỉ hiện số lượng ẩn danh").
- Cần cơ chế đảm bảo 1 user chỉ có tối đa 1 check-in `is_active = true` tại một thời điểm — nên xử lý bằng unique partial index hoặc trigger ở tầng DB (giống tinh thần các quyết định trigger/constraint đã áp dụng cho report và auto-revert status), không dựa vào xử lý ở tầng app.
