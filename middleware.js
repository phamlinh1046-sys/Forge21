// Làm mới cookie phiên Supabase ở mỗi request để học viên không bị đăng xuất giữa chừng.
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';

export async function middleware(request) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Thiếu biến môi trường thì bỏ qua thay vì làm sập cả trang.
  if (!url || !key) return response;
  try {
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await sb.auth.getUser();
  } catch (e) { console.error('middleware', e); }
  return response;
}
export const config = { matcher: ['/', '/api/:path*'] };
