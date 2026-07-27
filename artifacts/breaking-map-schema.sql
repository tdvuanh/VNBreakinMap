-- =========================================================
-- BREAKING/HIPHOP MAP — SUPABASE SCHEMA
-- =========================================================
-- Lưu ý: tạo trên 1 project Supabase RIÊNG, không chung với
-- project "suc-song-moi-ddsnutrition-crm" đang dùng cho CRM 12WY.

-- ---------------------------------------------------------
-- EXTENSIONS
-- ---------------------------------------------------------
create extension if not exists "pgcrypto"; -- cho gen_random_uuid()

-- ---------------------------------------------------------
-- TABLE: profiles
-- 1 dòng / user, gắn với auth.users của Supabase Auth (xác thực SĐT)
-- ---------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone_number text unique,
  display_name text,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now()
);

-- Tự tạo profile khi có user mới đăng ký qua Supabase Auth
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, phone_number, display_name)
  values (new.id, new.phone, new.raw_user_meta_data->>'display_name');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------
-- TABLE: locations
-- floor_type: string tự do (gợi ý sẵn ở UI, không ràng buộc DB)
-- ---------------------------------------------------------
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  lat double precision not null,
  lng double precision not null,
  address text,
  city text,
  floor_type text,                 -- string tự do, VD: "gạch", "xi măng"
  has_shelter boolean default false,
  active_hours text,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','removed')),
  submitted_by uuid not null references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_locations_status on public.locations(status);
create index idx_locations_city on public.locations(city);

-- Khi user (không phải admin) SỬA 1 địa điểm đã approved -> quay lại pending
create or replace function public.is_admin()
returns boolean as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$ language sql stable security definer;

create or replace function public.handle_location_update()
returns trigger as $$
begin
  new.updated_at = now();

  -- Chặn non-admin tự set status (kể cả gọi PATCH thẳng REST API, không qua RPC):
  -- - Cho phép chủ bài tự chuyển sang 'removed' (tự gỡ bài của mình)
  -- - Sửa nội dung bài đang approved/rejected -> luôn bị ép quay lại 'pending'
  --   (áp dụng từ 2026-07-26 cho cả case rejected, không chỉ approved)
  -- - Nếu đang pending, không cho tự nhảy sang approved/... bằng mọi giá
  if not public.is_admin() then
    if new.status = 'removed' then
      new.reviewed_by = old.reviewed_by;
      new.reviewed_at = old.reviewed_at;
    elsif old.status in ('approved', 'rejected') then
      new.status = 'pending';
      new.reviewed_by = null;
      new.reviewed_at = null;
    else
      new.status = old.status;
      new.reviewed_by = old.reviewed_by;
      new.reviewed_at = old.reviewed_at;
    end if;
  end if;

  return new;
end;
$$ language plpgsql security definer;

create trigger before_location_update
  before update on public.locations
  for each row execute function public.handle_location_update();

-- ---------------------------------------------------------
-- TABLE: location_photos
-- ---------------------------------------------------------
create table public.location_photos (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  url text not null,
  sort_order int default 0,
  uploaded_at timestamptz not null default now()
);

create index idx_photos_location on public.location_photos(location_id);

-- ---------------------------------------------------------
-- TABLE: reports
-- Ràng buộc: 1 user chỉ report 1 địa điểm được 1 lần
-- ---------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  reported_by uuid not null references public.profiles(id),
  reason text not null,             -- 'sai_thong_tin' | 'da_dong_cua' | 'khac'
  note text,
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now(),
  unique (location_id, reported_by)  -- <-- giới hạn 1 user / 1 địa điểm / 1 report
);

-- ---------------------------------------------------------
-- TABLE: approval_logs (audit trail cho admin)
-- ---------------------------------------------------------
create table public.approval_logs (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  admin_id uuid not null references public.profiles(id),
  action text not null check (action in ('approve','reject')),
  note text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------
-- TABLE: check_ins (UC-07 — "Tôi đang tập ở đây")
-- Quyết định đã chốt (2026-07-26):
--   - Kích hoạt thủ công (nút bấm), không tự động theo GPS nền
--   - TTL cố định 3 giờ, không cho user tự chọn thời lượng
--   - Chỉ hiển thị SỐ LƯỢNG ẩn danh cho người khác, không lộ user_id
--   - 1 user chỉ có tối đa 1 check-in active tại 1 thời điểm
-- Không lưu toạ độ GPS thô của người dùng — chỉ liên kết location_id.
-- ---------------------------------------------------------
create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '3 hours'),
  ended_at timestamptz,             -- set khi check-out thủ công hoặc bị thay thế bởi check-in mới
  is_active boolean not null default true
);

-- Chỉ được check-in vào địa điểm đã duyệt — chặn ở tầng trigger, không
-- dựa vào RPC/app (đúng tinh thần "áp bằng trigger" đã chốt cho locations).
create or replace function public.enforce_checkin_location_approved()
returns trigger as $$
begin
  if not exists (
    select 1 from public.locations
    where id = new.location_id and status = 'approved'
  ) then
    raise exception 'can only check in to an approved location';
  end if;
  return new;
end;
$$ language plpgsql security definer;

create trigger before_checkin_insert
  before insert on public.check_ins
  for each row execute function public.enforce_checkin_location_approved();

-- Ràng buộc cứng "1 user chỉ 1 check-in active tại 1 thời điểm" ở tầng DB
-- (partial unique index) — giống tinh thần unique constraint của reports,
-- không xử lý bằng check-rồi-insert ở tầng app (tránh race condition).
create unique index idx_checkins_one_active_per_user
  on public.check_ins(user_id)
  where (is_active = true);

-- Đếm nhanh số check-in active theo địa điểm (dùng cho RPC đếm ẩn danh).
create index idx_checkins_location_active
  on public.check_ins(location_id)
  where (is_active = true);

-- =========================================================
-- ROW LEVEL SECURITY
-- =========================================================
alter table public.profiles enable row level security;
alter table public.locations enable row level security;
alter table public.location_photos enable row level security;
alter table public.reports enable row level security;
alter table public.approval_logs enable row level security;
alter table public.check_ins enable row level security;

-- ---------- profiles ----------
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = 'user'); -- user không tự phong admin

-- ---------- locations ----------
-- Public (kể cả chưa đăng nhập) chỉ thấy địa điểm đã duyệt.
-- Chủ bài đăng thấy được bài của mình dù ở trạng thái nào.
-- Admin thấy tất cả.
create policy "locations_select"
  on public.locations for select
  using (
    status = 'approved'
    or submitted_by = auth.uid()
    or public.is_admin()
  );

create policy "locations_insert_own"
  on public.locations for insert
  with check (submitted_by = auth.uid());

-- Chủ bài đăng sửa được bài của mình; admin sửa được tất cả (để approve/reject)
create policy "locations_update_own_or_admin"
  on public.locations for update
  using (submitted_by = auth.uid() or public.is_admin());

create policy "locations_delete_own_or_admin"
  on public.locations for delete
  using (submitted_by = auth.uid() or public.is_admin());

-- ---------- location_photos ----------
create policy "photos_select_if_location_visible"
  on public.location_photos for select
  using (
    exists (
      select 1 from public.locations l
      where l.id = location_id
        and (l.status = 'approved' or l.submitted_by = auth.uid() or public.is_admin())
    )
  );

create policy "photos_insert_own_location"
  on public.location_photos for insert
  with check (
    exists (
      select 1 from public.locations l
      where l.id = location_id and l.submitted_by = auth.uid()
    )
  );

create policy "photos_delete_own_location_or_admin"
  on public.location_photos for delete
  using (
    exists (
      select 1 from public.locations l
      where l.id = location_id
        and (l.submitted_by = auth.uid() or public.is_admin())
    )
  );

-- ---------- reports ----------
create policy "reports_insert_own"
  on public.reports for insert
  with check (reported_by = auth.uid());

create policy "reports_select_own_or_admin"
  on public.reports for select
  using (reported_by = auth.uid() or public.is_admin());

create policy "reports_update_admin_only"
  on public.reports for update
  using (public.is_admin());

-- ---------- approval_logs ----------
create policy "approval_logs_admin_only_select"
  on public.approval_logs for select
  using (public.is_admin());

create policy "approval_logs_admin_only_insert"
  on public.approval_logs for insert
  with check (public.is_admin());

-- ---------- check_ins ----------
-- Cố tình CHẶT: user chỉ đọc được check-in CỦA CHÍNH MÌNH (+ admin đọc
-- tất cả để hỗ trợ/khiếu nại). Số lượng công khai ẩn danh không đi qua
-- policy này — nó đi qua RPC security definer (get_checkin_count /
-- get_locations_in_bounds) để tránh lộ user_id cho người lạ.
create policy "checkins_select_own_or_admin"
  on public.check_ins for select
  using (user_id = auth.uid() or public.is_admin());

create policy "checkins_insert_own"
  on public.check_ins for insert
  with check (user_id = auth.uid());

create policy "checkins_update_own_or_admin"
  on public.check_ins for update
  using (user_id = auth.uid() or public.is_admin());

-- =========================================================
-- RPC FUNCTIONS (gọi qua POST /rest/v1/rpc/<tên hàm>)
-- =========================================================

-- ---------- get_locations_in_bounds ----------
-- Query địa điểm theo bounding box của bản đồ (viewport hiện tại).
-- CẬP NHẬT 2026-07-26 (UC-07): trả kèm active_checkin_count để hiện badge
-- "X người đang tập ở đây" trên marker/danh sách mà không cần round-trip
-- riêng cho từng địa điểm. Đổi return type từ `setof locations` sang
-- `table(...)` nên PHẢI drop function cũ trước khi tạo lại (Postgres
-- không cho CREATE OR REPLACE khi đổi kiểu trả về).
-- Chuyển sang SECURITY DEFINER vì cần đọc số lượng check_ins vượt qua
-- RLS "chỉ xem check-in của chính mình" — nhưng CHỈ trả về con số đã
-- group by, không có user_id nào lọt ra ngoài (không lộ danh tính).
drop function if exists public.get_locations_in_bounds
  (double precision, double precision, double precision, double precision, text);

create or replace function public.get_locations_in_bounds(
  min_lat double precision,
  min_lng double precision,
  max_lat double precision,
  max_lng double precision,
  search text default null
)
returns table (
  id uuid,
  name text,
  description text,
  lat double precision,
  lng double precision,
  address text,
  city text,
  floor_type text,
  has_shelter boolean,
  active_hours text,
  status text,
  submitted_by uuid,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  active_checkin_count integer
)
language sql
stable
security definer
as $$
  select
    l.id, l.name, l.description, l.lat, l.lng, l.address, l.city,
    l.floor_type, l.has_shelter, l.active_hours, l.status,
    l.submitted_by, l.reviewed_by, l.reviewed_at, l.created_at, l.updated_at,
    coalesce(c.active_count, 0)::int as active_checkin_count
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
  order by l.created_at desc;
$$;

grant execute on function public.get_locations_in_bounds
  (double precision, double precision, double precision, double precision, text)
  to anon, authenticated;

-- ---------- get_checkin_count ----------
-- Số check-in đang hiệu lực của 1 địa điểm — dùng cho trang chi tiết.
-- SECURITY DEFINER cùng lý do như trên: chỉ trả 1 con số tổng hợp.
create or replace function public.get_checkin_count(p_location_id uuid)
returns integer
language sql
stable
security definer
as $$
  select count(*)::int
  from public.check_ins
  where location_id = p_location_id
    and is_active = true
    and expires_at > now();
$$;

grant execute on function public.get_checkin_count(uuid) to anon, authenticated;

-- ---------- get_locations_clustered ----------
-- Tối ưu query size khi zoom bản đồ: gộp địa điểm theo lưới (grid) co giãn
-- theo zoom, KHÔNG dùng PostGIS (giữ MVP tối giản). Thiết kế đầy đủ +
-- phân tích đánh đổi ở artifacts/breaking-map-marker-clustering-design.md.
-- Zoom >= 15: bỏ qua clustering, trả từng điểm lẻ. Zoom thấp hơn: nhóm
-- theo ô lưới kích thước 6.0/2^zoom độ, trả toạ độ trung tâm + số lượng.
--
-- SỬA 2026-07-27: toạ độ cụm ban đầu dùng avg(lat/lng) của các điểm đang
-- nằm trong bounds hiện tại — gây "marker nhảy lộn xộn" khi pan/zoom vì
-- điểm ở rìa viewport xuất hiện/biến mất làm trung bình đổi liên tục. Đã
-- đổi sang TÂM CỐ ĐỊNH của ô lưới (hàm thuần của grid_x/grid_y + zoom,
-- không phụ thuộc viewport/danh sách điểm đang thấy) — cùng 1 ô lưới luôn
-- vẽ đúng 1 vị trí bất kể pan tới đâu. Điểm lẻ (location_count=1) vẫn
-- dùng toạ độ thật của chính nó, không bị kéo về tâm ô.
create or replace function public.get_locations_clustered(
  min_lat double precision,
  min_lng double precision,
  max_lat double precision,
  max_lng double precision,
  zoom integer,
  search text default null
)
returns table (
  cluster_id text,
  is_cluster boolean,
  location_count integer,
  lat double precision,
  lng double precision,
  name text,
  floor_type text,
  active_checkin_count integer,
  representative_id uuid
)
language sql
stable
security definer
as $$
  with params as (
    select (6.0 / power(2, zoom))::double precision as cell_size
  ),
  base as (
    select
      l.id, l.name, l.floor_type, l.lat, l.lng, l.created_at,
      coalesce(c.active_count, 0) as checkin_count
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
  keyed as (
    select
      b.*,
      p.cell_size,
      case when zoom >= 15 then null else floor(b.lng / p.cell_size) end as grid_x,
      case when zoom >= 15 then null else floor(b.lat / p.cell_size) end as grid_y,
      case
        when zoom >= 15 then b.id::text
        else floor(b.lng / p.cell_size)::text || '_' || floor(b.lat / p.cell_size)::text
      end as grid_key
    from base b cross join params p
  )
  select
    k.grid_key as cluster_id,
    count(*) > 1 as is_cluster,
    count(*)::int as location_count,
    case when count(*) > 1 then (min(k.grid_y) + 0.5) * min(k.cell_size)
         else min(k.lat) end as lat,
    case when count(*) > 1 then (min(k.grid_x) + 0.5) * min(k.cell_size)
         else min(k.lng) end as lng,
    case when count(*) = 1 then min(k.name) else null end as name,
    case when count(*) = 1 then min(k.floor_type) else null end as floor_type,
    sum(k.checkin_count)::int as active_checkin_count,
    (array_agg(k.id order by k.created_at desc))[1] as representative_id
  from keyed k
  group by k.grid_key;
$$;

grant execute on function public.get_locations_clustered
  (double precision, double precision, double precision, double precision, integer, text)
  to anon, authenticated;

-- ---------- check_in_location ----------
-- UC-07: bấm nút "Tôi đang tập ở đây". Không dùng SECURITY DEFINER — chạy
-- qua RLS + trigger enforce_checkin_location_approved bình thường, hàm chỉ
-- thêm bước "tắt check-in active cũ" (kể cả đã hết hạn nhưng chưa được dọn)
-- để giữ đúng bất biến "1 active/user" trước khi insert dòng mới.
create or replace function public.check_in_location(p_location_id uuid)
returns public.check_ins
language plpgsql
as $$
declare
  v_row public.check_ins;
begin
  if auth.uid() is null then
    raise exception 'must be logged in to check in';
  end if;

  update public.check_ins
  set is_active = false, ended_at = now()
  where user_id = auth.uid() and is_active = true;

  insert into public.check_ins (user_id, location_id, expires_at)
  values (auth.uid(), p_location_id, now() + interval '3 hours')
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.check_in_location(uuid) to authenticated;

-- ---------- check_out_location ----------
-- UC-07: bấm nút "Rời đi" — check-out thủ công trước khi hết TTL 3h.
create or replace function public.check_out_location()
returns void
language plpgsql
as $$
begin
  if auth.uid() is null then
    raise exception 'must be logged in';
  end if;

  update public.check_ins
  set is_active = false, ended_at = now()
  where user_id = auth.uid() and is_active = true;
end;
$$;

grant execute on function public.check_out_location() to authenticated;

-- ---------- approve_location ----------
-- Gộp UPDATE locations + INSERT approval_logs thành 1 transaction atomic.
-- Không dùng SECURITY DEFINER: vẫn chạy qua RLS bình thường, function tự
-- chặn non-admin bằng exception (lớp bảo vệ thêm, RLS + trigger đã chặn ở tầng data).
create or replace function public.approve_location(
  p_location_id uuid,
  p_note text default null
)
returns void
language plpgsql
as $$
begin
  if not public.is_admin() then
    raise exception 'only admin can approve locations';
  end if;

  update public.locations
  set status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_location_id;

  if not found then
    raise exception 'location % not found', p_location_id;
  end if;

  insert into public.approval_logs (location_id, admin_id, action, note)
  values (p_location_id, auth.uid(), 'approve', p_note);
end;
$$;

grant execute on function public.approve_location(uuid, text) to authenticated;

-- ---------- reject_location ----------
-- Bắt buộc có lý do (note) để hiển thị lại cho chủ bài trong "Địa điểm của tôi".
create or replace function public.reject_location(
  p_location_id uuid,
  p_note text
)
returns void
language plpgsql
as $$
begin
  if not public.is_admin() then
    raise exception 'only admin can reject locations';
  end if;

  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'note (lý do từ chối) is required';
  end if;

  update public.locations
  set status = 'rejected'
  where id = p_location_id;

  if not found then
    raise exception 'location % not found', p_location_id;
  end if;

  insert into public.approval_logs (location_id, admin_id, action, note)
  values (p_location_id, auth.uid(), 'reject', p_note);
end;
$$;

grant execute on function public.reject_location(uuid, text) to authenticated;
