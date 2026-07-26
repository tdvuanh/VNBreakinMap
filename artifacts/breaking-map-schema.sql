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

-- =========================================================
-- ROW LEVEL SECURITY
-- =========================================================
alter table public.profiles enable row level security;
alter table public.locations enable row level security;
alter table public.location_photos enable row level security;
alter table public.reports enable row level security;
alter table public.approval_logs enable row level security;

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

-- =========================================================
-- RPC FUNCTIONS (gọi qua POST /rest/v1/rpc/<tên hàm>)
-- =========================================================

-- ---------- get_locations_in_bounds ----------
-- Query địa điểm theo bounding box của bản đồ (viewport hiện tại).
-- SECURITY INVOKER (mặc định) -> vẫn chạy qua RLS locations_select như bình thường,
-- filter status='approved' thêm ở đây vì đây là API cho use-case xem bản đồ công khai.
create or replace function public.get_locations_in_bounds(
  min_lat double precision,
  min_lng double precision,
  max_lat double precision,
  max_lng double precision,
  search text default null
)
returns setof public.locations
language sql
stable
as $$
  select *
  from public.locations
  where status = 'approved'
    and lat between min_lat and max_lat
    and lng between min_lng and max_lng
    and (search is null or name ilike '%' || search || '%')
  order by created_at desc;
$$;

grant execute on function public.get_locations_in_bounds
  (double precision, double precision, double precision, double precision, text)
  to anon, authenticated;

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
