# AI L&D Forge 21

Website chạy thử thách "21 Ngày AI cho L&D": bảng 21 ngày khoá/mở, nộp bài kèm AI Log, AI chấm theo rubric /16,
bot Giám đốc khối (Ngày 2) và Ban điều hành (Boss 1), hàng chờ coach, XP, bảng xếp hạng, kho lỗi AI.

Công nghệ: Next.js (Vercel) + Supabase (đăng nhập magic link, Postgres) + Claude API.

## Cài đặt lần đầu

1. **Supabase**: tạo project mới.
   - SQL Editor > New query > dán toàn bộ `supabase/schema.sql` > Run.
   - Authentication > URL Configuration: đặt *Site URL* là link Vercel của bạn (ví dụ `https://forge21.vercel.app`)
     và thêm `https://forge21.vercel.app/auth/callback` vào *Redirect URLs*.
   - Project Settings > API: lấy Project URL, anon key, service_role key.
2. **Anthropic Console**: tạo API key và nạp credit.
3. **Vercel**: Add New > Project > chọn repo này > mở *Environment Variables*, điền các biến trong `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `ANTHROPIC_API_KEY`
   - `COACH_EMAILS`: email của coach, cách nhau bởi dấu phẩy
   - `CLAUDE_MODEL` (tuỳ chọn, mặc định `claude-opus-5-5`)
   Bấm Deploy.
4. Mở link, đăng nhập bằng email coach. Tab **Coach** xuất hiện. Đặt "Số giờ giữa hai ngày" = 0 để chạy thử, xong đặt lại 24.

## Chạy trên máy

```
cp .env.example .env.local   # điền các giá trị
npm install
npm run dev
```

## Ghi chú

- Mọi luật chơi (mở khoá, XP, chấm điểm, brief ẩn của Boss 1) chạy trên máy chủ; trình duyệt chỉ nhận nội dung ngày đã mở.
- Email magic link mặc định của Supabase bị giới hạn số lượng mỗi giờ. Với lớp > 20 người, nên cấu hình SMTP riêng
  (ví dụ Resend) trong Supabase > Authentication > SMTP Settings.
- Bộ dữ liệu Boss 2: coach gắn link ở mục "Tài liệu theo ngày" (dòng `20 https://...`).
