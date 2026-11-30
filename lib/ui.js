// Giao diện phía trình duyệt. Mọi dữ liệu lấy từ /api, đăng nhập bằng magic link của Supabase.
import { createBrowserClient } from '@supabase/ssr';

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => (/^https:\/\/\S+$/i.test(String(u || '').trim()) ? String(u).trim() : '');
const LV = { dong: { n: 'Đồng', th: 8, xp: 10, c: 'var(--dong)' }, bac: { n: 'Bạc', th: 10, xp: 20, c: 'var(--bac)' }, vang: { n: 'Vàng', th: 12, xp: 30, c: 'var(--vang)' }, boss: { n: 'Boss', th: 13, xp: 100, c: 'var(--boss)' } };
const METAL = { dong: 'linear-gradient(160deg,#e3a775,#b26a3c)', bac: 'linear-gradient(160deg,#eef2f5,#a2acb5)', vang: 'linear-gradient(160deg,#ffe07a,#d9a400)', boss: 'linear-gradient(160deg,#ff8a7a,#c81d25)' };
const WEEKS = [['Tuần 1', 'Chẩn đoán'], ['Tuần 2', 'Kiến tạo'], ['Tuần 3', 'Triển khai & Đo lường']];
const LVCOUNT = { dong: 2, bac: 10, vang: 7, boss: 2 };
const ST = { locked: 'Chưa mở', waiting: 'Chờ mở', open: 'Đang mở', grading: 'Đang chấm', coach: 'Chờ coach', rejected: 'Chưa đạt', passed: 'Đạt', rescued: 'Vé cứu trợ' };
const DRK = 'forge21-drafts';

let sb, M = null, LB = null, CK = null, CO = null, RV = null, state = 'loading';
const busy = {}, msg = {};
const ls = { get(k, f) { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let drafts = ls.get(DRK, {});

async function api(action, body) {
  const r = await fetch('/api/' + action, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) throw new Error(j.error || 'Lỗi kết nối, thử lại.');
  return j;
}

/* ---------- time ---------- */
function left(ms) { if (ms <= 0) return 'hết giờ'; const m = Math.ceil(ms / 6e4), h = Math.floor(m / 60); return h ? `${h} giờ ${m % 60} phút` : `${m} phút`; }
const fmt = (t) => (t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '');
const T = (until, pre = '') => `<span data-until="${until}" data-pre="${esc(pre)}">${esc(pre)}${left(until - Date.now())}</span>`;

/* ---------- views ---------- */
const chip = (lv) => `<span class="chip"><i style="background:${LV[lv].c}"></i>${LV[lv].n}</span>`;
function tile(p) {
  let ss = ST[p.st];
  if (p.st === 'waiting') ss = T(p.unlockAt, 'Mở sau ');
  else if (p.st === 'open' || p.st === 'rejected') ss = (p.st === 'rejected' ? 'Sửa · ' : '') + T(p.due, 'còn ');
  const style = p.st === 'passed' ? `style="background:${METAL[p.lv]};border-color:transparent"` : '';
  const tt = p.c ? esc(p.c.t) : p.boss ? 'BOSS' : '';
  const inner = `<span class="n">${p.d}</span><span class="lv" style="background:${LV[p.lv].c}"></span><span class="tt">${tt}</span><span class="ss">${ss}</span>${p.st === 'passed' && p.s.total ? `<span class="ok">${p.s.total}/16</span>` : ''}`;
  const cls = `tile ${p.st} ${p.boss && p.st !== 'passed' ? 'boss' : ''}`;
  return p.open ? `<a class="${cls}" href="#ngay-${p.d}" ${style} aria-label="Ngày ${p.d}: ${ST[p.st]}">${inner}</a>` : `<div class="${cls}" aria-label="Ngày ${p.d}: ${ST[p.st]}">${inner}</div>`;
}
function heroView() {
  const L = M?.learner;
  if (!L) return `<div class="hero"><h1>21 ngày, 21 sản phẩm thật</h1><p>Tự tay dựng xong một chương trình đào tạo thật, từ khảo sát nhu cầu đến báo cáo ROI, với Claude và Copilot làm đồng đội.</p></div>`;
  const X = M.stats;
  return `<div class="hero"><div class="hrow"><div><h1>${esc(L.program)}</h1><p>${esc(L.name)} · ${esc(L.company)} · ${esc(M.config.name)}</p></div>
  <div class="stats"><div class="st xp"><b>${X.xp}</b><span>XP</span></div><div class="st"><b>${X.fin}/21</b><span>ngày đạt</span></div><div class="st"><b>${X.streak}</b><span>streak</span></div><div class="st"><b>${L.extLeft}/2</b><span>thẻ gia hạn</span></div></div></div>
  <div class="board">${WEEKS.map((w, i) => `<div class="wk"><div class="wl"><b>${w[0]}</b>${w[1]}</div>${M.days.slice(i * 7, i * 7 + 7).map(tile).join('')}</div>`).join('')}</div></div>`;
}
function rulesShort() {
  return `<div class="panel"><h3>Luật chính</h3><ul class="rules sm"><li>Mỗi bài có 24 giờ. Bài mới mở khi đã qua 24 giờ <b>và</b> bài hiện tại đã Đạt.</li><li>Mỗi bài nộp kèm AI Log và ít nhất 2 lỗi AI bạn tự bắt được. Thiếu AI Log là bị từ chối.</li><li>Bị từ chối thì sửa và nộp lại trong cửa sổ 24 giờ. Boss: 48 giờ, tối đa 3 lần.</li><li>Nộp trễ vẫn được chấm và mở khoá, nhưng bài đó 0 XP và đứt streak.</li><li>Có 2 thẻ "Gia hạn 24h" cho ngày thường.</li></ul></div>`;
}
function loginView() {
  const reg = msg.mode === 'reg';
  return `<section class="band g"><div class="wrap grid2"><div class="panel"><h2>${reg ? 'Tạo tài khoản' : 'Vào lò rèn'}</h2><p class="mut">${reg ? 'Dùng email công việc và tự đặt mật khẩu (ít nhất 8 ký tự).' : 'Đăng nhập bằng email và mật khẩu của bạn.'}</p>
  ${msg.sent ? `<p><b>Đã gửi link tới ${esc(msg.email)}.</b> Mở email và bấm vào link để vào. Không thấy thì kiểm tra mục Spam.</p>` : `<form id="fLogin"><label for="lg-email">Email</label><input type="text" inputmode="email" autocomplete="email" id="lg-email" required placeholder="ban@congty.vn">
  <label for="lg-pw">Mật khẩu</label><input type="password" id="lg-pw" autocomplete="${reg ? 'new-password' : 'current-password'}" required minlength="8">
  ${reg ? '<label for="lg-pw2">Nhập lại mật khẩu</label><input type="password" id="lg-pw2" autocomplete="new-password" required minlength="8">' : ''}
  ${msg.login ? `<p class="err">${esc(msg.login)}</p>` : ''}<p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn" type="submit">${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</button><button class="btn ghost" type="button" data-act="lgmode">${reg ? 'Tôi đã có tài khoản' : 'Chưa có tài khoản? Tạo mới'}</button></p>
  <p class="hint">Quên mật khẩu? <a href="#" data-act="lglink">Gửi link đăng nhập qua email</a>, vào xong bạn đặt lại mật khẩu ở cuối trang Hành trình.</p></form>`}</div><div>${rulesShort()}</div></div></section>`;
}
function onboardView() {
  return `<section class="band g"><div class="wrap grid2"><div class="panel"><h2>Ghi danh vào lò rèn</h2><p class="mut">Ngày 1 bạn chọn một nhu cầu đào tạo có thật ở công ty mình. Mọi bài sau dùng đầu ra của bài trước, và AI chấm bài dựa trên bối cảnh này.</p>
  <form id="fOn"><label for="on-name">Tên hiển thị</label><input type="text" id="on-name" required placeholder="Ví dụ: Linh Phạm">
  <label for="on-company">Công ty / ngành</label><input type="text" id="on-company" required placeholder="Ví dụ: Chuỗi bán lẻ điện máy, 1.200 nhân viên">
  <label for="on-role">Vai trò của bạn</label><input type="text" id="on-role" required placeholder="Ví dụ: L&D specialist">
  <label for="on-program">Chương trình đào tạo thật bạn sẽ dựng</label><input type="text" id="on-program" required placeholder="Ví dụ: Kỹ năng tư vấn bán hàng cho nhân viên cửa hàng mới">
  <label for="on-audience">Nhóm đối tượng</label><input type="text" id="on-audience" required placeholder="Ví dụ: 180 nhân viên bán hàng dưới 6 tháng thâm niên">
  <p class="hint">Học viên khác chỉ thấy tên hiển thị và vai trò của bạn trên bảng xếp hạng. Công ty và chương trình chỉ bạn và coach xem.</p>
  ${msg.on ? `<p class="err">${esc(msg.on)}</p>` : ''}<p style="margin-top:18px"><button class="btn" type="submit">Nhóm lửa, mở Ngày 1</button></p></form></div>
  <div>${rulesShort()}</div></div></section>`;
}
function certPanel(X) {
  const C = [['Forged Master', 'Đạt 21/21, vượt cả 2 Boss không dùng vé cứu trợ'], ['Forged', 'Đạt ≥ 19/21, vượt ít nhất 1 Boss'], ['Hoàn thành', 'Đạt ≥ 17/21 và nộp Demo Day']];
  return `<div class="panel"><h3>Chứng chỉ</h3><p class="sm mut">Đạt ${X.fin}/21 · Boss đã vượt ${X.bossPass}/2${X.rescued ? ' · đã dùng vé cứu trợ' : ''}</p><div class="cert">${C.map((c) => `<div class="${X.cert === c[0] ? 'on' : ''}"><b>${c[0]}</b><p class="sm mut" style="margin:4px 0 0">${c[1]}</p></div>`).join('')}</div></div>`;
}
function checkinForm() {
  return `<div class="panel"><h3>Hôm nay AI sai ở đâu?</h3><form id="fCk"><label for="ck-type">Loại lỗi</label><select id="ck-type"><option>Bịa số liệu</option><option>Sai phương pháp</option><option>Chung chung</option><option>Lệch văn hoá</option><option>Khác</option></select>
  <label for="ck-text">Lỗi và cách bạn sửa</label><textarea id="ck-text" required placeholder="Ví dụ: Claude tự đặt tỷ lệ nghỉ việc 18% dù khảo sát không hỏi. Mình xoá và ghi chú cần lấy số từ HR."></textarea>
  ${msg.ck ? `<p class="err">${esc(msg.ck)}</p>` : ''}<p style="margin-top:12px"><button class="btn" type="submit">Góp vào kho lỗi</button></p></form></div>`;
}
function feedList(n) {
  if (!CK) { loadCheckins(); return `<div class="panel"><h3>Kho lỗi AI chung</h3><p class="mut sm">Đang tải...</p></div>`; }
  const list = CK.slice(0, n);
  return `<div class="panel"><h3>Kho lỗi AI chung</h3>${list.length ? `<ul class="feed">${list.map((c) => `<li><b>${esc(c.name)}</b><span class="tag">${esc(c.type)}</span><span class="sm mut"> · ${fmt(c.at)}</span><div>${esc(c.text)}</div></li>`).join('')}</ul>` : '<p class="mut sm">Chưa có lỗi nào. Lỗi đầu tiên bạn bắt được sẽ mở màn kho này.</p>'}${n < 50 && CK.length > n ? '<p class="sm"><a href="#kho-loi">Xem toàn bộ kho</a></p>' : ''}</div>`;
}
function homeView() {
  const X = M.stats, c = M.days.find((p) => p.d === X.cur), nxt = M.days.find((p) => p.st === 'waiting');
  const today = c ? `<div class="panel"><p class="sm mut">Ngày ${c.d} · ${WEEKS[Math.floor((c.d - 1) / 7)][1]}</p><h2>${esc(c.c.t)}</h2><p>${esc(c.c.o)}</p><p>${chip(c.lv)} <span class="chip">${esc(ST[c.st])}</span> <span class="chip">Hạn: ${fmt(c.due)}</span></p><p style="margin-top:16px"><a class="btn" href="#ngay-${c.d}">${c.st === 'open' ? 'Làm bài' : 'Xem bài'}</a></p></div>`
    : nxt ? `<div class="panel"><h2>Ngày ${nxt.d} mở sau ${T(nxt.unlockAt)}</h2><p class="mut">Bài hôm trước đã Đạt. Nghỉ ngơi, hoặc góp một lỗi AI vào kho chung.</p></div>`
    : `<div class="panel"><h2>${X.fin >= 21 ? 'Bạn đã rèn xong 21 ngày' : 'Chưa có bài đang mở'}</h2><p class="mut">${X.cert ? 'Chứng chỉ dự kiến: <b>' + esc(X.cert) + '</b>' : ''}</p></div>`;
  return `<section class="band g"><div class="wrap grid2"><div>${today}${certPanel(X)}</div><div>${checkinForm()}${feedList(5)}${pwPanel()}</div></div></section>`;
}
function pwPanel() {
  return `<form id="fPw" class="panel"><h3>Đặt / đổi mật khẩu</h3><label for="pw-new">Mật khẩu mới (ít nhất 8 ký tự)</label><input type="password" id="pw-new" autocomplete="new-password" minlength="8" required>${msg.pw ? `<p class="sm">${esc(msg.pw)}</p>` : ''}<p style="margin-top:12px"><button class="btn ghost" type="submit">Lưu mật khẩu</button></p></form>`;
}
function rubricBlock(lv) {
  const L = LV[lv];
  return `<div class="panel"><h3>Rubric chấm /16 · ngưỡng ${L.n}: ≥ ${L.th}${lv === 'boss' ? ' và không tiêu chí nào dưới 3' : ''}</h3><div class="scroll"><table><thead><tr><th>Tiêu chí</th><th>1 · Chưa đạt</th><th>4 · Xuất sắc</th></tr></thead><tbody>
  <tr><td><b>Đúng đề & đủ đầu ra</b></td><td>Thiếu sản phẩm hoặc sai ràng buộc định lượng</td><td>Đủ mọi đầu ra, đúng mọi giới hạn</td></tr>
  <tr><td><b>Chất lượng chuyên môn L&D</b></td><td>Sai phương pháp (Bloom, Kirkpatrick, 70-20-10...)</td><td>Đúng phương pháp, dùng được ngay</td></tr>
  <tr><td><b>Bối cảnh thật</b></td><td>Chung chung, đọc như output AI thô</td><td>Gắn chặt dữ liệu, con người, văn hoá công ty</td></tr>
  <tr><td><b>Phối hợp & kiểm soát AI</b></td><td>Không AI Log, không bắt được lỗi</td><td>AI Log rõ, ≥ 2 lỗi bắt được, có cross-check khi đề yêu cầu</td></tr></tbody></table></div>
  <p class="hint">Tự động từ chối nếu thiếu AI Log hoặc tiêu chí Bối cảnh thật chỉ được 1 điểm.</p></div>`;
}
function reviewBox(sub, status) {
  const rv = sub.review || {}, cr = rv.coach, sc = cr?.scores || rv.scores;
  const total = sc ? sc.reduce((a, b) => a + b, 0) : null, names = ['Đúng đề & đủ đầu ra', 'Chất lượng chuyên môn', 'Bối cảnh thật', 'Phối hợp & kiểm soát AI'];
  const st = status || sub.status;
  return `<div class="res ${st}"><p class="sm mut" style="margin:0">Lần nộp ${sub.attempts} · ${fmt(sub.submittedAt)}</p>
  <div style="display:flex;gap:16px;align-items:end;margin:8px 0 12px"><span class="big">${total ?? '–'}<span class="sm mut">/16</span></span><b>${esc(ST[st] || '')}</b></div>
  ${sub.why ? `<p class="sm">${esc(sub.why)}</p>` : ''}
  ${sc ? `<div class="score">${sc.map((s, i) => `<span>${names[i]}</span><b>${s}/4</b><div class="bar"><i style="width:${s * 25}%"></i></div>${!cr && rv.reasons?.[i] ? `<span class="hint" style="grid-column:1/-1;margin:-4px 0 8px">${esc(rv.reasons[i])}</span>` : ''}`).join('')}</div>` : ''}
  ${cr?.feedback ? `<p><b>Coach:</b> ${esc(cr.feedback)}</p>` : ''}
  ${rv.strengths ? `<p class="sm"><b>Điểm mạnh:</b> ${esc(rv.strengths)}</p>` : ''}
  ${rv.fixes?.length ? `<p class="sm" style="margin-bottom:4px"><b>Cần sửa:</b></p><ul class="rules sm">${rv.fixes.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}</div>`;
}
function chatPanel(d) {
  const c = M.chats[d], turns = c.msgs.filter((m) => m.r === 'u').length, k = 'chat' + d;
  const over = (c.mins && c.start && Date.now() > c.start + c.mins * 6e4) || turns >= c.turns;
  const lim = c.mins ? (c.start ? `Còn ${T(c.start + c.mins * 6e4)}` : `Phiên ${c.mins} phút, tính từ tin nhắn đầu`) : `Lượt: ${turns}/${c.turns}`;
  return `<div class="panel"><h3>Phòng chat: ${esc(c.name)}</h3><p class="sm mut">${lim}${d === 10 && c.approved ? ' · <b style="color:var(--ok)">Đã được phê duyệt</b>' : ''}</p>
  <div class="chat" id="chatbox${d}">${c.msgs.length ? c.msgs.map((m) => `<div class="msg ${m.r}"><small>${m.r === 'u' ? 'Bạn' : esc(c.name)}</small>${esc(m.t)}</div>`).join('') : `<p class="sm mut">${d === 2 ? 'Mở đầu bằng lời chào và mục đích buổi phỏng vấn. Hỏi càng cụ thể, bạn càng lấy được nhiều thông tin.' : 'Trình bày tóm tắt thiết kế Ngày 1–9 để bắt đầu phiên họp. Điều kiện mới sẽ lộ ở lượt trả lời đầu.'}</p>`}
  ${busy[k] ? `<div class="msg u"><small>Bạn</small>${esc(busy[k])}</div><p class="sm mut">Đang trả lời...</p>` : ''}</div>
  ${over ? `<p class="sm"><b>Phiên đã kết thúc.</b> Transcript sẽ được đính kèm khi bạn nộp bài.</p>` : `<div class="crow"><textarea id="${k}" placeholder="Nhập câu hỏi hoặc lời trình bày"></textarea><button class="btn" data-act="chat" data-d="${d}" ${busy[k] ? 'disabled' : ''}>Gửi</button></div>`}
  ${msg[k] ? `<p class="err">${esc(msg[k])}</p>` : ''}
  ${c.msgs.length ? `<p style="margin-top:12px"><button class="btn ghost" data-act="chatreset" data-d="${d}">Bắt đầu phiên mới</button></p>` : ''}</div>`;
}
function dayView(d) {
  const p = M.days[d - 1], s = p.s, c = p.c;
  if (!p.open) return `<section class="band g"><div class="wrap"><div class="panel"><h2>Ngày ${d} chưa mở</h2><p class="mut">${p.boss ? 'Đây là ngày Boss. Đề chỉ lộ khi bạn tới nơi.' : 'Nội dung ngày chưa mở được ẩn.'}</p><a class="btn ghost" href="#hanh-trinh">Về hành trình</a></div></div></section>`;
  const sub = M.subs[d], id = (k) => `f${d}-${k}`;
  const canSubmit = ['open', 'rejected'].includes(p.st) && !(p.boss && (s.attempts || 0) >= 3) && !busy[d];
  const form = canSubmit ? `<form id="fSub" data-d="${d}" class="panel"><h3>${s.attempts ? 'Nộp lại' : 'Nộp bài'}${p.boss ? ` · lần ${(s.attempts || 0) + 1}/3` : ''}</h3>
    <label for="${id('content')}">Sản phẩm (dán nội dung hoặc tóm tắt đủ để chấm)</label><textarea id="${id('content')}" style="min-height:180px" maxlength="12000"></textarea>
    <label for="${id('link')}">Link sản phẩm (Drive, OneDrive, Forms, video)</label><input type="url" id="${id('link')}" placeholder="https://">
    <p class="hint">AI chấm không mở được link, nên hãy dán nội dung chính vào ô trên.</p>
    <label>AI Log: đã dùng công cụ nào</label><div class="chk">${['Claude', 'Copilot', 'Khác'].map((t) => `<label><input type="checkbox" id="${id('t-' + t)}" value="${t}">${t}</label>`).join('')}</div>
    <label for="${id('use')}">Dùng AI cho việc gì</label><textarea id="${id('use')}" style="min-height:70px"></textarea>
    <label for="${id('edit')}">Bạn đã sửa gì trong output của AI</label><textarea id="${id('edit')}" style="min-height:70px"></textarea>
    ${c.cx ? `<label for="${id('cross')}">Cross-check 2 AI: hai bên khác nhau ở đâu, bạn chọn gì</label><textarea id="${id('cross')}" style="min-height:70px"></textarea>` : ''}
    <label for="${id('e1')}">Lỗi AI thứ nhất bạn bắt được và cách sửa</label><textarea id="${id('e1')}" style="min-height:60px" placeholder="Bịa số liệu, sai phương pháp, chung chung, lệch văn hoá..."></textarea>
    <label for="${id('e2')}">Lỗi AI thứ hai</label><textarea id="${id('e2')}" style="min-height:60px"></textarea>
    ${M.chats[d] ? `<p class="hint">Transcript phòng chat (${M.chats[d].msgs.length} tin) sẽ được đính kèm.</p>` : ''}
    ${msg[d] ? `<p class="err">${esc(msg[d])}</p>` : ''}
    <p style="margin-top:16px"><button class="btn" type="submit">Nộp để chấm</button> <span class="sm mut">Hạn: ${fmt(p.due)} (${T(p.due, 'còn ')})</span></p>
    ${!p.boss && M.learner.extLeft > 0 ? `<p><button class="btn ghost" type="button" data-act="ext" data-d="${d}">Dùng thẻ Gia hạn 24h (còn ${M.learner.extLeft})</button></p>` : ''}</form>` : '';
  const wait = busy[d] ? `<div class="panel"><h3>Đang chấm bài...</h3><p class="mut sm">AI đang đọc bài theo rubric. Thường mất dưới một phút, đừng đóng trang.</p></div>` : '';
  const after = sub ? `<div class="panel"><h3>Kết quả gần nhất</h3>${reviewBox(sub, s.status)}
    ${p.st === 'rejected' && !sub.appeal ? `<form id="fAp" data-d="${d}" style="margin-top:14px"><label for="${id('ap')}">Không đồng ý kết quả? Gửi khiếu nại cho coach</label><textarea id="${id('ap')}" style="min-height:60px"></textarea><p style="margin-top:8px"><button class="btn ghost" type="submit">Gửi khiếu nại</button></p></form>` : ''}
    ${p.boss && p.st === 'rejected' && (s.attempts || 0) >= 3 ? `<p style="margin-top:14px"><b>Đã trượt cả 3 lần.</b> Dùng vé cứu trợ: 15 phút coach 1-1, mở khoá ngày kế tiếp với 0 XP cho Boss này. Bạn vẫn hoàn thành challenge nhưng không nhận Forged Master.</p><button class="btn" data-act="rescue" data-d="${d}">Dùng vé cứu trợ</button>` : ''}</div>` : '';
  return `<section class="band g"><div class="wrap"><p class="sm"><a href="#hanh-trinh">← Hành trình</a></p><div class="grid2"><div>
    <div class="panel"><p class="sm mut">Ngày ${d} · ${WEEKS[Math.floor((d - 1) / 7)].join(': ')}</p><h2>${esc(c.t)}</h2><p>${esc(c.x)}</p>
    <div class="facts"><div><span>Sản phẩm nộp</span><b>${esc(c.o)}</b></div><div><span>AI chính</span><b>${esc(c.ai)}</b></div><div><span>Cấp · XP</span><b>${LV[p.lv].n} · ${p.boss ? '100 / 70 / 40' : LV[p.lv].xp}</b></div><div><span>Trạng thái</span><b>${esc(ST[p.st])}</b></div></div>
    <p><b>Tiêu chí đạt riêng:</b> ${esc(c.r)}</p>${c.real ? '<p class="sm"><b>Bài có người thật:</b> bắt buộc phản hồi từ người thật, không dùng AI đóng vai.</p>' : ''}
    ${safeUrl(c.link) ? `<p><a class="btn ghost" href="${esc(safeUrl(c.link))}" target="_blank" rel="noopener">Tài liệu của coach cho ngày này</a></p>` : ''}</div>
    ${c.p ? `<div class="panel"><h3>Prompt mẫu</h3><p class="sm mut">Chỉ Ngày 1–3 có prompt mẫu. Từ Ngày 4 bạn tự thiết kế prompt.</p><div class="prompt">${esc(c.p)}</div></div>` : ''}
    ${M.chats[d] && ['open', 'rejected'].includes(p.st) ? chatPanel(d) : ''}
    ${p.boss ? `<div class="panel"><h3>Luật ngày Boss</h3><ul class="rules sm"><li>Cửa sổ 48 giờ, tối đa 3 lần nộp, coach duyệt cuối 100% bài.</li><li>XP: lần đầu 100, lần 2 là 70, lần 3 là 40. Không dùng thẻ gia hạn.</li><li>Đạt lần đầu nhận huy hiệu Boss Slayer trên bảng xếp hạng.</li></ul></div>` : ''}
    ${rubricBlock(p.lv)}</div>
    <div class="sticky">${wait}${form}${after}</div></div></div></section>`;
}
function boardView() {
  if (!LB) { api('leaderboard').then((j) => { LB = j.rows; render(); }).catch(() => {}); return `<section class="band g"><div class="wrap"><p class="mut">Đang tải bảng xếp hạng...</p></div></section>`; }
  const slay = LB.filter((r) => r.bossFirst > 0);
  return `<section class="band g"><div class="wrap grid2"><div class="panel"><h2>Bảng xếp hạng XP</h2>${LB.length ? `<div class="scroll"><table><thead><tr><th>#</th><th>Học viên</th><th class="num">Ngày đạt</th><th class="num">Streak</th><th class="num">XP</th></tr></thead><tbody>${LB.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}<div class="hint">${esc(r.role || '')}</div></td><td class="num">${r.fin}/21</td><td class="num">${r.streak}</td><td class="num">${r.xp}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">Chưa có học viên ghi danh.</p>'}</div>
  <div class="panel"><h2>Boss Slayers</h2><p class="sm mut">Người vượt Boss ngay lần nộp đầu.</p>${slay.length ? `<ul class="feed">${slay.map((r) => `<li><b>${esc(r.name)}</b> · ${r.bossFirst} Boss</li>`).join('')}</ul>` : '<p class="mut sm">Chưa ai hạ Boss ở lần đầu. Boss 1 ở Ngày 10.</p>'}</div></div></section>`;
}
function rulesView() {
  return `<section class="band g"><div class="wrap grid2"><div>${rulesShort()}<div class="panel"><h3>Điểm XP</h3><div class="scroll"><table><tbody>
  <tr><td>Đạt bài Đồng / Bạc / Vàng</td><td class="num">10 / 20 / 30</td></tr><tr><td>Đạt Boss lần nộp 1 / 2 / 3</td><td class="num">100 / 70 / 40</td></tr><tr><td>Nộp đạt trong 12 giờ đầu</td><td class="num">+5</td></tr><tr><td>Mỗi 7 ngày streak liên tục</td><td class="num">+20</td></tr><tr><td>Được chọn "Bài mẫu của ngày"</td><td class="num">+15</td></tr></tbody></table></div><p class="hint">Tối đa 630 XP từ bài nộp, chưa tính thưởng.</p></div></div>
  <div><div class="panel"><h3>Thang độ khó</h3><div class="scroll"><table><thead><tr><th>Cấp</th><th class="num">Số ngày</th><th class="num">Ngưỡng /16</th></tr></thead><tbody>${['dong', 'bac', 'vang', 'boss'].map((k) => `<tr><td>${chip(k)}</td><td class="num">${LVCOUNT[k]}</td><td class="num">≥ ${LV[k].th}${k === 'boss' ? ', không tiêu chí < 3' : ''}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="panel"><h3>Ngày Boss</h3><ul class="rules sm"><li>Ngày 10 và Ngày 20, cửa sổ 48 giờ, tối đa 3 lần nộp, coach duyệt cuối.</li><li>Trượt cả 3 lần: dùng 1 vé cứu trợ (15 phút coach 1-1), mở khoá ngày kế tiếp với 0 XP cho Boss đó.</li><li>Dùng vé cứu trợ vẫn hoàn thành challenge nhưng không nhận Forged Master.</li></ul></div>
  <div class="panel"><h3>Khi nào coach chấm</h3><ul class="rules sm"><li>Tổng điểm cách ngưỡng đúng 1 điểm.</li><li>AI chấm không chắc chắn, hoặc bạn khiếu nại.</li><li>Nghi chép bài hoặc output AI thô.</li><li>Mọi bài Boss.</li></ul></div></div></div></section>`;
}
let CT = null;
function contentView() {
  if (!M?.coach) return `<section class="band g"><div class="wrap"><div class="panel"><h2>Nội dung 21 ngày</h2><p class="mut">Chỉ email coach mới xem được.</p></div></div></section>`;
  if (!CT) { api('content').then((j) => { CT = j.days; render(); }).catch((e) => { CT = []; msg.ct = e.message; render(); }); return `<section class="band g"><div class="wrap"><p class="mut">Đang tải nội dung...</p></div></section>`; }
  return `<section class="band g"><div class="wrap"><div class="panel"><h2>Nội dung 21 ngày (xem với quyền coach)</h2><p class="sm mut">Toàn bộ đề bài, kể cả các ngày học viên chưa mở. <a href="#coach">Về khu vực coach</a></p>${msg.ct ? `<p class="err">${esc(msg.ct)}</p>` : ''}</div>
  ${CT.map((c) => `<details class="panel"><summary><b>Ngày ${c.d} · ${esc(c.t)}</b> ${chip(c.lv)}</summary>
  <p style="margin-top:10px">${esc(c.x)}</p>
  <div class="facts"><div><span>Sản phẩm nộp</span><b>${esc(c.o)}</b></div><div><span>AI chính</span><b>${esc(c.ai)}</b></div><div><span>Cấp</span><b>${LV[c.lv].n}</b></div></div>
  <p><b>Tiêu chí đạt riêng:</b> ${esc(c.r)}</p>${c.real ? '<p class="sm">Bài có người thật.</p>' : ''}${c.cx ? '<p class="sm">Bài cross-check 2 AI.</p>' : ''}
  ${c.p ? `<h3>Prompt mẫu</h3><div class="prompt">${esc(c.p)}</div>` : ''}</details>`).join('')}</div></section>`;
}
function coachView() {
  if (!M?.coach) return `<section class="band g"><div class="wrap"><div class="panel"><h2>Khu vực coach</h2><p class="mut">Chỉ email coach mới vào được.</p></div></div></section>`;
  if (!CO) { loadCoach(); return `<section class="band g"><div class="wrap"><p class="mut">Đang tải hàng chờ...</p></div></section>`; }
  const { queue: q, learners: all, config: cfg } = CO;
  let rvHtml = '';
  if (RV) {
    const sub = RV.sub, k = `rv-${RV.id}-${RV.d}`, sc = sub.review?.scores || [2, 2, 2, 2];
    rvHtml = `<div class="panel"><p class="sm mut">${esc(RV.name)} · Ngày ${RV.d} · ${esc(RV.title)}</p><h3>Duyệt bài</h3>
    ${sub.appeal ? `<p><b>Khiếu nại:</b> ${esc(sub.appeal)}</p>` : ''}
    <label>Sản phẩm</label><div class="box">${esc(sub.content || '(trống)')}</div>
    ${safeUrl(sub.link) ? `<p class="sm"><a href="${esc(safeUrl(sub.link))}" target="_blank" rel="noopener">Mở link sản phẩm</a></p>` : sub.link ? `<p class="sm">Link: ${esc(sub.link)}</p>` : ''}
    ${sub.transcript ? `<label>Transcript bot${RV.d === 10 ? (sub.botApproved ? ' (bot đã phê duyệt)' : ' (bot chưa phê duyệt)') : ''}</label><div class="box">${esc(sub.transcript)}</div>` : ''}
    <label>AI Log</label><div class="box">Công cụ: ${esc(sub.tools?.join(', '))}\nDùng cho: ${esc(sub.aiUse)}\nĐã sửa: ${esc(sub.aiEdit)}${sub.cross ? '\nCross-check: ' + esc(sub.cross) : ''}\nLỗi 1: ${esc(sub.errors?.[0])}\nLỗi 2: ${esc(sub.errors?.[1])}</div>
    <label>AI chấm sơ bộ</label>${sub.review?.scores ? reviewBox(sub, 'coach') : '<p class="sm mut">Không có điểm AI.</p>'}
    <form id="fRv"><div class="facts">${['Đúng đề', 'Chuyên môn', 'Bối cảnh', 'Kiểm soát AI'].map((n, i) => `<div><label for="${k}-s${i}" style="margin:0 0 4px">${n}</label><input type="number" min="1" max="4" id="${k}-s${i}" value="${sc[i]}"></div>`).join('')}</div>
    <label for="${k}-fb">Phản hồi cho học viên</label><textarea id="${k}-fb"></textarea>
    <div class="chk" style="margin-top:12px"><label><input type="checkbox" id="${k}-ft">Chọn làm "Bài mẫu của ngày" (+15 XP)</label></div>
    ${msg.rv ? `<p class="err">${esc(msg.rv)}</p>` : ''}
    <p style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn ok" type="submit" data-v="passed">Duyệt Đạt</button><button class="btn bad" type="submit" data-v="rejected">Chưa đạt</button><button class="btn ghost" type="button" data-act="rvclose">Đóng</button></p></form></div>`;
  }
  return `<section class="band g"><div class="wrap grid2"><div>
  <div class="panel"><h2>Nội dung khoá</h2><p><a class="btn ghost" href="#noi-dung">Xem nội dung 21 ngày</a></p></div>
  <div class="panel"><h2>Hàng chờ coach (${q.length})</h2>${q.length ? q.map((x) => `<div class="qi"><div><b>${esc(x.name)}</b> · Ngày ${x.d} ${chip(x.lv)}<div class="hint">Nộp ${fmt(x.s.submittedAt)} · lần ${x.s.attempts}${x.s.total ? ' · AI ' + x.s.total + '/16' : ''}</div></div><button class="btn ghost" data-act="rvopen" data-id="${esc(x.id)}" data-d="${x.d}">Mở</button></div>`).join('') : '<p class="mut sm">Không có bài nào chờ duyệt.</p>'}</div>
  ${rvHtml}
  <div class="panel"><h3>Học viên (${all.length})</h3>${all.length ? `<div class="scroll"><table><thead><tr><th>Học viên</th><th>Đang ở</th><th class="num">Đạt</th><th class="num">XP</th></tr></thead><tbody>${all.map((r) => `<tr><td>${esc(r.name)}<div class="hint">${esc(r.program)} · ${esc(r.company)}</div></td><td>${r.cur ? 'Ngày ' + r.cur.d + ' · ' + esc(ST[r.cur.st]) : '–'}</td><td class="num">${r.fin}/21</td><td class="num">${r.xp}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mut sm">Chưa có ai ghi danh.</p>'}</div></div>
  <div><form id="fCfg" class="panel"><h3>Cấu hình khoá</h3>
  <label for="cfg-name">Tên khoá</label><input type="text" id="cfg-name" value="${esc(cfg.name || '')}" data-fresh="1">
  <label for="cfg-gap">Số giờ giữa hai ngày</label><input type="number" min="0" max="72" id="cfg-gap" value="${esc(cfg.gapH)}" data-fresh="1"><p class="hint">Mặc định 24. Đặt 0 khi chạy thử để mở bài ngay sau khi Đạt.</p>
  <label for="cfg-links">Tài liệu theo ngày (mỗi dòng: số ngày, dấu cách, link https)</label><textarea id="cfg-links" data-fresh="1" placeholder="2 https://...&#10;20 https://... (bộ dữ liệu Boss 2)">${esc(Object.entries(cfg.links || {}).map(([d, u]) => d + ' ' + u).join('\n'))}</textarea>
  ${msg.cfg ? `<p class="sm">${esc(msg.cfg)}</p>` : ''}<p style="margin-top:14px"><button class="btn" type="submit">Lưu cấu hình</button></p></form>
  <div class="panel"><h3>Boss 1 · tổ hợp điều kiện</h3><p class="sm mut">Mỗi học viên nhận một tổ hợp cố định theo tài khoản: phòng ban phản đối, lý do và một ràng buộc thêm, trên nền cắt 40% ngân sách và rút 8 tuần còn 3 tuần. Brief này chỉ nằm trên máy chủ.</p></div></div></div></section>`;
}
const route = () => (location.hash || '#hanh-trinh').slice(1);
function view() {
  if (state === 'loading') return `<section class="band g"><div class="wrap"><p class="mut">Đang mở lò...</p></div></section>`;
  if (state === 'error') return `<section class="band g"><div class="wrap"><div class="panel"><h2>Chưa kết nối được máy chủ</h2><p class="mut">${esc(msg.boot)}</p><button class="btn" data-act="reload">Thử lại</button></div></div></section>`;
  const r = route();
  if (r === 'luat') return rulesView();
  if (!M?.auth) return loginView();
  if (r === 'coach') return coachView();
  if (r === 'noi-dung') return contentView();
  if (r === 'xep-hang') return boardView();
  if (r === 'kho-loi') return `<section class="band g"><div class="wrap grid2"><div>${feedList(200)}</div><div>${M.learner ? checkinForm() : rulesShort()}</div></div></section>`;
  if (!M.learner) return onboardView();
  const m = /^ngay-(\d+)$/.exec(r);
  if (m && +m[1] >= 1 && +m[1] <= 21) return dayView(+m[1]);
  return homeView();
}
function render() {
  const app = $('#app'), act = document.activeElement, aid = act?.id, s0 = act?.selectionStart, s1 = act?.selectionEnd;
  $('#hero').innerHTML = heroView();
  app.innerHTML = (M?.demo && M?.learner ? `<div class="g"><div class="wrap"><p class="note" style="border:0;margin-top:12px"><b>Chế độ demo:</b> chưa kết nối Claude API, nên AI chấm cho điểm mặc định 12/16 và bot trả lời mẫu.</p></div></div>` : '') + view();
  app.querySelectorAll('input[id],textarea[id],select[id]').forEach((e) => { if (e.dataset.fresh || !(e.id in drafts)) return; if (e.type === 'checkbox') e.checked = !!drafts[e.id]; else e.value = drafts[e.id]; });
  if (aid) { const e = document.getElementById(aid); if (e && e !== document.body) { e.focus(); try { e.setSelectionRange(s0, s1); } catch {} } }
  const r = route();
  document.querySelectorAll('#nav a.t').forEach((a) => a.classList.toggle('on', a.dataset.r === r || (a.dataset.r === 'hanh-trinh' && r.startsWith('ngay-'))));
  $('#navCoach').hidden = !M?.coach;
  $('#navOut').hidden = !M?.auth;
  const box = document.querySelector('.chat'); if (box) box.scrollTop = box.scrollHeight;
}
function tick() { let re = false; document.querySelectorAll('[data-until]').forEach((e) => { const ms = +e.dataset.until - Date.now(); e.textContent = e.dataset.pre + left(ms); if (ms <= 0 && e.dataset.pre === 'Mở sau ') re = true; }); if (re) refresh(); }

/* ---------- data ---------- */
async function refresh() {
  try { M = await api('me'); state = 'ready'; } catch (e) { msg.boot = e.message; state = 'error'; }
  render();
}
async function loadCheckins() { try { CK = (await api('checkins')).items; render(); } catch { CK = []; } }
async function loadCoach() { try { CO = await api('coach'); render(); } catch (e) { CO = { queue: [], learners: [], config: { name: '', gapH: 24, links: {} } }; msg.cfg = e.message; render(); } }
const v = (id) => (document.getElementById(id)?.value || '').trim();
function clearDrafts(pre) { for (const k in drafts) if (k.startsWith(pre)) delete drafts[k]; ls.set(DRK, drafts); }

/* ---------- actions ---------- */
async function submitDay(d) {
  const f = (k) => v(`f${d}-${k}`);
  const body = { d, content: f('content'), link: f('link'), tools: ['Claude', 'Copilot', 'Khác'].filter((t) => document.getElementById(`f${d}-t-${t}`)?.checked), aiUse: f('use'), aiEdit: f('edit'), cross: f('cross'), e1: f('e1'), e2: f('e2') };
  msg[d] = ''; busy[d] = true; render();
  try { await api('submit', body); clearDrafts(`f${d}-`); LB = null; } catch (e) { msg[d] = e.message; }
  busy[d] = false; await refresh();
}
async function chatSend(d) {
  const k = 'chat' + d, text = v(k);
  if (!text || busy[k]) return;
  busy[k] = text; msg[k] = ''; delete drafts[k]; ls.set(DRK, drafts); render();
  try { await api('chat', { d, text }); } catch (e) { msg[k] = e.message; drafts[k] = text; }
  busy[k] = false; await refresh();
}
async function act(name, body, after) { try { await api(name, body); if (after) after(); } catch (e) { alert(e.message); } await refresh(); }

function bind() {
  document.addEventListener('input', (e) => { const t = e.target; if (!t.id || t.dataset.fresh) return; drafts[t.id] = t.type === 'checkbox' ? t.checked : t.value; ls.set(DRK, drafts); });
  document.addEventListener('keydown', (e) => { const t = e.target; if (/^chat\d+$/.test(t.id || '') && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); chatSend(+t.id.slice(4)); } });
  document.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    if (f.id === 'fLogin') {
      const email = v('lg-email').trim().toLowerCase(), pw = document.getElementById('lg-pw')?.value || '';
      if (!/^\S+@\S+\.\S+$/.test(email)) { msg.login = 'Email chưa đúng.'; return render(); }
      if (pw.length < 8) { msg.login = 'Mật khẩu cần ít nhất 8 ký tự.'; return render(); }
      if (msg.mode === 'reg') {
        if (pw !== document.getElementById('lg-pw2')?.value) { msg.login = 'Hai mật khẩu chưa khớp.'; return render(); }
        const { data, error } = await sb.auth.signUp({ email, password: pw });
        if (error) msg.login = /registered|exists/i.test(error.message) ? 'Email này đã có tài khoản. Bấm "Tôi đã có tài khoản" để đăng nhập.' : 'Chưa tạo được tài khoản: ' + error.message;
        else if (!data.session) msg.login = data.user?.identities?.length === 0 ? 'Email này đã có tài khoản. Bấm "Tôi đã có tài khoản", hoặc dùng link email nếu chưa đặt mật khẩu.' : 'Tài khoản cần xác nhận qua email. Báo coach tắt bước xác nhận email.';
        else { msg.login = ''; msg.mode = ''; return refresh(); }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: pw });
        if (error) msg.login = /invalid/i.test(error.message) ? 'Sai email hoặc mật khẩu. Nếu chưa có tài khoản, bấm "Tạo mới".' : 'Chưa đăng nhập được: ' + error.message;
        else { msg.login = ''; return refresh(); }
      }
      render();
    } else if (f.id === 'fPw') {
      const pw = document.getElementById('pw-new')?.value || '';
      if (pw.length < 8) { msg.pw = 'Mật khẩu cần ít nhất 8 ký tự.'; return render(); }
      const { error } = await sb.auth.updateUser({ password: pw });
      msg.pw = error ? 'Chưa lưu được: ' + error.message : 'Đã lưu. Lần sau đăng nhập bằng email và mật khẩu này.';
      render();
    } else if (f.id === 'fOn') {
      try { await api('onboard', { name: v('on-name'), company: v('on-company'), role: v('on-role'), program: v('on-program'), audience: v('on-audience') }); clearDrafts('on-'); location.hash = '#ngay-1'; } catch (x) { msg.on = x.message; }
      await refresh();
    } else if (f.id === 'fSub') submitDay(+f.dataset.d);
    else if (f.id === 'fAp') { const d = +f.dataset.d; await act('appeal', { d, text: v(`f${d}-ap`) }, () => clearDrafts(`f${d}-ap`)); }
    else if (f.id === 'fCk') {
      try { await api('checkin', { type: v('ck-type'), text: v('ck-text') }); clearDrafts('ck-text'); document.getElementById('ck-text').value = ''; msg.ck = ''; CK = null; } catch (x) { msg.ck = x.message; }
      render();
    } else if (f.id === 'fCfg') {
      try { await api('config', { name: v('cfg-name'), gapH: v('cfg-gap'), links: v('cfg-links') }); msg.cfg = 'Đã lưu.'; CO = null; } catch (x) { msg.cfg = x.message; }
      render();
    } else if (f.id === 'fRv') {
      const k = `rv-${RV.id}-${RV.d}`;
      try {
        await api('review', { id: RV.id, d: RV.d, verdict: e.submitter?.dataset.v || 'rejected', scores: [0, 1, 2, 3].map((i) => +v(`${k}-s${i}`)), feedback: v(k + '-fb'), featured: !!document.getElementById(k + '-ft')?.checked });
        clearDrafts(k); RV = null; CO = null; LB = null; msg.rv = '';
      } catch (x) { msg.rv = x.message; }
      render();
    }
  });
  document.addEventListener('click', async (e) => {
    if (e.target.id === 'navOut') { e.preventDefault(); await sb.auth.signOut(); M = null; location.hash = ''; return refresh(); }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, d = +b.dataset.d;
    if (a === 'chat') chatSend(d);
    else if (a === 'chatreset') act('chatreset', { d });
    else if (a === 'ext') act('ext', { d });
    else if (a === 'rescue') act('rescue', { d });
    else if (a === 'reload') refresh();
    else if (a === 'lgmode') { msg.mode = msg.mode === 'reg' ? '' : 'reg'; msg.login = ''; render(); }
    else if (a === 'lglink') {
      e.preventDefault();
      const email = (document.getElementById('lg-email')?.value || '').trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) { msg.login = 'Nhập email trước rồi bấm gửi link.'; return render(); }
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + '/auth/callback', shouldCreateUser: false } });
      if (error) msg.login = /rate limit/i.test(error.message) ? 'Hệ thống email đang quá tải, thử lại sau 1 giờ hoặc nhờ coach đặt lại.' : 'Chưa gửi được link: ' + error.message; else { msg.email = email; msg.sent = true; }
      render();
    }
    else if (a === 'rvopen') {
      try { const j = await api(`coachsub?id=${encodeURIComponent(b.dataset.id)}&d=${d}`); RV = { id: b.dataset.id, d, ...j }; render(); document.getElementById('fRv')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (x) { alert(x.message); }
    } else if (a === 'rvclose') { RV = null; render(); }
  });
  addEventListener('hashchange', () => { if (route() === 'xep-hang') LB = null; if (route() === 'kho-loi') CK = null; if (route() === 'coach') CO = null; render(); scrollTo(0, 0); });
  setInterval(tick, 30000);
}

export function start() {
  try { sb = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY); }
  catch { sb = null; }
  bind();
  if (!sb) { state = 'error'; msg.boot = 'Trang chưa được cấu hình Supabase (thiếu biến môi trường). Quản trị viên cần thêm biến trên Vercel rồi Redeploy.'; render(); return; }
  if (new URLSearchParams(location.search).get('login') === 'failed') msg.login = 'Link đăng nhập đã hết hạn hoặc đã dùng. Hãy gửi link mới.';
  render();
  refresh();
}
