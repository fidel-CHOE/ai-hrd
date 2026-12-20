/* 배움결 메일함 — 학습자: 나에게 온 메일(전체 · 우리 팀 · 나)을 실제 메일처럼 받은편지함에서 엽니다. 처음 연 시각이 남습니다.
 * 강사: 메일 쓰기 · 고치기 · 지우기(날짜·시각 예약) / 운영진·강사: 메일 목록 · 열람 현황
 * 서버 = 팀 랩업 Apps Script(mail · mailRead · mailAll · mailSave · mailDelete).
 * 주소 뒤에 ?demo=1 을 붙이거나 서버가 아직 메일함을 모르면, 이 브라우저 안 미리보기(연습 모드)로 엽니다. */
const API = new URLSearchParams(location.search).has('demo') ? '' :
  'https://script.google.com/macros/s/AKfycbyrxVyzISqUUpjY7_qi-2BydIHM7CITsTpDh6emj7_KZqivRij13xhCACehnlScAtS0DA/exec';

const $ = id => document.getElementById(id), esc = BG.esc;
const WK = '일월화수목금토';
const kstNow = () => new Date(Date.now() + 9 * 3600e3);
const kst = () => kstNow().toISOString().slice(0, 10);
const at = (d, t) => new Date(d + 'T' + (t || '00:00') + ':00+09:00').getTime();
const wk = d => WK[new Date(d + 'T12:00:00+09:00').getUTCDay()];
const md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
const ampm = t => { const [h, m] = t.split(':').map(Number); return (h < 12 ? '오전 ' : '오후 ') + ((h % 12) || 12) + ':' + String(m).padStart(2, '0'); };
const S = { sel: '', tab: 'list', edit: null, pv: '', demoNote: false };

/* 보낸 사람 미리 넣기(강사 메일 쓰기). 주소는 모두 교육용 가상 주소입니다 */
const SENDERS = [
  ['서지우 선임', 'jiwoo.seo@baeumgyeol.co.kr'], ['과정개발팀장', 'devlead@baeumgyeol.co.kr'], ['한지원 대표', 'jwhan@baeumgyeol.co.kr'],
  ['강태호 팀장 (사업개발팀)', 'th.kang@baeumgyeol.co.kr'], ['조은비 매니저 (운영지원팀)', 'eb.jo@baeumgyeol.co.kr'],
  ['박성근 대표 (한결생활)', 'sgpark@hangyeol.co.kr'], ['정도윤 원장 (코드스텝 아카데미)', 'dy.jung@codestep.kr'],
  ['김현주 사무국장 (푸른내일청소년재단)', 'hjkim@bluetomorrow.or.kr'], ['오정훈 운영본부장 (브루앤코)', 'jh.oh@brewandco.kr']
];
const COLORS = ['#1E2761', '#F96167', '#2a8a8a', '#a8642a', '#5B76C8', '#7a4fb0', '#3d7a3d'];
const color = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
const av = (name, cls) => `<span class="av ${cls || ''}" style="background:${color(name)}" aria-hidden="true">${esc(String(name || '?').trim().charAt(0))}</span>`;

async function call(body) {
  body = Object.assign({ token: (BG.getLogin() || {}).token }, BG.testDate() ? { asDate: BG.testDate() } : {}, body);
  if (API && !S.demoNote) {
    const r = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })).json();
    if (r && r.relogin) BG.expired();
    if (!(r && !r.ok && /알 수 없는 요청/.test(r.error || ''))) return r;
    S.demoNote = true;   // 서버가 아직 메일함을 모름 → 미리보기로
  }
  return demo(body);
}

/* ---------- 본문 그리기: 빈 줄 = 문단, "> " 줄 = 전달·인용, **굵게**, https 링크 ---------- */
function inline(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
}
function paras(lines) {
  const out = []; let cur = [];
  const flush = () => { if (cur.length) out.push(cur); cur = []; };
  lines.forEach(l => { if (l.trim() === '') flush(); else cur.push(l); });
  flush();
  return out.map(p => {
    if (/^-{5,}.*-{5,}$/.test(p[0].trim())) return `<p class="fwd">${p.map(inline).join('<br>')}</p>`;
    return `<p>${p.map(inline).join('<br>')}</p>`;
  }).join('');
}
function renderBody(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n'), blocks = [];
  lines.forEach(l => {
    const q = /^>/.test(l), last = blocks[blocks.length - 1];
    const v = q ? l.replace(/^> ?/, '') : l;
    if (last && last.q === q) last.lines.push(v); else blocks.push({ q, lines: [v] });
  });
  return blocks.map(b => b.q ? `<blockquote>${renderBody(b.lines.join('\n'))}</blockquote>` : paras(b.lines)).join('');
}
const snippet = text => String(text || '').split('\n').filter(l => !/^>/.test(l) && l.trim() && !/^--$/.test(l.trim())).join(' ').replace(/\*\*/g, '').slice(0, 110);
const filesOf = v => Array.isArray(v) ? v : String(v || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => {
  const i = x.lastIndexOf('|'), url = (i > 0 ? x.slice(i + 1) : x).trim();
  return /^https:\/\//.test(url) ? { title: i > 0 ? x.slice(0, i).trim() : '첨부 파일', url } : null;
}).filter(Boolean);
function toLabel(to, me, team) {
  return String(to || '').split(/[,，;\n]/).map(x => x.trim()).filter(Boolean).map(x =>
    x === '전체' ? '과정개발팀 수습 전원' : x === me ? '나' : /^\d팀$/.test(x) ? x + (BG.CLIENTS[x] ? ` (${BG.CLIENTS[x]} 프로젝트)` : '') : x).join(', ');
}
const timeLabel = m => m.date === kst() ? ampm(m.time) : `${md(m.date)} (${wk(m.date)})`;
const fullTime = m => `${m.date.slice(0, 4)}년 ${md(m.date).replace('/', '월 ')}일 (${wk(m.date)}) ${ampm(m.time)}`;

/** 메일 한 통 읽기 화면 */
function readerHtml(m, opt) {
  opt = opt || {};
  const files = filesOf(m.files);
  return `${opt.back ? '<button class="ghost small back" data-back>← 받은편지함</button>' : ''}
    ${opt.note && m.note ? `<div class="note">📝 강사 메모 (학습자에게 안 보임): ${esc(m.note)}</div>` : ''}
    <h1>${esc(m.subject)}</h1>
    <div class="hd">${av(m.from)}
      <div class="nm">${esc(m.from || '(보낸 사람 없음)')} <small>&lt;${esc(m.fromAddr || '')}&gt;</small></div>
      <div class="dt">${esc(fullTime(m))}</div>
      <div class="to">받는 사람: ${esc(opt.toText || toLabel(m.to, opt.me, opt.team))}</div>
      ${m.cc ? `<div class="cc">참조: ${esc(m.cc)}</div>` : ''}
    </div>
    <div class="body">${renderBody(m.body)}</div>
    ${files.length ? `<div class="files">${files.map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener">📎 <b>${esc(f.title)}</b></a>`).join('')}</div>` : ''}`;
}

/* ---------- 연습 모드(미리보기): 이 브라우저 localStorage ---------- */
const DK = 'baeumgyeol-mail-demo';
function demo(b) {
  const db = JSON.parse(localStorage.getItem(DK) || 'null') || { mails: DEMO_MAILS, reads: [] }, put = () => localStorage.setItem(DK, JSON.stringify(db));
  const L = BG.getLogin(); if (!L) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
  const td = BG.testDate(), now = td ? at(td, '23:59') : Date.now();
  const forMe = m => String(m.to).split(/[,，;\n]/).map(x => x.trim()).some(x => x === '전체' || x === L.team || x.replace(/\s+/g, '') === L.name.replace(/\s+/g, ''));
  if (b.action === 'mail') {
    if (L.kind !== 'learner') return { ok: false, error: '학습자 계정으로 들어와야 쓸 수 있습니다.' };
    const read = {}; db.reads.filter(x => x.name === L.name).forEach(x => { read[x.id] = x.at; });
    const mine = db.mails.filter(forMe);
    const next = mine.filter(m => at(m.date, m.time) > now).sort((x, y) => at(x.date, x.time) - at(y.date, y.time))[0];
    return { ok: true, me: L.name, team: L.team, client: L.client, mails: mine.filter(m => at(m.date, m.time) <= now).sort((x, y) => at(y.date, y.time) - at(x.date, x.time))
      .map(m => Object.assign({}, m, { note: undefined, files: filesOf(m.files), read: read[m.id] || '' })), next: next ? next.date + ' ' + next.time : '' };
  }
  if (b.action === 'mailRead') {
    if (!db.reads.some(x => x.id === b.id && x.name === L.name)) { db.reads.push({ id: b.id, name: L.name, team: L.team, at: new Date().toISOString() }); put(); }
    return { ok: true, id: b.id };
  }
  if (b.action === 'mailAll') {
    const roster = {}; ['1팀', '2팀', '3팀', '4팀'].forEach(t => roster[t] = BG.demoMembers(t));
    return { ok: true, admin: L.kind === 'admin', roster, now: Date.now(), mails: db.mails.slice().sort((x, y) => at(x.date, x.time) - at(y.date, y.time)), reads: db.reads };
  }
  if (b.action === 'mailSave') {
    if (L.kind !== 'admin') return { ok: false, error: '메일은 강사 계정으로 씁니다.' };
    const m = Object.assign({}, b.mail); if (!m.id) m.id = 'M' + Date.now();
    const i = db.mails.findIndex(x => x.id === m.id); if (i >= 0) db.mails[i] = m; else db.mails.push(m); put(); return { ok: true, id: m.id };
  }
  if (b.action === 'mailDelete') {
    if (L.kind !== 'admin') return { ok: false, error: '메일은 강사 계정으로 지웁니다.' };
    db.mails = db.mails.filter(x => x.id !== b.id); put(); return { ok: true };
  }
  return { ok: false, error: '알 수 없는 요청입니다.' };
}
const demoBanner = () => S.demoNote || !API ? `<div class="box warm">🧪 <b>미리보기(연습 모드)</b> — 서버에 메일함이 아직 없어서 이 브라우저 안에서만 보여 줍니다. 읽음 표시·고친 메일은 다른 사람에게 보이지 않아요.</div>` : '';

/* ---------- 시작 ---------- */
async function start() {
  const L = BG.getLogin();
  if (!L) { $('out').innerHTML = '<div class="box">로그인하면 내 메일함이 열립니다.</div>'; return; }
  return L.kind === 'learner' ? inbox() : staff();
}
window.addEventListener('bg-login', start);

/* ---------- 학습자: 받은편지함 ---------- */
async function inbox(keep) {
  const r = await call({ action: 'mail' });
  if (!r.ok) { $('out').innerHTML = `<div class="msg err">${esc(r.error)}</div>`; return; }
  S.r = r;
  const unread = r.mails.filter(m => !m.read).length;
  document.title = (unread ? `(${unread}) ` : '') + '배움결 메일함';
  if (!r.mails.some(m => m.id === S.sel)) S.sel = '';
  const nextTxt = r.next ? `다음 메일은 ${md(r.next.slice(0, 10))} (${wk(r.next.slice(0, 10))}) ${ampm(r.next.slice(11))}에 옵니다.` : '';
  $('out').innerHTML = demoBanner() + `<div class="mbox ${S.sel && window.innerWidth <= 760 ? 'open' : ''}" id="mbox">
    <div class="lcol"><div class="lhead">받은편지함 ${unread ? `<span class="n">${unread}</span>` : ''}<span class="me">${esc(r.me)} · 과정개발팀 수습<br>${esc(r.team)}${r.client ? ' · ' + esc(r.client) : ''}</span></div>
      <div class="list" id="list">${r.mails.length ? r.mails.map(m => `<button class="item ${m.read ? '' : 'unread'} ${m.id === S.sel ? 'on' : ''}" data-id="${esc(m.id)}">
        ${av(m.from)}<span class="fr">${esc(m.from)}</span><span class="tm">${filesOf(m.files).length ? '📎 ' : ''}${esc(timeLabel(m))}</span>
        <span class="sj">${esc(m.subject)}</span><span class="sn">${esc(snippet(m.body))}</span></button>`).join('')
        : `<div class="rempty">아직 받은 메일이 없어요.<br>${esc(nextTxt)}</div>`}
        ${r.mails.length && nextTxt ? `<div class="empty" style="padding:12px 14px">${esc(nextTxt)}</div>` : ''}</div></div>
    <div class="reader" id="reader"></div></div>`;
  $('list').querySelectorAll('[data-id]').forEach(el => el.onclick = () => open(el.dataset.id));
  drawReader();
}
function drawReader() {
  const m = (S.r.mails || []).find(x => x.id === S.sel), el = $('reader');
  if (!el) return;
  el.innerHTML = m ? readerHtml(m, { back: true, me: S.r.me, team: S.r.team }) : `<div class="rempty">${S.r.mails.length ? (S.r.mails.some(x => !x.read) ? `📩 안 읽은 메일 ${S.r.mails.filter(x => !x.read).length}통<br>왼쪽에서 메일을 눌러 열어 보세요.` : '왼쪽에서 메일을 골라 주세요.') : ''}</div>`;
  const bk = el.querySelector('[data-back]'); if (bk) bk.onclick = () => { S.sel = ''; $('mbox').classList.remove('open'); window.scrollTo(0, 0); };
}
async function open(id) {
  S.sel = id;
  $('list').querySelectorAll('.item').forEach(el => el.classList.toggle('on', el.dataset.id === id));
  if (window.innerWidth <= 760) { $('mbox').classList.add('open'); window.scrollTo(0, 0); }
  $('reader').scrollTop = 0;
  drawReader();
  const m = S.r.mails.find(x => x.id === id);
  if (m && !m.read) {
    m.read = new Date().toISOString();
    const it = $('list').querySelector(`[data-id="${CSS.escape(id)}"]`); if (it) it.classList.remove('unread');
    const n = S.r.mails.filter(x => !x.read).length, badge = document.querySelector('.lhead .n');
    if (badge) { if (n) badge.textContent = n; else badge.remove(); }
    document.title = (n ? `(${n}) ` : '') + '배움결 메일함';
    call({ action: 'mailRead', id }).catch(() => {});
  }
}
/* 열어 둔 채로 있으면 2분마다 새 메일 확인 */
setInterval(() => { const L = BG.getLogin(); if (L && L.kind === 'learner' && S.r && !document.hidden) inbox(true); }, 120000);

/* ---------- 운영진·강사 ---------- */
async function staff(msg) {
  const r = await call({ action: 'mailAll' });
  if (!r.ok) { $('out').innerHTML = `<div class="msg err">${esc(r.error)}</div>`; return; }
  S.st = r;
  const tabs = [['list', '메일 목록'], ...(r.admin ? [['write', S.edit && S.edit.id ? '메일 고치기' : '새 메일 쓰기']] : []), ['reads', '열람 현황']];
  $('out').innerHTML = demoBanner() + `<h2 style="margin-top:6px">배움결 메일함 · 운영</h2>
    <p class="sub">학습자는 날짜·시각이 되면 자기 받은편지함에서 메일을 엽니다. 슬랙에는 "📩 새 메일 · ${location.origin}/mail/" 링크만 올리면 됩니다.${r.admin ? '' : ' 메일 쓰기·고치기는 강사 계정에서 합니다.'}</p>
    ${msg ? `<div class="msg ok">${esc(msg)}</div>` : ''}
    <div class="tabs">${tabs.map(([k, t]) => `<button class="${S.tab === k ? '' : 'ghost'}" data-tab="${k}">${t}</button>`).join('')}</div><div id="pane"></div>`;
  $('out').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; if (S.tab !== 'write') S.edit = null; staff(); });
  if (S.tab === 'write' && r.admin) write(); else if (S.tab === 'reads') reads(); else list();
}
const people = () => Object.keys(S.st.roster).flatMap(t => S.st.roster[t].map(n => ({ name: n, team: t })));
const targets = m => people().filter(p => String(m.to).split(/[,，;\n]/).map(x => x.trim()).some(x => x === '전체' || x === p.team || x.replace(/\s+/g, '') === p.name.replace(/\s+/g, '')));
const sent = m => at(m.date, m.time) <= Date.now();
function list() {
  const ms = S.st.mails, rd = S.st.reads;
  let h = ms.length ? `<div class="scroll"><table><tr><th>보내는 때</th><th>받는 사람</th><th>보낸 사람</th><th>제목</th><th>상태</th><th>열람</th><th></th></tr>` +
    ms.map(m => {
      const tg = targets(m), n = tg.filter(p => rd.some(x => x.id === m.id && x.name === p.name)).length;
      return `<tr><td style="white-space:nowrap">${md(m.date)} (${wk(m.date)}) ${esc(m.time)}</td><td>${esc(m.to)}</td><td>${esc(m.from)}</td><td>${esc(m.subject)}${filesOf(m.files).length ? ' 📎' : ''}</td>
        <td>${sent(m) ? '<span class="state sent">보냄</span>' : '<span class="state">예약</span>'}</td><td style="white-space:nowrap">${sent(m) ? `${n} / ${tg.length}` : '–'}</td>
        <td style="white-space:nowrap"><button class="ghost small" data-pv="${esc(m.id)}">보기</button>${S.st.admin ? ` <button class="ghost small" data-ed="${esc(m.id)}">고치기</button>` : ''}</td></tr>`;
    }).join('') + '</table></div>' : '<div class="box empty">아직 메일이 없습니다.</div>';
  h += '<div id="pv"></div>';
  $('pane').innerHTML = h;
  $('pane').querySelectorAll('[data-pv]').forEach(b => b.onclick = () => preview(b.dataset.pv));
  $('pane').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { S.edit = Object.assign({}, ms.find(x => x.id === b.dataset.ed)); S.tab = 'write'; staff(); });
  if (S.pv) preview(S.pv);
}
function preview(id) {
  S.pv = id;
  const m = S.st.mails.find(x => x.id === id); if (!m) return;
  const tg = targets(m), rd = S.st.reads.filter(x => x.id === id);
  const miss = tg.filter(p => !rd.some(x => x.name === p.name));
  $('pv').innerHTML = `<h2>미리 보기 <small class="sub" style="font-size:14px;font-weight:400">학습자가 보는 모습</small></h2><div class="pv">${readerHtml(m, { note: true, toText: toLabel(m.to, '', '') })}</div>
    ${sent(m) ? `<p class="sub" style="margin-top:8px">아직 안 연 사람 ${miss.length}명${miss.length ? ': ' + esc(miss.map(p => p.name).join(', ')) : ''}</p>` : ''}`;
  $('pv').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function write() {
  const e = S.edit || { date: nextClassDay(), time: '08:40', to: '전체', from: SENDERS[0][0], fromAddr: SENDERS[0][1], cc: '', subject: '', body: '', files: '', note: '' };
  S.edit = e;
  const toks = String(e.to).split(/[,，;\n]/).map(x => x.trim()).filter(Boolean), groups = ['전체', ...Object.keys(S.st.roster)];
  const names = toks.filter(x => groups.indexOf(x) < 0).join(', ');
  const files = Array.isArray(e.files) ? e.files.map(f => f.title + ' | ' + f.url).join('\n') : e.files;
  $('pane').innerHTML = `<div class="two"><div>
    <div class="row"><div><label>날짜</label><input type="date" id="f-date" value="${esc(e.date)}"></div><div><label>시각 <small>이때부터 보입니다</small></label><input type="time" id="f-time" value="${esc(e.time)}"></div></div>
    <label>받는 사람</label><div class="checks">${groups.map(g => `<label><input type="checkbox" data-to="${esc(g)}" ${toks.indexOf(g) >= 0 ? 'checked' : ''}>${esc(g)}${BG.CLIENTS[g] ? ' · ' + esc(BG.CLIENTS[g]) : ''}</label>`).join('')}</div>
    <input id="f-names" placeholder="또는 이름 (쉼표로 여러 명)" value="${esc(names)}" style="margin-top:6px">
    <label>보낸 사람 <small>고르면 이름·주소가 채워집니다(교육용 가상 주소)</small></label>
    <select id="f-preset"><option value="">직접 쓰기</option>${SENDERS.map((s, i) => `<option value="${i}" ${s[0] === e.from ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select>
    <div class="row"><div><input id="f-from" placeholder="이름" value="${esc(e.from)}" style="margin-top:6px"></div><div><input id="f-addr" placeholder="주소" value="${esc(e.fromAddr)}" style="margin-top:6px"></div></div>
    <label>참조 <small>(선택)</small></label><input id="f-cc" value="${esc(e.cc)}">
    <label>제목</label><input id="f-subject" value="${esc(e.subject)}">
    <label>본문 <small>빈 줄 = 문단 · 줄 앞 "&gt; " = 전달한 원문 · **굵게**</small></label><textarea id="f-body" rows="16">${esc(e.body)}</textarea>
    <label>첨부 <small>줄마다 "제목 | https://드라이브 링크"</small></label><textarea id="f-files" rows="3" style="min-height:0">${esc(files)}</textarea>
    <label>강사 메모 <small>학습자에게 안 보입니다</small></label><input id="f-note" value="${esc(e.note || '')}">
    <div class="actions"><button id="f-save">${e.id ? '고친 내용 저장' : '예약해 두기'}</button><button class="ghost" id="f-cancel">취소</button>${e.id ? '<button class="danger" id="f-del" style="margin-left:auto">이 메일 지우기</button>' : ''}<span id="f-msg" class="sub"></span></div>
  </div><div><label>미리 보기</label><div class="pv" id="f-pv"></div></div></div>`;
  const v = id => $(id).value;
  const collect = () => {
    const to = [...$('pane').querySelectorAll('[data-to]:checked')].map(x => x.dataset.to).concat(v('f-names').split(/[,，]/).map(x => x.trim()).filter(Boolean));
    return Object.assign({}, e, { date: v('f-date'), time: v('f-time') || '08:40', to: to.join(', '), from: v('f-from').trim(), fromAddr: v('f-addr').trim(), cc: v('f-cc').trim(),
      subject: v('f-subject').trim(), body: v('f-body'), files: v('f-files'), note: v('f-note').trim() });
  };
  const pv = () => { const m = collect(); S.edit = m; $('f-pv').innerHTML = readerHtml(m, { toText: toLabel(m.to, '', '') || '(받는 사람을 골라 주세요)' }); };
  $('pane').querySelectorAll('input,textarea').forEach(x => x.addEventListener('input', pv));
  $('pane').querySelectorAll('[data-to]').forEach(x => x.addEventListener('change', pv));
  $('f-preset').onchange = () => { const s = SENDERS[$('f-preset').value]; if (s) { $('f-from').value = s[0]; $('f-addr').value = s[1]; } pv(); };
  $('f-cancel').onclick = () => { S.edit = null; S.tab = 'list'; staff(); };
  $('f-save').onclick = async () => {
    const m = collect(), b = $('f-save'); b.disabled = true; $('f-msg').textContent = '저장 중…';
    const r = await call({ action: 'mailSave', mail: m }).catch(err => ({ ok: false, error: String(err) }));
    b.disabled = false;
    if (!r.ok) { $('f-msg').textContent = r.error; return; }
    S.edit = null; S.tab = 'list'; S.pv = r.id;
    staff(`저장했어요. ${md(m.date)} (${wk(m.date)}) ${m.time}부터 받는 사람의 메일함에 보입니다.`);
  };
  if (e.id) $('f-del').onclick = async () => {
    const b = $('f-del');
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '정말 지우기'; return; }
    const r = await call({ action: 'mailDelete', id: e.id }); if (!r.ok) { $('f-msg').textContent = r.error; return; }
    S.edit = null; S.tab = 'list'; S.pv = ''; staff('지웠어요.');
  };
  pv();
}
function nextClassDay() {
  const days = (S.st.days || []).map(d => d.date).filter(d => d > kst());
  return days[0] || kst();
}
function reads() {
  const ms = S.st.mails.filter(sent), ps = people();
  if (!ms.length) { $('pane').innerHTML = '<div class="box empty">아직 보낸 메일이 없습니다. 날짜·시각이 지나면 여기에 열람 현황이 나옵니다.</div>'; return; }
  const cell = (m, p) => {
    if (!targets(m).some(x => x.name === p.name)) return '<td class="no">·</td>';
    const r = S.st.reads.find(x => x.id === m.id && x.name === p.name);
    return r ? `<td class="ok" title="${esc(new Date(r.at).toLocaleString('ko-KR'))}">✓ ${esc(new Date(r.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }))}</td>` : '<td class="no">안 엶</td>';
  };
  $('pane').innerHTML = `<p class="sub">✓ = 처음 연 시각 · 안 엶 = 받았지만 아직 안 열어 봄 · 점 = 받는 사람이 아님</p><div class="scroll"><table class="grid"><tr><th>이름</th>${ms.map(m => `<th title="${esc(m.subject)}">${md(m.date)} ${esc(m.from.split(' ')[0])}<br><small>${esc(m.to)}</small></th>`).join('')}</tr>` +
    ps.map(p => `<tr><td>${esc(p.team)} ${esc(p.name)}</td>${ms.map(m => cell(m, p)).join('')}</tr>`).join('') + '</table></div>';
}

BG.menu();
BG.meLine($('who'));
start();
