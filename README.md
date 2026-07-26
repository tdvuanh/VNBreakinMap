# Breaking Map VN — Demo UI/UX

Next.js app chạy thật (không phải mockup tĩnh), dùng **dữ liệu mock 10 địa điểm** thay vì Supabase thật — mục đích để test luồng UI/UX trước khi nối backend.

## Chạy thử

```bash
npm install
cp .env.local.example .env.local
```

Mở `.env.local`, dán Mapbox access token của bạn vào `NEXT_PUBLIC_MAPBOX_TOKEN` (lấy tại https://account.mapbox.com/access-tokens/). Không có token thì màn Bản đồ vẫn chạy được, chỉ hiện khung báo thiếu token thay vì bản đồ thật.

```bash
npm run dev
```

Mở http://localhost:3000.

## Mô phỏng luồng nghiệp vụ

Góc trên màn hình có nút chuyển **"Xem: User" / "Xem: Admin"** (chỉ phục vụ demo, chưa có auth thật):

1. Ở chế độ User: bấm "Đăng địa điểm" → điền form → Gửi để duyệt → tự chuyển sang tab "Của tôi", thấy trạng thái "Chờ duyệt".
2. Chuyển sang chế độ Admin → vào tab "Admin" → thấy bài vừa gửi trong danh sách chờ duyệt → bấm Duyệt hoặc Từ chối (từ chối bắt buộc nhập lý do).
3. Duyệt xong quay lại màn Bản đồ (chế độ User) → địa điểm vừa duyệt hiện lên bản đồ công khai.

Dữ liệu chỉ lưu trong bộ nhớ trình duyệt (React state) — refresh trang sẽ reset về 10 địa điểm mock ban đầu.

## Những gì CHƯA làm trong bản demo này

- Không có Supabase/backend thật, không có auth SĐT thật — role switcher chỉ để test UI.
- Nút "Báo cáo sai thông tin" chỉ đổi trạng thái nút, chưa lưu report thật.
- Chưa có upload ảnh thật (ô "Thêm ảnh" chỉ là placeholder).
- Địa chỉ khi đăng địa điểm mới chỉ lưu tọa độ (chưa reverse-geocode ra địa chỉ chữ).
- Chưa có 2 case pháp lý đã ghi trong `artifacts/breaking-map-api-design.md` (xoá tài khoản, rate-limit OTP) vì chưa có auth thật.

## Cấu trúc

```
app/                  # Next.js App Router — 5 màn hình
  page.tsx              → Bản đồ / Danh sách
  locations/[id]/        → Chi tiết địa điểm
  submit/                → Đăng địa điểm mới
  my-locations/           → Địa điểm của tôi
  admin/                  → Admin duyệt bài
components/           # UI dùng chung (MapView, TopBar, BottomTabBar, StatusBadge, LocationCard, RoleSwitcher)
lib/
  types.ts             # Khớp field với breaking-map-schema.sql
  mock-data.ts          # 10 địa điểm mock (7 approved, 2 pending, 1 rejected)
  store.tsx             # React Context mô phỏng state backend (submit/approve/reject)
artifacts/             # Tài liệu thiết kế (use-case, wireframe, ERD, schema, API design, hi-fi UI)
```

Field trong `lib/types.ts` cố tình đặt tên khớp với các cột trong `artifacts/breaking-map-schema.sql` để sau này nối Supabase thật đỡ phải đổi tên nhiều.
