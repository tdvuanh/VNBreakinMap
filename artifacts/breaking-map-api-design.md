# VNBreakinMap — API & Kiến trúc kỹ thuật (MVP)

Backend là Supabase (Postgres + Auth + Storage) — không có server riêng.
Client (PWA) gọi thẳng:
1. **PostgREST auto-REST** (`/rest/v1/<table>`) cho các thao tác CRUD đơn giản, được bảo vệ bằng RLS.
2. **RPC** (`/rest/v1/rpc/<function>`) cho các thao tác cần logic gộp nhiều bước / atomic (duyệt bài, query theo bounds).
3. **Supabase Storage** cho ảnh địa điểm.
4. **Supabase Auth** cho xác thực SĐT (xem sequence diagram riêng).

Không cần viết Express/NestJS/... riêng cho MVP — giảm bề mặt code, toàn bộ quyền truy cập nằm ở RLS + Postgres function, đúng tinh thần "Postgres là API layer" của Supabase.

## 1. Danh sách endpoint

| # | Việc cần làm | Cơ chế | Endpoint / RPC | Ai gọi được | Ghi chú |
|---|---|---|---|---|---|
| 1 | Xem địa điểm trong khung bản đồ hiện tại | RPC | `POST /rest/v1/rpc/get_locations_in_bounds` `{min_lat,min_lng,max_lat,max_lng,search?}` | Ai cũng gọi được (kể cả chưa đăng nhập) | Chỉ trả về `status='approved'`. Dùng RPC thay vì filter thẳng trên `locations` để gộp bounding-box + search + order trong 1 round-trip. |
| 2 | Xem chi tiết 1 địa điểm | REST | `GET /rest/v1/locations?id=eq.<id>&select=*,location_photos(*)` | Ai cũng gọi được nếu approved; chủ bài/admin xem được cả pending/rejected | RLS `locations_select` tự lọc theo quyền. |
| 3 | Tìm kiếm/lọc theo tên khu vực, loại sàn | REST | `GET /rest/v1/locations?status=eq.approved&name=ilike.*<kw>*&floor_type=ilike.*<kw>*` | Ai cũng gọi được | `floor_type` là string tự do nên chỉ `ilike`, không filter chính xác theo enum. |
| 4 | Đăng địa điểm mới | REST (2 bước) | `POST /rest/v1/locations` rồi `POST /rest/v1/location_photos` | User đã đăng nhập | `submitted_by` phải = `auth.uid()` (RLS ép). `status` mặc định `pending`, không cho client set khác. |
| 5 | Upload ảnh địa điểm | Storage | `POST /storage/v1/object/location-photos/<path>` | User đã đăng nhập | Trả về URL để ghi vào `location_photos.url`. |
| 6 | Sửa địa điểm của mình | REST | `PATCH /rest/v1/locations?id=eq.<id>` | Chủ bài hoặc admin | RLS cho phép, nhưng **trigger luôn tự tính lại `status`** — chủ bài không thể tự set `approved` dù gửi gì trong payload (xem mục 3). |
| 7 | Chủ bài tự gỡ bài của mình | REST | `PATCH /rest/v1/locations?id=eq.<id>` `{status:'removed'}` | Chủ bài hoặc admin | Trigger cho phép non-admin set riêng giá trị `removed`. |
| 8 | Xem danh sách bài "của tôi" (mọi trạng thái) | REST | `GET /rest/v1/locations?submitted_by=eq.<uid>` | User đã đăng nhập (chính chủ) | |
| 9 | Admin: danh sách bài chờ duyệt | REST | `GET /rest/v1/locations?status=eq.pending&order=created_at.asc` | Chỉ admin | RLS `locations_select` cho admin thấy tất cả status. |
| 10 | Admin: duyệt bài | RPC | `POST /rest/v1/rpc/approve_location` `{p_location_id, p_note?}` | Chỉ admin | Atomic: update `locations` + insert `approval_logs`. |
| 11 | Admin: từ chối bài | RPC | `POST /rest/v1/rpc/reject_location` `{p_location_id, p_note}` | Chỉ admin | `p_note` (lý do) bắt buộc. |
| 12 | Admin: gỡ bài đã duyệt (vi phạm) | REST | `PATCH /rest/v1/locations?id=eq.<id>` `{status:'removed'}` | Admin | Admin update không qua trigger-guard (đã là admin). |
| 13 | Report 1 địa điểm | REST | `POST /rest/v1/reports` `{location_id, reason, note?}` | User đã đăng nhập | Unique `(location_id, reported_by)` ở DB → gọi lần 2 sẽ lỗi 409, không cần check ở app. |
| 14 | Admin: xem/xử lý report | REST | `GET /rest/v1/reports?status=eq.open`, `PATCH /rest/v1/reports?id=eq.<id>` `{status:'resolved'|'dismissed'}` | Chỉ admin | |
| 15 | Đăng ký / đăng nhập SĐT | Auth SDK | `supabase.auth.signInWithOtp({phone})` → `verifyOtp({phone, token})` | Public | Xem sequence diagram "Xác thực SĐT". |
| 16 | Xem/sửa hồ sơ cá nhân (display_name, SĐT) | REST | `GET/PATCH /rest/v1/profiles?id=eq.<uid>` | Chính chủ | Theo Luật 91/2025/QH15 — quyền sửa dữ liệu cá nhân. |
| 17 | Xoá tài khoản | Auth Admin API (server-side) | không expose thẳng cho client | User yêu cầu → xử lý qua Edge Function/admin thủ công | `auth.users` cascade xoá `profiles`; cần quyết định thêm cách xử lý các `locations` đã đăng khi xoá tài khoản (giữ lại ẩn danh hay xoá theo) — **chưa chốt, để bàn riêng khi làm tính năng này.** |

## 2. Row Level Security — tóm tắt theo yêu cầu

RLS đầy đủ nằm trong `breaking-map-schema.sql`. Tóm tắt map với 2 yêu cầu chính:

**"User chỉ sửa được bài của mình"**
- `locations_update_own_or_admin`: `using (submitted_by = auth.uid() or is_admin())`
- `locations_delete_own_or_admin`: tương tự cho xoá.
- `location_photos`: insert/delete chỉ khi ảnh thuộc về 1 location mà mình là chủ.

**"Chỉ admin mới approve"**
- RLS row-level policy tự nó **không đủ** — vì policy chỉ chặn theo hàng (row), không chặn theo cột. Owner vẫn nằm trong điều kiện `using (...)` của `locations_update_own_or_admin` nên vẫn PATCH được hàng của mình, kể cả cột `status`.
- Vì vậy phần chặn "chỉ admin mới approve" nằm ở **trigger `handle_location_update`** (không phải RLS): non-admin update luôn bị ép `status` quay lại `pending` (hoặc giữ nguyên nếu đang pending), bất kể client gửi gì. Đây là lớp bảo vệ ở tầng dữ liệu, đúng với chủ trương "áp bằng trigger, không xử lý ở tầng app" đã chốt trước đó.
- `approval_logs_admin_only_insert` (`with check (is_admin())`) đảm bảo chỉ admin ghi được log duyệt/từ chối — kể cả nếu ai đó cố gọi thẳng REST thay vì RPC.
- Hai RPC `approve_location` / `reject_location` thêm 1 lớp chặn nữa (`raise exception` nếu không phải admin) để trả lỗi rõ ràng cho client, thay vì im lặng không đổi gì.

> **Phát hiện khi thiết kế:** bản schema trước đó (`old.status = 'approved' and not is_admin()`) chỉ chặn được việc *sửa lại* bài đã approved — không chặn được việc 1 user tự PATCH thẳng `status: 'approved'` vào bài `pending` của chính họ. Đã sửa trigger trong `breaking-map-schema.sql` để chặn triệt để (xem diff). Đồng thời áp dụng luôn quyết định "sửa bài rejected cũng auto về pending" đã chốt ở câu hỏi trước.

## 3. Quyết định tech stack đã chốt (2026-07-26)

- **Bản đồ: Mapbox** (không dùng Google Maps). Lý do: free tier ~50.000 lượt tải/tháng (Google sau tái cấu trúc giá 2026 chỉ còn ~28.500), không bắt buộc thẻ tín dụng để bắt đầu, overage rẻ hơn ($5/1.000 so với $7/1.000 của Google) — hợp mô hình free-first, chưa có doanh thu.
- **SMS OTP: Provider nội địa VN qua Supabase Send SMS Hook** (không dùng Twilio trực tiếp). Lý do: Twilio tính ~$0,285/tin (~7.400đ) tới số VN, dễ bị nhà mạng lọc spam vì gửi từ số quốc tế. Hướng đã chọn: viết 1 Edge Function nhỏ làm webhook cho Send SMS Hook, gọi sang provider nội địa (VD SpeedSMS.vn — có sẵn brandname "Verify"/"Notify" dùng ngay, không cần đăng ký brandname riêng, giao ~10 giây). Việc này phát sinh thêm 1 Edge Function so với thiết kế ban đầu (trước đó giả định dùng thẳng provider built-in của Supabase).

## 4. Điểm cần quyết định thêm (chưa chốt)

- **Xoá tài khoản**: khi user xoá tài khoản, các `locations` họ đã đăng (đặc biệt bài `approved` đang hiển thị công khai) xử lý sao — giữ lại (ẩn danh submitted_by) hay xoá cascade theo? Ảnh hưởng UX cộng đồng (bài đang hữu ích nhưng người đăng đã rời đi). Cần bàn khi làm tính năng này.
- **Rate limit OTP**: Supabase Auth có rate limit mặc định, nhưng nên xác nhận ngưỡng cụ thể (số lần gửi/verify trong bao lâu) khi cấu hình project thật — càng quan trọng hơn vì giờ tự viết Edge Function cho SMS Hook, cần tự chặn spam thay vì hoàn toàn dựa vào provider built-in.
- **Chọn provider VN cụ thể**: mới chốt hướng "nội địa qua Send SMS Hook", chưa chốt chính thức SpeedSMS.vn hay provider khác (eSMS.vn, StringeeX, FPT SMS Brandname...) — cần so giá/độ ổn định thực tế trước khi đăng ký tài khoản.
