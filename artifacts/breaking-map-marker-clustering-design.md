# Thiết kế: Clustering marker theo zoom (tối ưu query size)

## 1. Vấn đề (yêu cầu phi chức năng)

Hiện tại `get_locations_in_bounds` trả về **toàn bộ** địa điểm `approved` nằm trong bounding box của viewport, bất kể đang zoom mức nào. Ở MVP với ~100 địa điểm việc này chưa gây hại, nhưng có 2 vấn đề sẽ lộ ra khi dữ liệu tăng lên hàng nghìn/chục nghìn:

- **Query size**: zoom ra toàn bản đồ Việt Nam vẫn kéo về hàng nghìn dòng dữ liệu đầy đủ (tên, mô tả, ảnh...) trong khi màn hình chỉ đủ chỗ hiện được vài chục pin không chồng lấn.
- **UX**: hàng trăm/nghìn pin chồng lên nhau ở mức zoom thấp không đọc được, không có giá trị hiển thị.

Mục tiêu: khi zoom thấp (nhìn cả nước) → gộp thành vài marker đại diện theo từng cụm khu vực; khi zoom cao (nhìn 1 khu phố) → hiện đúng từng địa điểm thật như hiện tại.

## 2. Thuật toán: Adaptive Grid Clustering

Không dùng PostGIS (project chưa bật extension này, giữ đúng tinh thần MVP tối giản) — dùng lưới (grid) tính thẳng bằng số học trên `lat/lng`, không cần thêm dependency.

**Công thức kích thước ô lưới theo zoom**, neo theo pixel màn hình thay vì chọn cảm tính — dùng đúng quy ước slippy-map chuẩn: ở zoom z, 1 tile 256px phủ `360/2^z` độ kinh độ, nên 1 pixel ≈ `(360/2^z)/256` độ. Chọn bán kính gộp mục tiêu ~50px (gần đường kính bong bóng cụm 40-46px, chừa lề tránh 2 cụm khác nhau đè lên nhau):

```
cellSizeDegrees(zoom) = TARGET_PIXELS * 360 / (256 * 2^zoom)
                       = 70.3125 / 2^zoom        (với TARGET_PIXELS = 50)
```

> Bản đầu tiên dùng hằng số `6.0` chọn cảm tính (không neo theo pixel) — hậu quả: ô lưới quá nhỏ ở zoom vừa (6-8), khiến khu vực thưa (Vũng Tàu, Phan Thiết...) tách thành điểm lẻ ngay cả khi zoom rất thấp, đứng lẫn với bong bóng cụm của TP.HCM/Hà Nội, có lúc chồng lên nhau. Đã sửa bằng công thức pixel ở trên (xem mục 8).

| zoom | cellSize (độ) | ~khoảng cách | Ý nghĩa |
|---|---|---|---|
| 5 (cả nước) | 2.19° | ~244 km | Gộp cả vùng thành 1 cụm lớn |
| 6 | 1.10° | ~122 km | Tách theo cụm tỉnh/thành lớn |
| 8 (vùng/tỉnh) | 0.27° | ~30 km | Tách theo quận/khu vực trong 1 thành phố |
| 12 (thành phố) | 0.017° | ~1.9 km | Phần lớn đã tách thành từng điểm lẻ |
| ≥15 | — | — | Luôn trả điểm lẻ, bỏ qua clustering (xem mục ngưỡng) |

**Quy tắc hiển thị phía client** (mục 4 cập nhật): dưới `CLUSTER_BREAK_ZOOM`, LUÔN vẽ dạng bong bóng số — kể cả cụm chỉ có 1 điểm (hiện số "1") — chỉ chuyển sang pill ảnh+tên khi zoom ≥ `CLUSTER_BREAK_ZOOM`. Tránh việc pill to và bong bóng số đứng cạnh nhau ở cùng 1 mức zoom (đây là nguồn gây rối mắt chính, không chỉ do kích thước ô lưới).

**Gán ô lưới cho mỗi điểm:**
```sql
grid_x = floor(lng / cellSize)
grid_y = floor(lat / cellSize)
```
Nhóm (`group by`) theo `(grid_x, grid_y)`. Mỗi nhóm trả về: toạ độ trung tâm (`avg(lat)`, `avg(lng)`), số lượng điểm (`count(*)`), và 1 điểm đại diện (VD điểm mới nhất) để lấy ảnh/tên khi cụm chỉ có đúng 1 điểm.

**Ngưỡng dừng clustering:** `CLUSTER_BREAK_ZOOM = 15`. Từ zoom 15 trở lên, bỏ qua toàn bộ logic lưới, trả thẳng từng địa điểm như `get_locations_in_bounds` hiện tại — vừa để đơn giản hoá, vừa đảm bảo ở zoom cao luôn thấy đúng pin thật kể cả 2 điểm rất gần nhau.

## 3. RPC mới: `get_locations_clustered`

Thay vì sửa `get_locations_in_bounds` (sẽ phải đổi return type ở nơi khác đang dùng), thêm RPC riêng, cùng tồn tại song song:

```sql
create or replace function public.get_locations_clustered(
  min_lat double precision,
  min_lng double precision,
  max_lat double precision,
  max_lng double precision,
  zoom integer,
  search text default null
)
returns table (
  cluster_id text,              -- "grid_x_grid_y" nếu là cụm, id thật nếu điểm lẻ
  is_cluster boolean,
  location_count integer,
  lat double precision,          -- trung tâm cụm hoặc toạ độ thật nếu điểm lẻ
  lng double precision,
  name text,                     -- null nếu is_cluster = true
  floor_type text,
  photo_url text,
  active_checkin_count integer,  -- tổng active_checkin_count trong cụm
  representative_id uuid         -- id 1 địa điểm đại diện (điều hướng khi bấm)
)
language sql stable security definer
as $$
  with base as (
    select l.*, coalesce(c.active_count, 0) as checkin_count
    from public.locations l
    left join (
      select location_id, count(*) as active_count
      from public.check_ins
      where is_active = true and expires_at > now()
      group by location_id
    ) c on c.location_id = l.id
    where l.status = 'approved'
      and l.lat between min_lat and max_lat
      and l.lng between min_lng and max_lng
      and (search is null or l.name ilike '%' || search || '%')
  ),
  cell as (
    select
      *,
      case when zoom >= 15 then null
           else floor(lng / (6.0 / power(2, zoom)))::text || '_' ||
                floor(lat / (6.0 / power(2, zoom)))::text
      end as grid_key
    from base
  )
  select
    coalesce(grid_key, id::text) as cluster_id,
    grid_key is not null and count(*) over (partition by grid_key) > 1 as is_cluster,
    count(*) over (partition by coalesce(grid_key, id::text))::int as location_count,
    avg(lat) over (partition by coalesce(grid_key, id::text)) as lat,
    avg(lng) over (partition by coalesce(grid_key, id::text)) as lng,
    case when count(*) over (partition by coalesce(grid_key, id::text)) = 1
         then min(name) over (partition by coalesce(grid_key, id::text))
         else null end as name,
    case when count(*) over (partition by coalesce(grid_key, id::text)) = 1
         then min(floor_type) over (partition by coalesce(grid_key, id::text))
         else null end as floor_type,
    -- ảnh đại diện lấy ở bước sau (client tự query location_photos theo representative_id)
    null::text as photo_url,
    sum(checkin_count) over (partition by coalesce(grid_key, id::text))::int as active_checkin_count,
    (array_agg(id) over (partition by coalesce(grid_key, id::text) order by created_at desc))[1] as representative_id
  from cell;
$$;

grant execute on function public.get_locations_clustered
  (double precision, double precision, double precision, double precision, integer, text)
  to anon, authenticated;
```

Ghi chú kỹ thuật: dùng window function (`over (partition by ...)`) thay vì `group by` thuần để vẫn giữ được cột `representative_id`/`name` mà không cần join lại — đơn giản hơn viết 2 CTE riêng cho "cụm" và "điểm lẻ" rồi UNION. Có thể tối ưu thêm bằng `distinct on (cluster_id)` để giảm số dòng thật sự trả về (hiện window function trả về N dòng trùng lặp theo cụm, cần thêm `select distinct` bên ngoài — sẽ hoàn thiện ở bước code thật, đây là bản thiết kế thuật toán).

## 4. Hành vi phía client (MapView)

- **Fetch theo viewport + zoom, không fetch 1 lần cho cả nước như hiện tại**: lắng nghe sự kiện `moveend` của Mapbox (bắn sau khi pan/zoom xong), debounce ~300ms, gọi lại `get_locations_clustered` với bounds hiện tại + `Math.round(map.getZoom())`.
- **Render 2 loại marker khác nhau** dựa vào `is_cluster`:
  - `is_cluster = true`: bong bóng tròn lớn hơn, nền accent, số đếm to ở giữa (VD "23"), không có ảnh/tên.
  - `is_cluster = false`: giữ nguyên marker ảnh + tên + badge check-in đang có.
- **Bấm vào cụm**: `map.flyTo({ center: [lng, lat], zoom: currentZoom + 4 })` (giới hạn không vượt `CLUSTER_BREAK_ZOOM + 1`) — phóng to đủ để cụm "vỡ" ra thành các cụm nhỏ hơn hoặc điểm lẻ, giống hành vi cluster chuẩn của Google Maps/Mapbox.
- **Bấm vào điểm lẻ**: giữ nguyên hành vi hiện tại (điều hướng `/locations/[id]`).

## 5. Vì sao không dùng cluster phía client (Mapbox GL / supercluster)

Mapbox GL hỗ trợ `cluster: true` ngay trên GeoJSON source, xử lý hoàn toàn phía client bằng thư viện `supercluster` — cách này đơn giản hơn nhiều (không cần sửa RPC), nhưng **không tối ưu được query size**: vẫn phải tải về toàn bộ điểm khớp bounds trước rồi mới cluster trên trình duyệt, nên không giải quyết đúng yêu cầu gốc (giảm dữ liệu tải về khi có hàng chục nghìn địa điểm). Vì đề bài nêu rõ mục tiêu là "tối ưu query size", thiết kế này chọn clustering ở tầng SQL — client chỉ nhận đúng số dòng cần vẽ trên màn hình.

## 6. Giới hạn hiện tại & hướng nâng cấp khi scale lớn

- Ở mức zoom thấp, `where lat/lng between ...` vẫn phải quét toàn bộ điểm approved trong bounds trước khi group — chưa tối ưu **chi phí quét DB**, chỉ tối ưu **dữ liệu trả về client**. Với vài nghìn dòng, Postgres xử lý việc này rất nhanh (không cần lo ở quy mô MVP).
- Khi lượng địa điểm lên tới hàng trăm nghìn, nên cân nhắc bật PostGIS (`geometry(Point,4326)` + GiST index) và dùng `ST_ClusterDBSCAN`/`ST_SnapToGrid` để tối ưu cả chi phí quét — đây là nâng cấp hạ tầng, không đổi hợp đồng API phía client (vẫn trả về cùng shape `cluster_id/is_cluster/location_count/lat/lng`).

## 7. Cần chốt trước khi code

- `GRID_BASE_DEGREES = 6.0` và `CLUSTER_BREAK_ZOOM = 15` là giá trị đề xuất ban đầu — cần tinh chỉnh bằng mắt sau khi chạy thật trên bản đồ (ví dụ thử ở TP.HCM lúc 35 điểm rải trong bán kính ~10km, xem zoom nào bắt đầu tách cụm hợp lý).
- Debounce 300ms cho `moveend` — có thể cần tăng nếu thấy gọi RPC quá dày khi kéo bản đồ liên tục.
