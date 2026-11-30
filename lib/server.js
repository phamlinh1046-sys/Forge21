// Kết nối phía máy chủ: Supabase (đăng nhập + dữ liệu) và Claude API.
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import Anthropic from '@anthropic-ai/sdk';
import { DEFCFG } from './game.js';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';

/** Người đang đăng nhập (đọc từ cookie phiên Supabase), hoặc null. */
export async function getUser() {
  const store = await cookies();
  const sb = createServerClient(URL, ANON, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch {} },
    },
  });
  const { data } = await sb.auth.getUser();
  return data?.user || null;
}

let _admin;
/** Client có quyền service role: chỉ chạy trên máy chủ, mọi ghi dữ liệu đi qua đây. */
export function admin() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Máy chủ chưa có SUPABASE_SERVICE_ROLE_KEY. Quản trị viên cần thêm biến này trên Vercel rồi Redeploy.');
  if (!_admin) _admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY.trim().replace(/^["']|["']$/g, ''), { auth: { persistSession: false } });
  return _admin;
}

export function isCoach(user) {
  if (!user?.email) return false;
  const list = (process.env.COACH_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(user.email.toLowerCase());
}

const toL = (r) => r && ({
  name: r.name, company: r.company, role: r.role, program: r.program, audience: r.audience,
  joinedAt: +r.joined_at, extLeft: r.ext_left, ext: r.ext || {}, summary: r.summary || {}, rescueUsed: r.rescue_used || [],
});

export async function loadLearner(id) {
  const { data, error } = await admin().from('learners').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return toL(data);
}
export async function loadAllLearners() {
  const { data, error } = await admin().from('learners').select('*');
  if (error) throw error;
  return data.map((r) => ({ id: r.id, L: toL(r) }));
}
export async function patchLearner(id, p) {
  const row = {};
  if ('summary' in p) row.summary = p.summary;
  if ('extLeft' in p) row.ext_left = p.extLeft;
  if ('ext' in p) row.ext = p.ext;
  if ('rescueUsed' in p) row.rescue_used = p.rescueUsed;
  const { error } = await admin().from('learners').update(row).eq('id', id);
  if (error) throw error;
}
export async function getConfig() {
  const { data } = await admin().from('config').select('*').eq('id', 1).maybeSingle();
  return data ? { ...DEFCFG, name: data.name, gapH: data.gap_h, links: data.links || {} } : { ...DEFCFG };
}
export async function getSub(id, d) {
  const { data } = await admin().from('submissions').select('data').eq('user_id', id).eq('day', d).maybeSingle();
  return data?.data || null;
}
export async function setSub(id, d, sub) {
  const { error } = await admin().from('submissions').upsert({ user_id: id, day: d, status: sub.status, data: sub, updated_at: new Date().toISOString() });
  if (error) throw error;
}
export async function getChat(id, d) {
  const { data } = await admin().from('chats').select('*').eq('user_id', id).eq('day', d).maybeSingle();
  return data ? { msgs: data.msgs || [], start: +data.start || 0, approved: !!data.approved, sessions: data.sessions || 0 } : { msgs: [], start: 0, approved: false, sessions: 0 };
}
export async function setChat(id, d, c) {
  const { error } = await admin().from('chats').upsert({ user_id: id, day: d, msgs: c.msgs, start: c.start, approved: c.approved, sessions: c.sessions });
  if (error) throw error;
}

/* ---------- Claude API ---------- */
let _claude;
const claude = () => (_claude ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }));
// Bật fallback phía máy chủ: nếu model chính từ chối, API tự chạy lại trên model dự phòng.
const FALLBACK = { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' };
const textOf = (res) => res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();

/** Gọi Claude và nhận về JSON theo schema (structured outputs). */
// Chế độ demo: chưa có ANTHROPIC_API_KEY thì chấm điểm mặc định và bot trả lời mẫu, để chạy thử toàn bộ luồng.
export const DEMO = !process.env.ANTHROPIC_API_KEY;

export async function claudeJSON(prompt, schema, effort = 'medium') {
  if (DEMO) return {
    scores: [3, 3, 3, 3], reasons: Array(4).fill('Chế độ demo: chưa kết nối Claude API nên đây là điểm mặc định.'),
    strengths: 'Chế độ demo, chưa có nhận xét thật.', fixes: ['Kết nối Claude API để nhận phản hồi thật.'],
    confidence: 'high', suspect_raw_ai: false, summary: 'Điểm demo.',
  };
  const res = await claude().beta.messages.create({
    model: MODEL, max_tokens: 16000, ...FALLBACK,
    output_config: { effort, format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content: prompt }],
  });
  if (res.stop_reason === 'refusal') throw Object.assign(new Error('refused'), { code: 'refused' });
  return JSON.parse(textOf(res));
}

/** Một lượt hội thoại của bot với persona đặt trong system prompt. */
export async function claudeChat(system, messages) {
  if (DEMO) {
    const n = messages.filter((m) => m.role === 'user').length;
    return system.includes('Ban điều hành')
      ? (n >= 3 ? 'CEO: Bản v2 đã đủ điều kiện.\nKẾT LUẬN: PHÊ DUYỆT' : `CFO (demo): Ngân sách bị cắt 40%, chỉ còn 3 tuần. Anh/chị xử lý thế nào? (lượt ${n})`)
      : `Giám đốc khối (demo): Đây là câu trả lời mẫu số ${n}. Khi kết nối Claude API, bot sẽ trả lời thật theo bối cảnh công ty bạn.`;
  }
  const res = await claude().beta.messages.create({
    model: MODEL, max_tokens: 4000, ...FALLBACK,
    output_config: { effort: 'low' },
    system, messages,
  });
  if (res.stop_reason === 'refusal') throw Object.assign(new Error('refused'), { code: 'refused' });
  return textOf(res);
}

export const json = (d, status = 200) => Response.json(d, { status });
