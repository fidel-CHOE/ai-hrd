/* 배움결 메일함 — 학습자: 나에게 온 메일(전체 · 우리 팀 · 나)을 실제 메일처럼 받은편지함에서 엽니다. 처음 연 시각이 남습니다.
 * 학습자는 우리 팀 고객사 인물에게 메일을 보내고(새 메일), 그 인물의 역할 카드를 가진 학습자가 '역할 메일함'에서 그 인물로 답장합니다.
 * 강사: 메일 쓰기 · 고치기 · 지우기(날짜·시각 예약) / 운영진·강사: 메일 목록 · 주고받은 메일(대신 답장) · 열람 현황
 * 서버 = 팀 랩업 Apps Script(mail · mailRead · mailAll · mailSave · mailDelete · mailSend · mailReply).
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

/* ---------- 본문 그리기: 빈 줄 = 문단, "> " 줄 = 전달·인용, **굵게**, https 링크, [[이미지:번호]](img.js) ---------- */
function inline(s) {
  return imgTags(esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>'));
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
const snippet = text => String(text || '').split('\n').filter(l => !/^>/.test(l) && l.trim() && !/^--$/.test(l.trim())).join(' ').replace(/\*\*/g, '').replace(IMG_RE, '🖼 이미지').slice(0, 110);
/** 링크가 비어 있으면(둘러보기 계정) 제목만 보입니다 */
const fileTag = f => f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">📎 <b>${esc(f.title)}</b></a>` : `<span>📎 ${esc(f.title)}</span>`;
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
    ${files.length ? `<div class="files">${files.map(fileTag).join('')}</div>` : ''}`;
}

/* ---------- 연습 모드(미리보기): 이 브라우저 localStorage ---------- */
const DK = 'baeumgyeol-mail-demo';
const VERDICTS = ['보낼 수 있다', '고쳐서 보내자', '못 보낸다'];
const sameName = (a, b) => !!String(a || '').trim() && String(a).replace(/\s+/g, '') === String(b || '').replace(/\s+/g, '');
const roleNo = c => Number(String(c).split('-')[1]) || 0;
function demoRoles() {
  return DEMO_ROLES.map(r => ({ code: r[0], person: r[1], title: r[2], client: r[3], team: r[4], holdTeam: r[5], addr: r[6], holder: BG.demoMembers(r[5])[roleNo(r[0]) - 1] || '' }));
}
/** 서버 replyCc_와 같은 계산 */
const demoReplyCc = x => ({ roles: demoRoles().filter(r => r.team === x.team && r.code !== x.toRole), mates: BG.demoMembers(x.team).filter(n => !sameName(n, x.fromName)) });
/** 서버 agency_ · toAgency_와 같은 계산 */
const demoAgency = role => ({ team: role.team, inner: role.client, mates: BG.demoMembers(role.team), roles: demoRoles().filter(r => r.team === role.team && r.code !== role.code) });
const toAgency = (x, me, team) => x.kind === '보냄' && !x.toRole && (sameName(x.toName, me) || (!!x.toName && x.toName === x.team && x.team === team && !sameName(x.fromName, me)));
const toInner = (x, role, map) => { const fr = map[x.fromRole]; return x.kind === '보냄' && !!fr && !x.toRole && fr.code !== role.code && fr.team === role.team && !!x.toName && x.toName === fr.client; };
/** 서버 mailxForLearner_ · clientRoles_와 같은 계산 */
function demoX(db, me, team, read) {
  const all = demoRoles(), map = {}; all.forEach(r => { map[r.code] = r; });
  const view = x => { const fr = map[x.fromRole], tr = map[x.toRole], d = new Date(new Date(x.at).getTime() + 9 * 3600e3).toISOString();
    return Object.assign({}, x, { x: true, date: d.slice(0, 10), time: d.slice(11, 16), from: fr ? fr.person + ' ' + fr.title : x.fromName, fromAddr: fr ? fr.addr : '㈜배움결 과정개발팀',
      ccList: x.cc || [], cc: (x.cc || []).map(c => map[c] ? `${map[c].person} ${map[c].title}(${map[c].client})` : c).join(', '),
      fromClient: fr ? fr.client : '', to: tr ? `${tr.person} ${tr.title} <${tr.addr}>` : x.toName, toClient: tr ? tr.client : '', read: read ? (read[x.id] || '') : '', fromName: undefined }); };
  const myRoles = all.filter(r => sameName(r.holder, me)).map(r => r.code);
  const replied = {}; db.x.filter(x => x.kind === '답장').forEach(x => { (replied[x.thread] = replied[x.thread] || []).push(view(x)); });
  const mine = all.filter(r => r.team === team).sort((a, b) => roleNo(a.code) - roleNo(b.code)), held = all.find(r => sameName(r.holder, me));
  const want = ((held ? roleNo(held.code) : 1) % (mine.length || 4)) + 1, sug = mine.find(r => roleNo(r.code) === want) || mine[0];
  const ccMe = x => (x.cc || []).some(c => !map[c] && sameName(c, me)) && !toAgency(x, me, team) && !sameName(x.toName, me) && !sameName(x.fromName, me);
  return { inboxX: db.x.filter(x => (x.kind === '답장' && sameName(x.toName, me)) || toAgency(x, me, team) || ccMe(x)).map(x => Object.assign(view(x), { cced: ccMe(x) })), sent: db.x.filter(x => sameName(x.fromName, me)).map(view),
    roleBox: myRoles.flatMap(c => db.x.filter(x => (x.kind === '보냄' && x.toRole === c) || toInner(x, map[c], map) || ((x.cc || []).indexOf(c) >= 0 && x.fromRole !== c))
      .map(x => x.kind === '보냄' && x.fromRole && (x.toRole === c || toInner(x, map[c], map)) ? Object.assign(view(x), { box: c, replies: [] }) : x.kind === '보냄' && x.toRole === c ? Object.assign(view(x), { box: c, replies: (replied[x.thread] || []).filter(y => sameName(y.toName, x.fromName)), ccOpts: demoReplyCc(x) }) : Object.assign(view(x), { box: c, cced: true, replies: [] }))),
    myRoles: myRoles.map(c => ({ code: c, person: map[c].person, title: map[c].title, client: map[c].client, addr: map[c].addr, agency: demoAgency(map[c]) })),
    clientRoles: { list: mine.map(r => ({ code: r.code, person: r.person, title: r.title, client: r.client, addr: r.addr })), suggest: sug ? sug.code : '', toMates: true, mates: BG.demoMembers(team).filter(n => !sameName(n, me)) }, map, view };
}
function demo(b) {
  const db = JSON.parse(localStorage.getItem(DK) || 'null') || { mails: DEMO_MAILS, reads: [] }, put = () => localStorage.setItem(DK, JSON.stringify(db));
  if (!db.x) db.x = [];
  const L = BG.getLogin(); if (!L) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
  const td = BG.testDate(), now = td ? at(td, '23:59') : Date.now();
  const forMe = m => String(m.to).split(/[,，;\n]/).map(x => x.trim()).some(x => x === '전체' || x === L.team || x.replace(/\s+/g, '') === L.name.replace(/\s+/g, ''));
  const nid = () => 'X' + Date.now() + Math.floor(Math.random() * 90 + 10);
  if (b.action === 'mail') {
    if (L.kind !== 'learner') return { ok: false, error: '학습자 계정으로 들어와야 쓸 수 있습니다.' };
    const read = {}; db.reads.filter(x => x.name === L.name).forEach(x => { read[x.id] = x.at; });
    const mine = db.mails.filter(forMe);
    const next = mine.filter(m => at(m.date, m.time) > now).sort((x, y) => at(x.date, x.time) - at(y.date, y.time))[0];
    const X = demoX(db, L.name, L.team, read); delete X.map; delete X.view;
    return Object.assign({ ok: true, me: L.name, team: L.team, client: L.client, mails: mine.filter(m => at(m.date, m.time) <= now).sort((x, y) => at(y.date, y.time) - at(x.date, x.time))
      .map(m => Object.assign({}, m, { note: undefined, files: filesOf(m.files), read: read[m.id] || '' })), next: next ? next.date + ' ' + next.time : '' }, X);
  }
  if (b.action === 'mailRead') {
    if (!db.reads.some(x => x.id === b.id && x.name === L.name)) { db.reads.push({ id: b.id, name: L.name, team: L.team, at: new Date().toISOString() }); put(); }
    return { ok: true, id: b.id };
  }
  if (b.action === 'mailSend') {
    const m = b.mail || {}, X = demoX(db, L.name, L.team);
    if (m.fromRole || m.toName) {
      const f = X.myRoles.find(r => r.code === m.fromRole), team = f ? f.agency.team : L.team;
      if (m.fromRole && !f) return { ok: false, error: '이 인물의 역할 카드를 가진 사람만 그 인물로 보낼 수 있습니다.' };
      const inner = !!f && (m.toRole ? f.agency.roles.some(r => r.code === m.toRole) : m.toName === f.client);
      if (!inner && m.toName !== team && !(f ? f.agency.mates : X.clientRoles.mates).includes(m.toName)) return { ok: false, error: '받는 사람을 다시 골라 주세요.' };
      if (!String(m.subject || '').trim()) return { ok: false, error: '제목을 넣어 주세요.' };
      if (String(m.body || '').trim().length < 10) return { ok: false, error: '본문을 10글자 넘게 써 주세요.' };
      const id = nid(); db.x.push({ id, thread: m.thread || id, at: new Date().toISOString(), kind: '보냄', fromName: L.name, fromRole: m.fromRole || '', toName: m.toName, toRole: inner ? m.toRole || '' : '', subject: m.subject, body: m.body, files: filesOf(m.files), team, cc: m.cc || [] });
      put(); return { ok: true, id };
    }
    if (!X.clientRoles.list.some(r => r.code === m.toRole)) return { ok: false, error: '받는 사람을 우리 고객사 인물 중에서 골라 주세요.' };
    if (!String(m.subject || '').trim()) return { ok: false, error: '제목을 넣어 주세요.' };
    if (String(m.body || '').trim().length < 10) return { ok: false, error: '본문(안내문)을 붙여 넣어 주세요.' };
    const id = nid(); db.x.push({ id, thread: m.thread || id, at: new Date().toISOString(), kind: '보냄', fromName: L.name, fromRole: '', toName: '', toRole: m.toRole, subject: m.subject, body: m.body, files: filesOf(m.files), team: L.team, cc: (m.cc || []).filter(c => c !== m.toRole) });
    put(); return { ok: true, id };
  }
  if (b.action === 'mailReply') {
    const orig = db.x.find(x => x.id === b.id && x.kind === '보냄' && x.toRole && !x.fromRole); if (!orig) return { ok: false, error: '없는 메일입니다.' };
    const role = demoRoles().find(r => r.code === orig.toRole), staffer = L.kind !== 'learner';
    if (!staffer && !(role && sameName(role.holder, L.name))) return { ok: false, error: '이 인물의 역할 카드를 가진 사람만 답장할 수 있습니다.' };
    const r = b.reply || {};
    if (r.verdict && VERDICTS.indexOf(r.verdict) < 0) return { ok: false, error: '판정을 다시 골라 주세요.' };
    if (r.verdict && !String(r.reason || '').trim()) return { ok: false, error: '판정을 고르면 이유도 써 주세요.' };
    if (!r.verdict && !String(r.body || '').trim()) return { ok: false, error: '답장 내용을 써 주세요.' };
    const id = nid(); db.x.push({ id, thread: orig.thread, at: new Date().toISOString(), kind: '답장', fromName: staffer ? '(강사) ' + L.name : L.name, fromRole: orig.toRole, toName: orig.fromName, toRole: '',
      subject: /^RE:/i.test(orig.subject) ? orig.subject : 'RE: ' + orig.subject, body: r.body || '', verdict: r.verdict, reason: r.reason, change: r.change || '', files: [], team: orig.team, cc: Array.isArray(r.cc) ? r.cc : [] });
    put(); return { ok: true, id };
  }
  if (b.action === 'mailAll') {
    const roster = {}; ['1팀', '2팀', '3팀', '4팀'].forEach(t => roster[t] = BG.demoMembers(t));
    const X = demoX(db, '', '');
    return { ok: true, admin: L.kind === 'admin', roster, now: Date.now(), mails: db.mails.slice().sort((x, y) => at(x.date, x.time) - at(y.date, y.time)), reads: db.reads,
      roles: demoRoles(), mailx: db.x.map(x => Object.assign(X.view(x), { writer: x.fromName, toName: x.toName }, x.kind === '보냄' && x.toRole && !x.fromRole ? { ccOpts: demoReplyCc(x) } : {})) };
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
const demoBanner = () => S.demoNote || !API ? `<div class="box warm">🧪 <b>미리보기(연습 모드)</b> — 서버에 메일함이 아직 없어서 이 브라우저 안에서만 보여 줍니다. 읽음 표시·보낸 메일은 다른 사람에게 보이지 않아요.</div>` : '';

/* ---------- 시작 ---------- */
async function start() {
  const L = BG.getLogin();
  if (!L) { $('out').innerHTML = '<div class="box">로그인하면 내 메일함이 열립니다.</div>'; return; }
  return L.kind === 'learner' ? inbox() : staff();
}
window.addEventListener('bg-login', start);
window.addEventListener('bg-mail-refresh', () => { if (S.r) inbox(true); });

/* ---------- 학습자: 받은편지함 · 보낸편지함 · 역할 메일함 · 새 메일 ---------- */
const stamp = m => m.x ? new Date(m.at).getTime() : at(m.date, m.time);
const byNew = (a, b) => stamp(b) - stamp(a);
/** 받는 사람 표시. 팀 이름(고객사 이름)만 있으면 그 팀(고객사) 전체에게 보낸 메일입니다 */
const toAll = m => !!m.toName && !m.toRole && (m.toName === m.team || (!!m.fromRole && m.toName === m.fromClient));
const isInner = m => !!m.fromRole && m.kind === '보냄' && (!!m.toRole || m.toName === m.fromClient);   // 고객사 인물끼리
const toText = m => toAll(m) ? m.toName + ' 전체' : (m.to || '').replace(/ <.*$/, '');
const roleLabel = r => `${r.person} ${r.title}`;
function folders() {
  const r = S.r, f = [['in', '받은편지함', r.mails.concat(r.inboxX || [])], ['sent', '보낸편지함', r.sent || []]];
  (r.myRoles || []).forEach(x => f.push(['role:' + x.code, `역할 · ${x.person}`, (r.roleBox || []).filter(m => m.box ? m.box === x.code : m.toRole === x.code), x]));
  return f;
}
function listOf(key) { const f = folders().find(x => x[0] === key) || folders()[0]; return f[2].slice().sort(byNew); }

async function inbox(keep) {
  const r = await call({ action: 'mail' });
  if (!r.ok) { $('out').innerHTML = `<div class="msg err">${esc(r.error)}</div>`; return; }
  S.r = r; S.folder = S.folder || 'in';
  if (API && !S.demoNote) BG.mailFeed(r);
  if (!folders().some(f => f[0] === S.folder)) S.folder = 'in';
  if (keep && (S.compose || S.replying)) { drawFolders(); drawList(); return; }   // 쓰는 중이면 목록만 새로
  const fl = folders();
  const unIn = fl[0][2].filter(m => !m.read).length, unRole = fl.slice(2).reduce((n, f) => n + f[2].filter(m => !m.read).length, 0);
  document.title = (unIn + unRole ? `(${unIn + unRole}) ` : '') + '배움결 메일함';
  if (!listOf(S.folder).some(m => m.id === S.sel)) S.sel = '';
  const nextTxt = r.next ? `다음 회사 메일은 ${md(r.next.slice(0, 10))} (${wk(r.next.slice(0, 10))}) ${ampm(r.next.slice(11))}에 옵니다.` : '';
  S.nextTxt = nextTxt;
  $('out').innerHTML = demoBanner() + `<div class="mbox ${(S.sel || S.compose) && window.innerWidth <= 760 ? 'open' : ''}" id="mbox">
    <div class="lcol"><div class="lhead"><button class="small" id="newMail">✏️ 새 메일</button><span class="me">${esc(r.me)} · 과정개발팀 수습<br>${esc(r.team)}${r.client ? ' · ' + esc(r.client) : ''}</span></div>
      <div class="folders" id="folders"></div><div class="list" id="list"></div></div>
    <div class="reader" id="reader"></div></div>`;
  $('newMail').onclick = () => compose({});
  drawFolders(); drawList();
  if (S.compose) drawCompose(); else drawReader();
}
function drawFolders() {
  $('folders').innerHTML = folders().map(f => { const n = f[2].filter(m => !m.read && !(f[0] === 'sent')).length;
    return `<button class="fd ${S.folder === f[0] ? 'on' : ''}" data-f="${esc(f[0])}">${esc(f[1])}${n ? ` <span class="n">${n}</span>` : ''}</button>`; }).join('');
  $('folders').querySelectorAll('[data-f]').forEach(b => b.onclick = () => { S.folder = b.dataset.f; S.sel = ''; S.compose = null; S.replying = null; drawFolders(); drawList(); drawReader(); });
}
function itemHtml(m) {
  const inSent = S.folder === 'sent', isRole = S.folder.startsWith('role:');
  const who = inSent ? '받는 사람: ' + (toText(m) || '보낸 사람') : isRole && m.kind === '보냄' && !m.fromRole ? m.from + ' (' + (m.team || '') + ')' : m.from;
  const ccTag = m.cced ? '<span class="vd done">참조</span> ' : '';
  const tag = ccTag + (m.verdict ? `<span class="vd v${VERDICTS.indexOf(m.verdict)}">${esc(m.verdict)}</span> ` : isRole && (m.replies || []).length ? '<span class="vd done">답장함</span> ' : '');
  const unread = !inSent && !m.read;
  return `<button class="item ${unread ? 'unread' : ''} ${m.id === S.sel ? 'on' : ''}" data-id="${esc(m.id)}">
    ${av(inSent && !m.fromRole ? '나' : m.from)}<span class="fr">${esc(who)}</span><span class="tm">${filesOf(m.files).length ? '📎 ' : ''}${esc(timeLabel(m))}</span>
    <span class="sj">${tag}${esc(m.subject)}</span><span class="sn">${esc(m.verdict ? m.reason : snippet(m.body))}</span></button>`;
}
function drawList() {
  const list = listOf(S.folder), isRole = S.folder.startsWith('role:');
  const role = isRole ? folders().find(f => f[0] === S.folder)[3] : null;
  let h = role ? `<div class="rolenote">🎭 지금은 <b>${esc(role.client)} ${esc(roleLabel(role))}</b>입니다. 이 인물에게 온 메일에 그 사람 말투로 답장하세요.${role.agency ? `<br><button class="ghost small" id="roleNew" style="margin-top:6px">✏️ 위탁사에 새 메일</button>${role.agency.inner && role.agency.roles.length ? ` <button class="ghost small" id="roleInner" style="margin-top:6px">🏢 ${esc(role.client)} 안에 새 메일(품의서 등)</button>` : ''}` : ''}</div>` : '';
  h += list.length ? list.map(itemHtml).join('') : `<div class="rempty">${S.folder === 'in' ? '아직 받은 메일이 없어요.' : S.folder === 'sent' ? '아직 보낸 메일이 없어요.' : '아직 이 인물에게 온 메일이 없어요.'}</div>`;
  if (S.folder === 'in' && S.nextTxt) h += `<div class="empty" style="padding:12px 14px">${esc(S.nextTxt)}</div>`;
  $('list').innerHTML = h;
  if ($('roleNew')) $('roleNew').onclick = () => compose({ from: role.code });
  if ($('roleInner')) $('roleInner').onclick = () => compose({ from: role.code, to: role.agency.inner });
  $('list').querySelectorAll('[data-id]').forEach(el => el.onclick = () => open(el.dataset.id));
}
const allMine = () => folders().flatMap(f => f[2]);
const findMail = id => listOf(S.folder).find(x => x.id === id) || allMine().find(x => x.id === id);
const threadOf = t => allMine().filter(x => x.thread === t);
function reviewHtml(m) {
  return `<div class="review"><div class="rv-h"><span class="vd v${VERDICTS.indexOf(m.verdict)}">${esc(m.verdict)}</span> 검토 결과</div>
    <div class="rv-r"><b>이유</b><div>${renderBody(m.reason)}</div></div>${m.change ? `<div class="rv-r"><b>꼭 바꾸고 싶은 문장</b><div>${renderBody(m.change)}</div></div>` : ''}</div>`;
}
const quote = m => `\n\n> ---------- 원본 메일 ----------\n> 보낸 날짜: ${fullTime(m)}\n> 제목: ${m.subject}\n>\n` + String(m.body || '').split('\n').map(l => '> ' + l).join('\n');
function xReaderHtml(m) {
  const isRole = S.folder.startsWith('role:'), inSent = S.folder === 'sent';
  const fromLine = m.fromRole ? `${esc(m.from)} <small>&lt;${esc(m.fromAddr)}&gt;${inSent ? ' · 내가 이 인물로 보냄' : ''}</small>` : inSent ? '나 <small>㈜배움결 과정개발팀</small>' : `${esc(m.from)} <small>${esc(m.team)} · ㈜배움결 과정개발팀</small>`;
  const toLine = m.cced || inSent ? esc(m.toRole ? m.to : toText(m)) : isRole ? (toAll(m) ? esc(toText(m)) : '나 (' + esc(toText(m)) + ' 역할)') : m.toName === m.team ? esc(m.team) + ' 전체' : '나';
  /* 아래에 붙여 보여 줄 앞 메일: 답장이면 내가 보낸 메일, 이어 온 메일이면 바로 앞에 고객사·팀원이 보낸 메일 */
  const before = threadOf(m.thread).filter(x => x.kind === '보냄' && x.id !== m.id && stamp(x) <= stamp(m));
  const orig = before.filter(x => m.kind === '답장' ? x.toRole && x.from === m.toName : x.fromRole || !x.toRole).sort(byNew)[0];
  let h = `<button class="ghost small back" data-back>← 목록</button>
    <h1>${esc(m.subject)}</h1>
    <div class="hd">${av(inSent && !m.fromRole ? '나' : m.from)}<div class="nm">${fromLine}</div><div class="dt">${esc(fullTime(m))}</div><div class="to">받는 사람: ${toLine}</div>${m.cc ? `<div class="cc">참조: ${esc(m.cc)}</div>` : ''}${m.fromClient ? `<div class="cc">${esc(m.fromClient)}</div>` : ''}</div>`;
  if (m.verdict) h += reviewHtml(m);
  h += `<div class="body">${renderBody(m.body + (orig ? quote(orig) : ''))}</div>`;
  const files = filesOf(m.files);
  if (files.length) h += `<div class="files">${files.map(fileTag).join('')}</div>`;
  if (m.cced) return h + `<div class="actions"><span class="sub">참조로 받은 메일입니다. 내용을 알고 있으라고 보낸 메일이라 답장은 받는 사람이 합니다.</span></div>`;
  if (m.kind === '보냄' && inSent) {   // 내가 보낸 메일: 받은 답장 보여 주기
    const reps = (S.r.inboxX || []).concat(S.r.roleBox || []).filter(x => x.thread === m.thread && !x.cced
      && (isInner(m) ? isInner(x) && stamp(x) >= stamp(m) && x.fromRole !== m.fromRole : m.toRole ? x.kind === '답장' : x.kind === '보냄' && stamp(x) >= stamp(m) && (m.fromRole ? x.toRole === m.fromRole && !x.fromRole : !x.toRole && !x.fromRole)));
    h += `<div class="thread"><b>답장 ${reps.length}통</b>${reps.length ? reps.sort(byNew).map(x => `<button class="ghost small" data-go="${esc(x.id)}">${esc(x.verdict || '답장')} · ${esc(x.from)} · ${esc(timeLabel(x))}</button>`).join(' ') : ' <span class="sub">아직 답장이 없어요.</span>'}</div>`;
  }
  if (isRole && isInner(m)) return h + `<div class="actions"><button data-again>↩ 답장하기</button><span class="sub">${esc(m.from)}에게 이어서 보냅니다. 위탁사에는 보이지 않아요.</span></div>`;
  if (!isRole && !inSent) h += m.verdict ? `<div class="actions"><button data-again>고쳐서 다시 보내기</button><span class="sub">같은 분에게, 고친 글을 다시 보냅니다.</span></div>`
    : `<div class="actions"><button data-again>↩ 답장하기</button><span class="sub">같은 분에게 이어서 보냅니다.</span></div>`;
  if (isRole) {
    const reps = m.replies || [];
    if (reps.length) h += `<div class="thread"><b>내가 보낸 답장</b>${reps.map(x => (x.verdict ? reviewHtml(x) : '') + (x.body ? `<div class="body">${renderBody(x.body)}</div>` : '')).join('')}</div>`;
    h += `<div class="actions"><button data-reply>${reps.length ? '한 번 더 답장하기' : '↩ 답장하기'}</button><span class="sub">${esc(m.to.replace(/ <.*$/, ''))}(으)로 답합니다.</span></div><div id="replyBox"></div>`;
  }
  return h;
}
function drawReader() {
  const el = $('reader'); if (!el) return;
  const m = findMail(S.sel);
  if (!m) {
    const un = folders()[0][2].filter(x => !x.read).length;
    el.innerHTML = `<div class="rempty">${un ? `📩 안 읽은 메일 ${un}통<br>왼쪽에서 메일을 눌러 열어 보세요.` : '왼쪽에서 메일을 골라 주세요.'}<br><br><button class="ghost" data-new>✏️ 새 메일 쓰기</button></div>`;
    el.querySelector('[data-new]').onclick = () => compose({});
    return;
  }
  el.innerHTML = m.x ? xReaderHtml(m) : readerHtml(m, { back: true, me: S.r.me, team: S.r.team });
  const q = s => el.querySelector(s);
  if (q('[data-back]')) q('[data-back]').onclick = () => { S.sel = ''; $('mbox').classList.remove('open'); drawList(); window.scrollTo(0, 0); };
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { S.folder = (folders().find(f => f[0] !== 'sent' && f[2].some(x => x.id === b.dataset.go)) || ['in'])[0]; drawFolders(); drawList(); open(b.dataset.go); });
  if (q('[data-again]')) q('[data-again]').onclick = () => {
    const orig = m.kind === '답장' ? threadOf(m.thread).filter(x => x.kind === '보냄' && x.toRole && x.from === m.toName).sort(byNew)[0] || {} : {};
    const cc = Array.from(new Set((orig.ccList || []).concat(m.ccList || [])));   // 처음 참조 + 답장에서 더한 참조
    const to = m.fromRole || m.from;   // 고객사 인물이면 역할번호, 우리 팀원이면 이름
    if (isInner(m)) compose({ from: m.box, to, cc, thread: m.thread, kind: 'plain', subject: /^RE:/i.test(m.subject) ? m.subject : 'RE: ' + m.subject, body: '' });
    else if (m.verdict) compose({ to, cc, thread: m.thread, kind: 'review', subject: orig.subject ? orig.subject.replace(/^(\[수정\]\s*)?/, '[수정] ') : m.subject, body: orig.body || '' });
    else compose({ to, cc, thread: m.thread, kind: 'plain', subject: /^RE:/i.test(m.subject) ? m.subject : 'RE: ' + m.subject, body: '' });
  };
  if (q('[data-reply]')) q('[data-reply]').onclick = () => replyForm(m);
}
async function open(id) {
  S.sel = id; S.compose = null; S.replying = null;
  $('list').querySelectorAll('.item').forEach(el => el.classList.toggle('on', el.dataset.id === id));
  if (window.innerWidth <= 760) { $('mbox').classList.add('open'); window.scrollTo(0, 0); }
  $('reader').scrollTop = 0;
  drawReader();
  const m = findMail(id);
  if (m && !m.read && S.folder !== 'sent') {
    m.read = new Date().toISOString();
    if (API && !S.demoNote) BG.mailFeed(S.r);
    drawFolders(); drawList();
    const n = folders().reduce((s, f) => s + (f[0] === 'sent' ? 0 : f[2].filter(x => !x.read).length), 0);
    document.title = (n ? `(${n}) ` : '') + '배움결 메일함';
    call({ action: 'mailRead', id }).catch(() => {});
  }
}

/** 참조 고르기 칸. 고객사 인물과 ㈜배움결 학습자를 여러 명 고릅니다. 고른 값(역할번호 · 이름)을 pick에 넘깁니다 */
function ccPicker(el, roles, mates, on, pick) {
  const chip = (val, name) => `<label><input type="checkbox" value="${esc(val)}" ${on.indexOf(val) >= 0 ? 'checked' : ''}>${esc(name)}</label>`;
  el.innerHTML = (roles.length ? `<div class="ccg"><b>고객사</b><div class="checks">${roles.map(r => chip(r.code, r.person + ' ' + r.title)).join('')}</div></div>` : '')
    + (mates.length ? `<div class="ccg"><b>㈜배움결</b><div class="checks">${mates.map(n => chip(n, n)).join('')}</div></div>` : '');
  el.querySelectorAll('input').forEach(i => i.onchange = () => pick(Array.from(el.querySelectorAll('input:checked')).map(x => x.value)));
}
/* 새 메일. 보내는 사람(from) = 나('') 또는 내가 맡은 고객사 인물(역할번호), 받는 사람(to) = 역할번호 · 팀 이름(팀 전체) · 학습자 이름.
 *  나 → 우리 팀 고객사 인물(추천 = 자리 하나 밀기) · 우리 팀 전체 · 팀원 / 고객사 인물 → 그 위탁 팀 전체 · 담당자, 또는 같은 고객사 전체(고객사 이름) · 한 인물 */
const REVIEW_SUBJ = '[검토 요청] 사전 안내문', PH = '(여기에 안내문 반영본을 붙여 넣으세요)';
const canSendAs = () => (S.r.myRoles || []).filter(r => r.agency && r.agency.team);   // 옛 서버면 비어 있음
function sides(c) {
  const cr = S.r.clientRoles || { list: [] }, as = canSendAs().find(r => r.code === c.from);
  return as ? { as, clients: [], team: as.agency.team, mates: as.agency.mates, ccRoles: as.agency.roles, inner: as.agency.inner && as.agency.roles.length ? as.agency.inner : '', peers: as.agency.inner ? as.agency.roles : [] }
    : { as: null, clients: cr.list, team: cr.toMates ? S.r.team : '', mates: cr.toMates ? cr.mates || [] : [], ccRoles: cr.list, inner: '', peers: [] };
}
function firstTo(c) { const x = sides(c); return x.as ? x.team : (S.r.clientRoles || {}).suggest || (x.clients[0] || {}).code || x.team; }
const toClient = c => sides(c).clients.find(r => r.code === c.to);
const toPeer = c => sides(c).peers.find(r => r.code === c.to);
const innerTo = c => !!toPeer(c) || (!!sides(c).inner && c.to === sides(c).inner);   // 같은 고객사 안으로 보내는 중
const isReview = c => !!toClient(c) && c.kind === 'review';
function hello(c) {
  const x = sides(c), r = toClient(c) || toPeer(c);
  return r ? `${r.person} ${r.title}님,` : innerTo(c) ? '여러분,' : c.to === x.team ? (x.as ? '㈜배움결 과정개발팀 여러분,' : '팀원 여러분,') : `${c.to}님,`;
}
function tpl(c) {
  const as = sides(c).as, me = S.r.me;
  if (as) return `${hello(c)} 안녕하세요.\n${innerTo(c) ? '' : as.client + ' '}${as.person} ${as.title}입니다.\n\n\n\n${as.person} 드림`;
  if (!toClient(c)) return `${hello(c)} 안녕하세요.\n${me}입니다.\n\n\n\n${me} 드림`;
  return `${hello(c)} 안녕하세요.\n㈜배움결 과정개발팀 ${me}입니다.\n\n` + (isReview(c)
    ? `이번 과정 참가자에게 보낼 사전 안내문입니다. ${S.r.client || '귀사'} 이름으로 나가는 글이라 보내기 전에 확인 부탁드립니다.\n\n---------- 사전 안내문 ----------\n${PH}\n\n${me} 드림` : `\n\n${me} 드림`);
}
const subjOf = c => isReview(c) ? REVIEW_SUBJ : '';
function compose(init) {
  const c = Object.assign({ from: '', to: '', cc: [], thread: '', kind: 'review', subject: '', body: '', files: '' }, init);
  if (!init.from && !init.to && S.folder.startsWith('role:') && canSendAs().some(r => 'role:' + r.code === S.folder)) c.from = S.folder.slice(5);
  if (!c.to) c.to = firstTo(c);
  if (!c.subject) c.subject = subjOf(c);
  if (!c.body) c.body = tpl(c);
  S.compose = c; S.sel = ''; S.replying = null;
  if (window.innerWidth <= 760) { $('mbox').classList.add('open'); window.scrollTo(0, 0); }
  drawCompose();
}
function drawCompose() {
  const c = S.compose, x = sides(c), sugg = (S.r.clientRoles || {}).suggest, el = $('reader');
  if (!x.clients.length && !x.team) { el.innerHTML = '<div class="rempty">우리 팀 고객사 인물 정보가 아직 없어요. 강사에게 알려 주세요.</div>'; return; }
  const review = isReview(c), opt = (val, name) => `<option value="${esc(val)}" ${val === c.to ? 'selected' : ''}>${name}</option>`;
  const clients = x.clients.map(r => opt(r.code, `${r.code === sugg ? '★ ' : ''}${esc(r.person)} ${esc(r.title)} · ${esc(r.client)} &lt;${esc(r.addr)}&gt;`)).join('');
  const mates = x.team ? opt(x.team, esc(x.team) + ' 전체') + x.mates.map(n => opt(n, esc(n) + ' · ' + esc(x.team))).join('') : '';
  const peers = x.inner ? opt(x.inner, esc(x.inner) + ' 전체') + x.peers.map(r => opt(r.code, `${esc(r.person)} ${esc(r.title)} · ${esc(x.inner)}`)).join('') : '';
  const groups = [['고객사', clients], ['위탁사 · ㈜배움결', mates], ['우리 회사 · ' + x.inner, peers]].filter(g => g[1]);
  const as = c.thread ? [] : canSendAs();
  el.innerHTML = `<button class="ghost small back" data-back>← 목록</button><h1>${c.thread ? (review ? '고친 안내문 다시 보내기' : '답장') : '새 메일'}</h1>
    ${as.length ? `<label>보내는 사람 <small>맡은 고객사 인물로 위탁사에 먼저 보낼 수도 있어요</small></label>
    <select id="c-from"><option value="">나 · ${esc(S.r.me)} (㈜배움결, 위탁사)</option>${as.map(r => `<option value="${esc(r.code)}" ${r.code === c.from ? 'selected' : ''}>🎭 ${esc(r.person)} ${esc(r.title)} (${esc(r.client)}, 고객사)</option>`).join('')}</select>` : ''}
    <label>받는 사람 <small>${x.as ? (innerTo(c) ? '같은 고객사 사람만 받아요 · 위탁사에는 보이지 않아요' : '이 고객사를 맡은 위탁 팀' + (peers ? ' 또는 같은 고객사 사람' : ' · 전체 또는 담당자 한 사람')) : '우리 팀 고객사 인물' + (mates ? ' 또는 우리 팀' : '') + ' · ★ = 오늘 짝(자리 하나 밀기)'}</small></label>
    <select id="c-to">${groups.length > 1 ? groups.map(g => `<optgroup label="${esc(g[0])}">${g[1]}</optgroup>`).join('') : clients + mates + peers}</select>
    <div id="c-ccw"><label>참조 <small>(선택) 함께 알고 있어야 할 사람을 여러 명 고를 수 있어요</small></label><div id="c-cc" class="ccbox"></div></div>
    ${toClient(c) ? `<label>메일 종류 <small>검토 요청이면 받는 분이 판정(보낼 수 있다/고쳐서 보내자/못 보낸다)을 붙여 답합니다</small></label>
    <div class="checks"><label><input type="radio" name="ck" value="review" ${review ? 'checked' : ''}>검토 요청</label><label><input type="radio" name="ck" value="plain" ${review ? '' : 'checked'}>일반 메일 (질문·보고·회신)</label></div>` : ''}
    <label>제목</label><input id="c-subject" value="${esc(c.subject)}">
    <label>본문 <small>${review ? '검토받을 글(예: 워크북 6-2 안내문 반영본)을 그대로 붙여 넣습니다' : x.as ? '이 인물의 말투로 씁니다' : '받는 분이 이 메일만 읽고 답할 수 있게 씁니다'}</small></label><textarea id="c-body" rows="18">${esc(c.body)}</textarea>
    <label>첨부 링크 <small>(선택) 홍보물·안내문 파일이 드라이브에 있으면 "제목 | https://..."</small></label><input id="c-files" value="${esc(c.files)}">
    <div class="actions"><button id="c-send">보내기</button><button class="ghost" id="c-cancel">취소</button><span class="sub" id="c-msg"></span></div>`;
  /* 참조: 고객사와 주고받을 때는 고객사 인물 + 위탁 팀, 팀 안 메일은 팀원만. 팀 전체에게 보내면 팀원은 이미 받으므로 뺍니다 */
  const ccRoles = c.to === x.inner && x.inner ? [] : x.as || toClient(c) ? x.ccRoles.filter(r => r.code !== c.to) : [];
  const ccMates = innerTo(c) || (c.to === x.team && x.team) ? [] : ((x.as ? x.mates : (S.r.clientRoles || {}).mates) || []).filter(n => n !== c.to);
  const canCc = x.as || (S.r.clientRoles || {}).mates;   // 서버가 아직 참조를 모르면 칸을 숨깁니다
  const ccAll = ccRoles.map(r => r.code).concat(ccMates);
  c.cc = c.cc.filter(v => ccAll.indexOf(v) >= 0);
  $('c-ccw').hidden = !canCc || !ccAll.length;
  ccPicker($('c-cc'), ccRoles, ccMates, c.cc, v => { c.cc = v; });
  imgEditor($('c-body'));
  const v = id => $(id).value;
  const keep = () => Object.assign(c, { subject: v('c-subject'), body: v('c-body'), files: v('c-files') });
  ['c-subject', 'c-body', 'c-files'].forEach(id => $(id).addEventListener('input', keep));
  /* 보내는 사람 · 받는 사람 · 종류를 바꾸면: 손대지 않은 제목·본문은 새 틀로, 쓰던 글은 그대로 두고 첫 인사의 이름만 바꿉니다 */
  const change = f => {
    keep(); const t0 = tpl(c), h0 = hello(c), s0 = subjOf(c); f();
    if (c.body === t0) c.body = tpl(c); else if (c.body.startsWith(h0)) c.body = hello(c) + c.body.slice(h0.length);
    if (c.subject === s0) c.subject = subjOf(c);
    drawCompose();
  };
  if ($('c-from')) $('c-from').onchange = () => change(() => { c.from = v('c-from'); c.to = firstTo(c); c.cc = []; });
  $('c-to').onchange = () => change(() => { c.to = v('c-to'); });
  el.querySelectorAll('[name=ck]').forEach(r => r.onchange = () => change(() => { c.kind = r.value; }));
  el.querySelector('[data-back]').onclick = $('c-cancel').onclick = () => { S.compose = null; $('mbox').classList.remove('open'); drawReader(); };
  $('c-send').onclick = async () => {
    keep(); if (isReview(c) && c.body.indexOf(PH) >= 0) { $('c-msg').textContent = '검토받을 글(안내문)을 붙여 넣어 주세요.'; return; }
    const b = $('c-send'); b.disabled = true; $('c-msg').textContent = '보내는 중…';
    if ((await imgReady()).includes(false)) { b.disabled = false; $('c-msg').textContent = '넣지 못한 이미지가 있어요. 본문을 확인하고 다시 보내 주세요.'; return; }
    keep();
    const r = await call({ action: 'mailSend', mail: { fromRole: c.from, toRole: toClient(c) || toPeer(c) ? c.to : '', toName: toClient(c) || toPeer(c) ? '' : c.to, cc: c.cc, thread: c.thread, subject: c.subject, body: c.body, files: c.files } }).catch(e => ({ ok: false, error: String(e) }));
    b.disabled = false;
    if (!r.ok) { $('c-msg').textContent = r.error; return; }
    S.compose = null; S.folder = 'sent'; S.sel = r.id; await inbox(); open(r.id);
  };
}
/** 답장에 넣은 이미지가 다 올라갈 때까지 기다립니다 */
async function replyImgs() {
  const b = $('r-send'); b.disabled = true; $('r-msg').textContent = '보내는 중…';
  const ok = !(await imgReady()).includes(false); b.disabled = false;
  $('r-msg').textContent = ok ? '' : '넣지 못한 이미지가 있어요. 답장을 확인하고 다시 보내 주세요.';
  return ok;
}
/* 역할 답장: 판정 · 이유 · 바꾸고 싶은 문장(= 워크북 7-1 검토 카드) + 하고 싶은 말 */
function replyForm(m) {
  S.replying = m.id;
  const box = $('replyBox'), isReview = /검토/.test(m.subject || '');
  box.innerHTML = `<div class="pv" style="margin-top:12px"><b>↩ ${esc(m.to.replace(/ <.*$/, ''))}(으)로 답장</b>
    ${m.ccOpts ? '<label>참조 <small>(선택) 온 메일의 참조가 미리 골라져 있어요. 더하거나 뺄 수 있어요</small></label><div id="r-cc" class="ccbox"></div>' : ''}
    <label>판정 <small>${isReview ? '검토 요청 메일입니다' : '검토가 아니면 "판정 없음"'}</small></label><div class="checks">${VERDICTS.map(x => `<label><input type="radio" name="vd" value="${esc(x)}">${esc(x)}</label>`).join('')}<label><input type="radio" name="vd" value="" ${isReview ? '' : 'checked'}>판정 없음 (일반 답장)</label></div>
    <div id="r-rv" ${isReview ? '' : 'hidden'}><label>이유 <small>이 인물이라면 왜 그렇게 판단할까요?</small></label><textarea id="r-reason" rows="4" style="min-height:0"></textarea>
    <label>꼭 바꾸고 싶은 문장 하나 <small>원문 → 바꾼 문장</small></label><textarea id="r-change" rows="3" style="min-height:0"></textarea></div>
    <label>${isReview ? '하고 싶은 말 <small>(선택) 이 인물의 말투로 쓰는 메일 본문</small>' : '답장 <small>이 인물의 말투로</small>'}</label><textarea id="r-body" rows="${isReview ? 4 : 7}" style="min-height:0"></textarea>
    <div class="actions"><button id="r-send">답장 보내기</button><button class="ghost" id="r-cancel">취소</button><span class="sub" id="r-msg"></span></div></div>`;
  imgEditor($('r-body'));
  S.replyCc = (m.ccList || []).slice();
  if (m.ccOpts) ccPicker($('r-cc'), m.ccOpts.roles, m.ccOpts.mates, S.replyCc, v => { S.replyCc = v; });
  box.querySelectorAll('[name=vd]').forEach(x => x.onchange = () => { $('r-rv').hidden = !box.querySelector('[name=vd]:checked').value; });
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('r-cancel').onclick = () => { S.replying = null; box.innerHTML = ''; };
  $('r-send').onclick = async () => {
    if (!await replyImgs()) return;
    const vd = box.querySelector('[name=vd]:checked');
    const reply = { verdict: vd ? vd.value : '', reason: $('r-reason').value, change: $('r-change').value, body: $('r-body').value, cc: m.ccOpts ? S.replyCc : !!m.cc };
    const b = $('r-send'); b.disabled = true; $('r-msg').textContent = '보내는 중…';
    const r = await call({ action: 'mailReply', id: m.id, reply }).catch(e => ({ ok: false, error: String(e) }));
    b.disabled = false;
    if (!r.ok) { $('r-msg').textContent = r.error; return; }
    S.replying = null; await inbox(); open(m.id);
  };
}
/* 열어 둔 채로 있으면 45초마다 새 메일 확인 */
setInterval(() => { const L = BG.getLogin(); if (L && L.kind === 'learner' && S.r && !document.hidden) inbox(true); }, 45000);

/* ---------- 운영진·강사 ---------- */
async function staff(msg) {
  const r = await call({ action: 'mailAll' });
  if (!r.ok) { $('out').innerHTML = `<div class="msg err">${esc(r.error)}</div>`; return; }
  S.st = r;
  const tabs = [['list', '회사 메일 목록'], ...(r.admin ? [['write', S.edit && S.edit.id ? '메일 고치기' : '새 메일 쓰기']] : []), ['x', `주고받은 메일 (${(r.mailx || []).filter(x => x.kind === '보냄').length})`], ['reads', '열람 현황']];
  $('out').innerHTML = demoBanner() + `<h2 style="margin-top:6px">배움결 메일함 · 운영</h2>
    <p class="sub">학습자는 날짜·시각이 되면 자기 받은편지함에서 메일을 엽니다. 슬랙에는 "📩 새 메일 · ${location.origin}/mail/" 링크만 올리면 됩니다.${r.admin ? '' : ' 메일 쓰기·고치기는 강사 계정에서 합니다.'}</p>
    ${msg ? `<div class="msg ok">${esc(msg)}</div>` : ''}
    <div class="tabs">${tabs.map(([k, t]) => `<button class="${S.tab === k ? '' : 'ghost'}" data-tab="${k}">${t}</button>`).join('')}</div><div id="pane"></div>`;
  $('out').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; if (S.tab !== 'write') S.edit = null; staff(); });
  if (S.tab === 'write' && r.admin) write(); else if (S.tab === 'reads') reads(); else if (S.tab === 'x') xmails(); else list();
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
  imgEditor($('f-body'));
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
    const b = $('f-save'); b.disabled = true; $('f-msg').textContent = '저장 중…';
    if ((await imgReady()).includes(false)) { b.disabled = false; $('f-msg').textContent = '넣지 못한 이미지가 있어요. 본문을 확인하고 다시 저장해 주세요.'; return; }
    const m = collect();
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

/* ---------- 운영진·강사: 주고받은 메일(학습자 ↔ 고객사 역할) ---------- */
function xmails() {
  const xs = S.st.mailx || [], roles = S.st.roles || [], rmap = {}; roles.forEach(r => { rmap[r.code] = r; });
  const sends = xs.filter(x => x.kind === '보냄').sort(byNew);
  const reps = t => xs.filter(x => x.kind === '답장' && x.thread === t).sort((a, b) => stamp(a) - stamp(b));
  const threads = {}; sends.forEach(x => { (threads[x.thread] = threads[x.thread] || []).push(x); });
  let h = `<p class="sub">학습자(위탁사)와 고객사 인물이 주고받은 메일, 위탁 팀 안이나 고객사 안에서 보낸 메일입니다. 맡은 학습자가 없거나 결석이면 여기서 그 인물로 대신 답장합니다. 🧪는 테스트 계정이 보낸 시험 메일이라 학습자에게 안 보입니다.</p>`;
  h += sends.length ? `<div class="scroll"><table><tr><th>보낸 때</th><th>팀</th><th>보낸 사람</th><th>받는 사람</th><th>역할 카드</th><th>답장</th><th></th></tr>` + sends.map(x => {
    const r = rmap[x.toRole || x.fromRole] || {}, ask = x.toRole && !x.fromRole, last = ask ? reps(x.thread).filter(y => stamp(y) > stamp(x) && y.toName === x.writer).pop() : null;
    const back = ask ? 0 : (threads[x.thread] || []).filter(y => stamp(y) > stamp(x)).length;
    return `<tr><td style="white-space:nowrap">${md(x.date)} ${esc(x.time)}</td><td>${esc(x.team)}</td><td>${x.test ? '🧪 ' : ''}${esc(x.from)}</td><td>${esc(toText(x))}${x.cc ? `<br><small class="sub">참조: ${esc(x.cc)}</small>` : ''}</td>
      <td>${!x.toRole && !x.fromRole ? '–' : r.holder ? esc(r.holder) : '<span class="state">맡은 사람 없음</span>'}</td><td>${!ask ? (back ? `이어진 메일 ${back}통` : '–') : last ? `<span class="vd v${VERDICTS.indexOf(last.verdict)}">${esc(last.verdict || '답장함')}</span> <small class="sub">${esc(last.writer)}</small>` : '<span class="state">대기</span>'}</td>
      <td><button class="ghost small" data-xt="${esc(x.id)}">${ask ? '보기 · 대신 답장' : '보기'}</button></td></tr>`; }).join('') + '</table></div>' : '<div class="box empty">아직 학습자가 보낸 메일이 없습니다.</div>';
  const miss = roles.filter(r => !r.holder);
  h += `<h2>역할 카드 배정 <small class="sub" style="font-size:14px;font-weight:400">시트 '역할' 탭 H열 · ★ 받는 사람 추천은 "내 카드 번호 + 1"</small></h2>
    ${miss.length ? `<div class="msg err">맡은 학습자가 없는 인물 ${miss.length}명: ${esc(miss.map(r => r.code + ' ' + r.person).join(', '))} — 이 인물에게 온 메일은 강사가 답합니다.</div>` : ''}
    <div class="scroll"><table><tr><th>역할</th><th>인물</th><th>고객사 (위탁 팀)</th><th>카드 가진 학습자</th></tr>${roles.map(r => `<tr><td>${esc(r.code)}</td><td>${esc(r.person)} ${esc(r.title)}</td><td>${esc(r.client)} (${esc(r.team)})</td><td>${esc(r.holder || '–')} ${r.holder ? '' : ''}</td></tr>`).join('')}</table></div><div id="xt"></div>`;
  $('pane').innerHTML = h;
  $('pane').querySelectorAll('[data-xt]').forEach(b => b.onclick = () => xthread(b.dataset.xt));
}
function xthread(id) {
  const xs = S.st.mailx || [], x = xs.find(y => y.id === id); if (!x) return;
  const all = xs.filter(y => y.thread === x.thread).sort((a, b) => stamp(a) - stamp(b));
  let h = `<h2>오간 메일 <small class="sub" style="font-size:14px;font-weight:400">${esc(x.team)} · ${esc(x.from)} ↔ ${esc(toText(x))}</small></h2>`;
  h += all.map(m => `<div class="pv" style="margin:10px 0"><div class="sub" style="font-size:13px">${esc(fullTime(m))} · ${m.kind === '보냄' ? '보냄: ' + esc(m.from) + (m.fromRole ? ' (쓴 사람 ' + esc(m.writer) + ')' : '') + ' → ' + esc(toText(m)) : '답장: ' + esc(m.from) + ' (쓴 사람 ' + esc(m.writer) + ')'}</div>
    ${m.cc ? `<div class="sub" style="font-size:13px">참조: ${esc(m.cc)}</div>` : ''}<h3 style="margin:4px 0 8px">${esc(m.subject)}</h3>${m.verdict ? reviewHtml(m) : ''}<div class="body">${renderBody(m.body)}</div></div>`).join('');
  /* 대신 답장은 고객사 인물에게 온 메일에만. 같은 사람이 그 인물에게 보낸 마지막 메일에 답합니다 */
  const last = x.toRole && !x.fromRole ? all.filter(y => y.kind === '보냄' && y.toRole === x.toRole && y.writer === x.writer).pop() : null;
  if (last) h += `<div class="actions"><button id="xr">이 인물로 대신 답장</button></div><div id="replyBox"></div>`;
  $('xt').innerHTML = h;
  $('xt').scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (last) $('xr').onclick = () => {
    S.folder = 'staff';
    replyForm(last);
    $('r-send').onclick = async () => {
      if (!await replyImgs()) return;
      const box = $('replyBox'), vd = box.querySelector('[name=vd]:checked');
      const r = await call({ action: 'mailReply', id: last.id, reply: { verdict: vd ? vd.value : '', reason: $('r-reason').value, change: $('r-change').value, body: $('r-body').value, cc: last.ccOpts ? S.replyCc : !!last.cc } });
      if (!r.ok) { $('r-msg').textContent = r.error; return; }
      await staff('대신 답장을 보냈어요.'); S.tab = 'x'; xthread(id);
    };
  };
}

BG.menu();
BG.meLine($('who'));
start();
