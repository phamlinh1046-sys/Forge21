// Toàn bộ API của ứng dụng. Mọi quyết định (mở khoá, chấm điểm, XP) chạy ở máy chủ, học viên không tự sửa được.
import { DAY, DAYS } from '@/lib/content.js';
import { LV, plan, stats, decide, gradePrompt, BOT } from '@/lib/game.js';
import {
  getUser, admin, isCoach, loadLearner, loadAllLearners, patchLearner, getConfig,
  getSub, setSub, getChat, setChat, claudeJSON, claudeChat, json, DEMO,
} from '@/lib/server.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const str = (v, n) => String(v ?? '').trim().slice(0, n);
const safeUrl = (u) => (/^https:\/\/\S+$/i.test(String(u || '').trim()) ? String(u).trim() : '');
const GRADE_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['scores', 'reasons', 'strengths', 'fixes', 'confidence', 'suspect_raw_ai', 'summary'],
  properties: {
    scores: { type: 'array', items: { type: 'integer' } },
    reasons: { type: 'array', items: { type: 'string' } },
    strengths: { type: 'string' },
    fixes: { type: 'array', items: { type: 'string' } },
    confidence: { type: 'string', enum: ['high', 'low'] },
    suspect_raw_ai: { type: 'boolean' },
    summary: { type: 'string' },
  },
};

async function displayName(id) {
  const { data } = await admin().from('learners').select('name').eq('id', id).maybeSingle();
  return data?.name || 'Học viên';
}

/* ---------- GET ---------- */
const GET_ACTIONS = {
  async me(user) {
    const coach = isCoach(user), cfg = await getConfig();
    const L = await loadLearner(user.id);
    if (!L) return { auth: true, email: user.email, coach, learner: null, config: cfg };
    const X = stats(L, cfg);
    const { data: subs } = await admin().from('submissions').select('day,data').eq('user_id', user.id);
    const days = X.P.map((p) => ({
      d: p.d, lv: p.dd.lv, st: p.st, open: p.open, unlockAt: p.unlockAt, due: p.due, boss: p.boss, s: p.s,
      // Nội dung ngày chưa mở không gửi xuống trình duyệt.
      c: p.open ? { t: p.dd.t, x: p.dd.x, o: p.dd.o, ai: p.dd.ai, r: p.dd.r, p: p.dd.p || '', cx: !!p.dd.cx, real: !!p.dd.real, link: safeUrl(cfg.links?.[p.d]) } : null,
    }));
    const chats = {};
    for (const d of Object.keys(BOT)) if (X.P[d - 1].open) {
      const c = await getChat(user.id, +d);
      chats[d] = { msgs: c.msgs, start: c.start, approved: c.approved, mins: BOT[d].mins, turns: BOT[d].turns, name: BOT[d].name };
    }
    const mySubs = {};
    (subs || []).forEach((r) => { if (X.P[r.day - 1].open) mySubs[r.day] = r.data; });
    return {
      auth: true, email: user.email, coach, demo: DEMO, config: { name: cfg.name },
      learner: { name: L.name, company: L.company, role: L.role, program: L.program, audience: L.audience, extLeft: L.extLeft },
      days, subs: mySubs, chats,
      stats: { xp: X.xp, streak: X.streak, fin: X.fin, passed: X.passed, bossPass: X.bossPass, bossFirst: X.bossFirst, rescued: X.rescued, cert: X.cert, cur: X.cur?.d || null },
    };
  },
  async leaderboard() {
    const cfg = await getConfig(), all = await loadAllLearners();
    return {
      rows: all.map(({ id, L }) => { const X = stats(L, cfg); return { id, name: L.name, role: L.role, xp: X.xp, fin: X.fin, streak: X.streak, bossFirst: X.bossFirst }; })
        .sort((a, b) => b.xp - a.xp || b.fin - a.fin),
    };
  },
  async checkins() {
    const { data } = await admin().from('checkins').select('id,user_id,type,text,at').order('at', { ascending: false }).limit(200);
    const ids = [...new Set((data || []).map((c) => c.user_id))];
    const { data: ls } = ids.length ? await admin().from('learners').select('id,name').in('id', ids) : { data: [] };
    const names = Object.fromEntries((ls || []).map((l) => [l.id, l.name]));
    return { items: (data || []).map((c) => ({ id: c.id, uid: c.user_id, name: names[c.user_id] || 'Học viên', type: c.type, text: c.text, at: +c.at })) };
  },
  async coach(user) {
    if (!isCoach(user)) return { error: 'forbidden', status: 403 };
    const cfg = await getConfig(), all = await loadAllLearners(), q = [];
    const learners = all.map(({ id, L }) => {
      for (const [d, s] of Object.entries(L.summary || {})) if (s.status === 'coach') q.push({ id, name: L.name, d: +d, lv: DAY[d].lv, s });
      const X = stats(L, cfg);
      return { id, name: L.name, program: L.program, company: L.company, fin: X.fin, xp: X.xp, cur: X.cur ? { d: X.cur.d, st: X.cur.st } : null };
    });
    q.sort((a, b) => a.s.submittedAt - b.s.submittedAt);
    return { queue: q, learners, config: cfg };
  },
  async content(user) {
    if (!isCoach(user)) return { error: 'forbidden', status: 403 };
    return { days: DAYS.map((x) => ({ d: x.d, t: x.t, x: x.x, o: x.o, ai: x.ai, lv: x.lv, r: x.r, p: x.p || '', cx: !!x.cx, real: !!x.real })) };
  },
  async coachsub(user, url) {
    if (!isCoach(user)) return { error: 'forbidden', status: 403 };
    const id = url.searchParams.get('id'), d = +url.searchParams.get('d');
    const sub = await getSub(id, d);
    return sub ? { sub, name: await displayName(id), title: DAY[d]?.t } : { error: 'not_found', status: 404 };
  },
};

/* ---------- POST ---------- */
const POST_ACTIONS = {
  async onboard(user, b) {
    if (await loadLearner(user.id)) return { ok: true };
    const row = {
      id: user.id, name: str(b.name, 60), company: str(b.company, 200), role: str(b.role, 120),
      program: str(b.program, 200), audience: str(b.audience, 200), joined_at: Date.now(), ext_left: 2, ext: {}, summary: {}, rescue_used: [],
    };
    if (!row.name || !row.company || !row.program) return { error: 'Thiếu thông tin ghi danh.', status: 400 };
    const { error } = await admin().from('learners').insert(row);
    if (error) throw error;
    return { ok: true };
  },

  async submit(user, b) {
    const d = +b.d, dd = DAY[d], cfg = await getConfig(), L = await loadLearner(user.id);
    if (!dd || !L) return { error: 'Không tìm thấy bài.', status: 400 };
    const p = plan(L, cfg)[d - 1];
    if (!['open', 'rejected'].includes(p.st)) return { error: 'Bài này hiện không nhận nộp.', status: 409 };
    const tools = (Array.isArray(b.tools) ? b.tools : []).filter((t) => ['Claude', 'Copilot', 'Khác'].includes(t));
    const chat = BOT[d] ? await getChat(user.id, d) : null;
    const transcript = chat ? chat.msgs.map((m) => (m.r === 'u' ? 'Học viên' : BOT[d].name) + ': ' + m.t).join('\n').slice(0, 20000) : '';
    const sub = {
      d, content: str(b.content, 12000), link: str(b.link, 500), tools, aiUse: str(b.aiUse, 2000), aiEdit: str(b.aiEdit, 2000),
      cross: dd.cx ? str(b.cross, 2000) : '', errors: [str(b.e1, 1000), str(b.e2, 1000)], transcript,
      botApproved: d === 10 ? !!chat?.approved : undefined,
    };
    const miss = [];
    if (!sub.content && !sub.link) miss.push('sản phẩm hoặc link');
    if (!tools.length || !sub.aiUse || !sub.aiEdit) miss.push('AI Log (công cụ, dùng cho việc gì, đã sửa gì)');
    if (!sub.errors[0] || !sub.errors[1]) miss.push('2 lỗi AI bạn bắt được');
    if (dd.cx && !sub.cross) miss.push('phần cross-check 2 AI');
    if (d === 2 && !chat.msgs.length) miss.push('phiên phỏng vấn với bot Giám đốc khối');
    if (miss.length) return { error: 'Còn thiếu: ' + miss.join('; ') + '. Bài thiếu AI Log bị từ chối tự động.', status: 400 };
    const attempts = (p.s.attempts || 0) + 1;
    if (p.boss && attempts > 3) return { error: 'Đã hết 3 lần nộp cho Boss.', status: 409 };
    if (!p.boss && attempts > 15) return { error: 'Đã nộp quá nhiều lần cho bài này. Liên hệ coach.', status: 429 };

    let rv;
    try {
      const r = await claudeJSON(gradePrompt(d, sub, L) + (d === 10 ? `\n\nGhi chú hệ thống: bot Ban điều hành ${chat.approved ? 'ĐÃ' : 'CHƯA'} kết luận "Phê duyệt".` : ''),
        GRADE_SCHEMA, ['vang', 'boss'].includes(dd.lv) ? 'high' : 'medium');
      const sc = (r.scores || []).slice(0, 4).map((n) => Math.max(1, Math.min(4, Math.round(+n || 1))));
      rv = sc.length === 4
        ? { scores: sc, reasons: (r.reasons || []).slice(0, 4), strengths: r.strengths || '', fixes: (r.fixes || []).slice(0, 6), confidence: r.confidence, suspect_raw_ai: !!r.suspect_raw_ai, summary: r.summary || '', by: 'ai', at: Date.now() }
        : { error: 'bad_output' };
    } catch (e) {
      console.error('grade failed', e?.status, e?.message);
      rv = { error: 'unavailable' };
    }
    const dc = decide(d, rv), now = Date.now(), old = await getSub(user.id, d);
    const full = {
      ...sub, attempts, submittedAt: now, review: rv.error ? null : rv, status: dc.status, why: dc.why, total: dc.total ?? null,
      history: [...(old?.history || []), { at: now, status: dc.status, total: dc.total ?? null }].slice(-15),
    };
    await setSub(user.id, d, full);
    const fresh = await loadLearner(user.id);
    await patchLearner(user.id, { summary: { ...fresh.summary, [d]: { status: dc.status, attempts, submittedAt: now, doneAt: dc.status === 'passed' ? now : null, total: dc.total ?? null, featured: false } } });
    return { ok: true, status: dc.status };
  },

  async chat(user, b) {
    const d = +b.d, bot = BOT[d], text = str(b.text, 3000);
    if (!bot || !text) return { error: 'Thiếu nội dung.', status: 400 };
    const cfg = await getConfig(), L = await loadLearner(user.id);
    const p = plan(L, cfg)[d - 1];
    if (!['open', 'rejected'].includes(p.st)) return { error: 'Phòng chat chỉ mở khi bài đang mở.', status: 409 };
    const c = await getChat(user.id, d), turns = c.msgs.filter((m) => m.r === 'u').length;
    if ((bot.mins && c.start && Date.now() > c.start + bot.mins * 6e4) || turns >= bot.turns) return { error: 'Phiên đã kết thúc.', status: 409 };
    if (!c.start) { c.start = Date.now(); c.sessions += 1; }
    c.msgs.push({ r: 'u', t: text });
    const messages = c.msgs.map((m) => ({ role: m.r === 'u' ? 'user' : 'assistant', content: m.t }));
    let reply;
    try {
      reply = await claudeChat(bot.persona(L, user.id) + '\nTrả lời bằng tiếng Việt, chỉ lời thoại, tối đa 130 chữ.', messages);
    } catch (e) {
      console.error('chat failed', e?.status, e?.message);
      return { error: 'Bot chưa trả lời được, thử lại sau ít phút.', status: 503 };
    }
    c.msgs.push({ r: 'b', t: reply });
    if (d === 10 && /KẾT LUẬN:\s*PHÊ DUYỆT/i.test(reply)) c.approved = true;
    await setChat(user.id, d, c);
    return { ok: true };
  },
  async chatreset(user, b) {
    const d = +b.d; if (!BOT[d]) return { error: 'bad', status: 400 };
    const c = await getChat(user.id, d);
    if (c.sessions >= 5) return { error: 'Đã dùng hết 5 phiên cho bài này.', status: 409 };
    await setChat(user.id, d, { msgs: [], start: 0, approved: false, sessions: c.sessions });
    return { ok: true };
  },
  async ext(user, b) {
    const d = +b.d, L = await loadLearner(user.id), cfg = await getConfig(), p = plan(L, cfg)[d - 1];
    if (!p || p.boss || (L.extLeft ?? 2) <= 0 || !['open', 'rejected'].includes(p.st)) return { error: 'Không dùng được thẻ gia hạn cho bài này.', status: 409 };
    await patchLearner(user.id, { extLeft: L.extLeft - 1, ext: { ...L.ext, [d]: (L.ext[d] || 0) + 1 } });
    return { ok: true };
  },
  async rescue(user, b) {
    const d = +b.d, L = await loadLearner(user.id), s = L.summary[d];
    if (DAY[d]?.lv !== 'boss' || s?.status !== 'rejected' || (s.attempts || 0) < 3) return { error: 'Chưa dùng được vé cứu trợ.', status: 409 };
    await patchLearner(user.id, { summary: { ...L.summary, [d]: { ...s, status: 'rescued', doneAt: Date.now() } }, rescueUsed: [...L.rescueUsed, d] });
    return { ok: true };
  },
  async appeal(user, b) {
    const d = +b.d, text = str(b.text, 2000), L = await loadLearner(user.id), sub = await getSub(user.id, d);
    if (!text || !sub || L.summary[d]?.status !== 'rejected' || sub.appeal) return { error: 'Không gửi được khiếu nại.', status: 409 };
    await setSub(user.id, d, { ...sub, appeal: text, status: 'coach' });
    await patchLearner(user.id, { summary: { ...L.summary, [d]: { ...L.summary[d], status: 'coach' } } });
    return { ok: true };
  },
  async checkin(user, b) {
    const text = str(b.text, 1000), type = str(b.type, 40);
    if (!text) return { error: 'Thiếu nội dung.', status: 400 };
    if (!(await loadLearner(user.id))) return { error: 'Hãy ghi danh trước.', status: 403 };
    const { error } = await admin().from('checkins').insert({ user_id: user.id, type, text, at: Date.now() });
    if (error) throw error;
    return { ok: true };
  },
  async review(user, b) {
    if (!isCoach(user)) return { error: 'forbidden', status: 403 };
    const id = String(b.id), d = +b.d, verdict = b.verdict === 'passed' ? 'passed' : 'rejected';
    const L = await loadLearner(id), sub = await getSub(id, d);
    if (!L || !sub) return { error: 'not_found', status: 404 };
    const sc = [0, 1, 2, 3].map((i) => Math.max(1, Math.min(4, Math.round(+b.scores?.[i] || 1)))), total = sc.reduce((a, x) => a + x, 0), now = Date.now();
    await setSub(id, d, { ...sub, status: verdict, total, why: verdict === 'passed' ? 'Coach duyệt Đạt.' : 'Coach đánh giá chưa đạt.', review: { ...(sub.review || {}), coach: { scores: sc, feedback: str(b.feedback, 3000), at: now } } });
    const cur = L.summary[d] || {};
    await patchLearner(id, { summary: { ...L.summary, [d]: { ...cur, status: verdict, total, doneAt: verdict === 'passed' ? now : null, featured: !!b.featured } } });
    return { ok: true };
  },
  async config(user, b) {
    if (!isCoach(user)) return { error: 'forbidden', status: 403 };
    const links = {};
    String(b.links || '').split('\n').forEach((l) => { const m = /^\s*(\d{1,2})\s+(https:\/\/\S+)/.exec(l); if (m && DAY[+m[1]]) links[m[1]] = m[2]; });
    const { error } = await admin().from('config').upsert({ id: 1, name: str(b.name, 80) || 'Khoá 1', gap_h: Math.max(0, Math.min(72, +b.gapH || 0)), links });
    if (error) throw error;
    return { ok: true };
  },
};

async function run(req, table, action, body) {
  const fn = table[action];
  if (!fn) return json({ error: 'not_found' }, 404);
  const user = await getUser();
  if (!user) return action === 'me' ? json({ auth: false }) : json({ error: 'Bạn cần đăng nhập.' }, 401);
  try {
    const out = await fn(user, body ?? new URL(req.url));
    if (out?.status && out.error) return json({ error: out.error }, out.status);
    return json(out);
  } catch (e) {
    console.error(action, e);
    return json({ error: /SUPABASE_SERVICE_ROLE_KEY/.test(e?.message) ? e.message : /Invalid API key/i.test(e?.message) ? 'Giá trị SUPABASE_SERVICE_ROLE_KEY trên Vercel không đúng. Quản trị viên cần dán lại khoá service_role rồi Redeploy.' : 'Lỗi máy chủ, thử lại sau.' }, 500);
  }
}

export async function GET(req, { params }) {
  const { action } = await params;
  return run(req, GET_ACTIONS, action, null);
}
export async function POST(req, { params }) {
  const { action } = await params;
  let body = {};
  try { body = await req.json(); } catch {}
  return run(req, POST_ACTIONS, action, body);
}
