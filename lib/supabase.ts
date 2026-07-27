import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  // Không throw ở module scope để tránh crash toàn app khi thiếu .env —
  // các hàm gọi supabase sẽ tự kiểm tra và báo lỗi rõ ràng hơn.
  console.warn(
    "[supabase] Thiếu NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY trong .env.local"
  );
}

export const supabase = createClient(url ?? "", anonKey ?? "");
