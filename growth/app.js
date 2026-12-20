/* 22일 성장 자기진단 — 학습자: 회차별 입력 + 내 성장 / 운영진·강사: 전체 · 팀별 · 개인별 성장 지표
 * 서버 = 팀 랩업 Apps Script(growth · growthSave · growthAll). API를 비우면 이 브라우저 안 연습 모드. */
const API = 'https://script.google.com/macros/s/AKfycbyrxVyzISqUUpjY7_qi-2BydIHM7CITsTpDh6emj7_KZqivRij13xhCACehnlScAtS0DA/exec';

/* 문항은 「P4P6_성장자기진단_v0.1」과 같게. c = 역량 번호(0~3) */
const COMPS = ['HRD 판단력', 'AI와 일하는 법', '고객과 일하는 법', '과정을 실제로 돌리는 법'];
const ITEMS = [
  [0, '의뢰인이 말한 해결책과 진짜 원인을 근거로 구별할 수 있다.'],
  [0, '대상·과정·NT가 들어간 프로그램 체계도를 근거와 함께 그릴 수 있다.'],
  [0, '측정할 수 있는 학습목표와 L3·L4 지표를 쓸 수 있다.'],
  [1, 'AI에 맡기기 전에 내 기준을 먼저 손으로 세운다.'],
  [1, 'AI 결과에서 받아들일 것과 버릴 것을 이유와 함께 고른다.'],
  [1, '반복하는 일을 내 Skill(GPT·스킬)로 만들어 다시 쓴다.'],
  [2, '인터뷰 질문으로 고객이 처음에 말하지 않은 사정을 끌어낼 수 있다.'],
  [2, '고객 요청과 다른 제안을 고객이 받아들일 말로 바꿀 수 있다.'],
  [2, '5분 안에 내 판단의 이유를 설득력 있게 발표할 수 있다.'],
  [3, '내가 만든 교안으로 다른 사람 앞에서 강의할 수 있다.'],
  [3, '안내·OT·학습자 관리·평가·결과보고까지 운영 순서를 안다.'],
  [3, '운영 중 생긴 문제에 대응하고 다음 차수에 반영할 수 있다.']
].map(([c, t]) => ({ c, t }));
const ROUNDS = [
  { id: 'D1', date: '2026-12-21', label: 'D1 아침 (12/21)' },
  { id: 'D4', date: '2026-12-24', label: 'D4 회고 (12/24)' },
  { id: 'D22', date: '2027-01-25', label: 'D22 최종 발표 날 (1/25)' }
];
const SCALE = ['전혀 못 한다', '도움 받으면 조금', '도움 받으면 할 수 있다', '혼자 할 수 있다', '남을 가르칠 수 있다'];
/* 회차 = 순서가 있는 값이라 한 색의 밝기 단계(옅음 → 짙음). 다크 모드는 따로 고른 단계 */
const RC = ['var(--r1)', 'var(--r2)', 'var(--r3)'];

const $ = id => document.getElementById(id), esc = BG.esc;
const kst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const when = iso => iso ? new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const f1 = v => v == null ? '–' : (Math.round(v * 10) / 10).toFixed(1);
const S = { sel: '', tab: 'all', person: '' };

async function call(body) {
  body = Object.assign({ token: (BG.getLogin() || {}).token }, BG.testDate() ? { asDate: BG.testDate() } : {}, body);
  const r = API ? await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })).json() : demo(body);
  if (r && r.relogin) BG.expired();
  if (r && !r.ok && /알 수 없는 요청/.test(r.error || '')) r.error = '성장 진단 서버가 아직 준비되지 않았습니다. 강사에게 알려 주세요. (랩업 Apps Script를 새 버전으로 배포해야 열립니다)';
  return r;
}

/* ---------- 계산 ---------- */
const comp = (scores, c) => { const v = ITEMS.map((it, i) => it.c === c ? Number(scores[i]) : NaN).filter(n => n >= 1); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const total = scores => { const v = (scores || []).map(Number).filter(n => n >= 1); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const mean = list => { const v = list.filter(n => n != null && !isNaN(n)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
function state(day) {
  return ROUNDS.map((g, i) => { const nx = ROUNDS[i + 1]; return Object.assign({}, g, { state: day < g.date ? 'future' : (nx && day >= nx.date ? 'locked' : 'open') }); });
}
const byRound = (rows, id) => rows.find(x => x.round === id);
const delta = (a, b) => (a == null || b == null) ? '' : (b - a > 0.05 ? `<span class="up">▲ ${(b - a).toFixed(1)}</span>` : b - a < -0.05 ? `<span class="down">▼ ${(a - b).toFixed(1)}</span>` : '<span class="sub">0.0</span>');
/** 처음 값과 마지막 값(빈 회차는 건너뜀) */
const ends = vals => { const v = vals.map((x, i) => [x, i]).filter(p => p[0] != null); return v.length ? [v[0][0], v[v.length - 1][0], v.length] : [null, null, 0]; };

/* ---------- 차트: 1~5점 위의 회차별 점(덤벨) ---------- */
function dumbbell(rows, opt) {
  opt = opt || {};
  const W = opt.w || 640, L = opt.left || 170, R = 46, rh = 34, top = 22, H = top + rows.length * rh + 8;
  const x = v => L + (v - 1) / 4 * (W - L - R);
  let g = '';
  for (let v = 1; v <= 5; v++) g += `<line class="gl" x1="${x(v)}" x2="${x(v)}" y1="${top - 6}" y2="${H - 6}"/><text class="ax" x="${x(v)}" y="12" text-anchor="middle">${v}</text>`;
  rows.forEach((r, i) => {
    const y = top + i * rh + rh / 2, pts = r.vals.map((v, k) => [v, k]).filter(p => p[0] != null);
    g += `<text x="0" y="${y + 4}" font-size="13" font-weight="600">${esc(r.label)}</text>`;
    if (pts.length > 1) { const xs = pts.map(p => x(p[0])); g += `<line x1="${Math.min(...xs)}" x2="${Math.max(...xs)}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/>`; }
    pts.forEach(([v, k]) => {
      const tip = `${r.label}\n${ROUNDS[k].id} · ${f1(v)}점${r.ns ? ` · ${r.ns[k]}명` : ''}`;
      g += `<circle cx="${x(v)}" cy="${y}" r="7" style="fill:${RC[k]}"/><circle class="hit" cx="${x(v)}" cy="${y}" r="14" data-tip="${esc(tip)}"/>`;
    });
    if (pts.length) { const last = pts[pts.length - 1]; g += `<text x="${W - R + 12}" y="${y + 4}" font-size="12.5" font-weight="700">${f1(last[0])}</text>`; }
  });
  return `<div class="chart">${opt.title ? `<div style="font-weight:700;font-size:14px;margin:0 0 4px">${esc(opt.title)}</div>` : ''}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.title || '성장 지표')}">${g}</svg></div>`;
}
const legend = () => `<div class="legend">${ROUNDS.map((g, k) => `<span><b style="background:${RC[k]}"></b>${esc(g.label)}</span>`).join('')}<span>오른쪽 숫자 = 가장 최근 회차</span></div>`;
function wireTips(root) {
  const tip = $('tip');
  root.querySelectorAll('[data-tip]').forEach(el => {
    el.addEventListener('mouseenter', () => { tip.textContent = el.dataset.tip; tip.style.display = 'block'; });
    el.addEventListener('mousemove', e => { tip.style.left = (e.clientX + 12) + 'px'; tip.style.top = (e.clientY + 12) + 'px'; });
    el.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  });
}
/** 한 사람(또는 평균)의 회차별 점수 배열 3개 → 역량 차트 + 문항 표 */
function personView(list, opt) {
  opt = opt || {};
  const sc = ROUNDS.map(g => (byRound(list, g.id) || {}).scores || null);
  const crow = COMPS.map((c, ci) => ({ label: c, vals: sc.map(s => s ? comp(s, ci) : null) }));
  crow.push({ label: '전체 평균', vals: sc.map(s => s ? total(s) : null) });
  let h = legend() + dumbbell(crow, { title: opt.title || '역량별 평균' });
  h += `<div class="scroll"><table><tr><th>#</th><th>문항</th>${ROUNDS.map(g => `<th class="num">${g.id}</th>`).join('')}<th class="num">변화</th>${opt.cmp ? `<th class="num">${esc(opt.cmp.label)}</th>` : ''}</tr>`;
  ITEMS.forEach((it, i) => {
    const v = sc.map(s => s ? Number(s[i]) : null), [a, b, n] = ends(v);
    if (i === 0 || ITEMS[i - 1].c !== it.c) h += `<tr><td colspan="${6 + (opt.cmp ? 1 : 0)}" style="background:var(--tint);font-weight:700">${it.c + 1}. ${esc(COMPS[it.c])}</td></tr>`;
    h += `<tr><td>${i + 1}</td><td>${esc(it.t)}</td>${v.map(x => `<td class="num">${x == null ? '·' : (opt.avg ? f1(x) : x)}</td>`).join('')}<td class="num">${n > 1 ? delta(a, b) : ''}</td>${opt.cmp ? `<td class="num">${f1(opt.cmp.vals[i])}</td>` : ''}</tr>`;
  });
  h += '</table></div>';
  const fin = byRound(list, 'D22');
  if (fin && (fin.best || fin.evidence || fin.note)) h += `<div class="box"><b>가장 많이 오른 문항</b> ${esc(fin.best ? fin.best + '번 ' + (ITEMS[fin.best - 1] || {}).t : '–')}<br><b>그 증거 산출물</b> ${esc(fin.evidence || '–')}${fin.note ? `<br><b>한 줄</b> ${esc(fin.note)}` : ''}</div>`;
  return h;
}

/* ---------- 연습 모드 ---------- */
const DK = 'baeumgyeol-growth-demo';
function demo(b) {
  const db = JSON.parse(localStorage.getItem(DK) || '[]'), put = () => localStorage.setItem(DK, JSON.stringify(db));
  const w = BG.demoWho(b.token); if (!w) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
  const day = BG.testDate() || kst();
  if (b.action === 'growthAll') { const roster = {}; ['1팀', '2팀', '3팀', '4팀'].forEach(t => roster[t] = BG.demoMembers(t)); return { ok: true, roster, rounds: state(day), rows: db }; }
  if (w.kind !== 'learner') return { ok: false, error: '학습자 계정으로 들어와야 쓸 수 있습니다.' };
  if (b.action === 'growth') {
    const avg = {}; ROUNDS.forEach(g => { const r = db.filter(x => x.round === g.id); avg[g.id] = { all: avgOf(r), team: avgOf(r.filter(x => x.team === w.team)), n: r.length, teamN: r.filter(x => x.team === w.team).length }; });
    return { ok: true, me: w.name, team: w.team, today: day, rounds: state(day), mine: db.filter(x => x.name === w.name), avg };
  }
  if (b.action === 'growthSave') {
    const g = state(day).find(x => x.id === b.round);
    if (!g || g.state === 'future') return { ok: false, error: '아직 열리지 않은 회차입니다.' };
    if (g.state === 'locked' && !w.test) return { ok: false, error: '다음 회차가 열려 잠겼습니다.' };
    const i = db.findIndex(x => x.name === w.name && x.round === b.round), row = { round: b.round, team: w.team, name: w.name, scores: b.scores, best: b.best || '', evidence: b.evidence || '', note: b.note || '', savedAt: new Date().toISOString() };
    if (i >= 0) db[i] = row; else db.push(row); put(); return { ok: true, round: b.round, savedAt: row.savedAt };
  }
  return { ok: false, error: '알 수 없는 요청입니다.' };
}
function avgOf(list) { return ITEMS.map((_, i) => mean(list.map(x => Number(x.scores[i])).filter(n => n >= 1))); }

/* ---------- 시작 ---------- */
async function start() {
  const L = BG.getLogin();
  if (!L) { $('out').innerHTML = '<div class="box">로그인하면 내 성장 진단이 열립니다.</div>'; return; }
  return L.kind === 'learner' ? learner() : staff();
}
window.addEventListener('bg-login', start);

/* ---------- 학습자 ---------- */
async function learner(msg) {
  const r = await call({ action: 'growth' });
  if (!r.ok) { $('out').innerHTML = `<div class="msg err">${esc(r.error)}</div>`; return; }
  S.r = r;
  const rs = r.rounds || state(r.today || kst()), L = BG.getLogin();
  if (!S.sel || !rs.some(g => g.id === S.sel && g.state !== 'future')) S.sel = (rs.find(g => g.state === 'open') || rs.filter(g => g.state !== 'future').pop() || rs[0]).id;
  const g = rs.find(x => x.id === S.sel), mine = byRound(r.mine, S.sel), prevIdx = ROUNDS.findIndex(x => x.id === S.sel) - 1;
  const prev = prevIdx >= 0 ? byRound(r.mine, ROUNDS[prevIdx].id) : null;
  const can = g.state === 'open' || (g.state === 'locked' && L && L.test);
  let h = `<h1>22일 성장 진단</h1>
    <p class="sub">같은 12문항을 세 번 체크합니다. 점수는 평가에 들어가지 않고, 22일 뒤의 나를 처음의 나와 비교하는 데만 씁니다. 지금 내 모습 그대로 고르세요.</p>
    <div class="tabs">${rs.map(x => `<button class="small ${x.id === S.sel ? '' : 'ghost'}" data-r="${x.id}" ${x.state === 'future' ? 'disabled' : ''}>${esc(x.label)}${byRound(r.mine, x.id) ? ' ✓' : ''}<span class="state ${x.state}">${x.state === 'open' ? '지금' : x.state === 'locked' ? '잠김' : x.date.slice(5).replace('-', '/') + ' 열림'}</span></button>`).join('')}</div>`;
  if (msg) h += `<div class="msg ${msg.ok ? 'ok' : 'err'}">${esc(msg.text)}</div>`;
  h += `<div class="box"><div class="scale">1 = ${SCALE[0]} · 2 = ${SCALE[1]} · 3 = ${SCALE[2]} · 4 = ${SCALE[3]} · 5 = ${SCALE[4]}</div>`;
  if (prev) h += `<p class="sub" style="margin:8px 0 0">파란 밑줄 = ${esc(ROUNDS[prevIdx].id)}에 고른 점수</p>`;
  let last = -1;
  ITEMS.forEach((it, i) => {
    if (it.c !== last) { h += `<div class="grp"><i>${it.c + 1}</i>${esc(COMPS[it.c])}</div>`; last = it.c; }
    const v = mine ? Number(mine.scores[i]) : 0, pv = prev ? Number(prev.scores[i]) : 0;
    h += `<div class="q"><p>${i + 1}. ${esc(it.t)}</p><div class="sc" role="radiogroup" aria-label="${i + 1}번">${[1, 2, 3, 4, 5].map(n => `<label title="${SCALE[n - 1]}"><input type="radio" name="q${i}" value="${n}" ${v === n ? 'checked' : ''} ${can ? '' : 'disabled'}><span class="${pv === n ? 'prev' : ''}">${n}</span></label>`).join('')}</div></div>`;
  });
  if (S.sel === 'D22') {
    h += `<div class="row" style="margin-top:10px"><div><label>가장 많이 오른 문항 <small>D1과 비교해서</small></label><select id="best" ${can ? '' : 'disabled'}><option value="">고르기</option>${ITEMS.map((it, i) => `<option value="${i + 1}" ${mine && String(mine.best) === String(i + 1) ? 'selected' : ''}>${i + 1}. ${esc(it.t.slice(0, 30))}</option>`).join('')}</select></div>
      <div><label>그 증거가 된 산출물</label><input id="evi" value="${esc(mine ? mine.evidence : '')}" placeholder="예: 1/19 파일럿 교안, Gate② 시연 기록" ${can ? '' : 'disabled'}></div></div>
      <label>한 줄 <small>선택 · 22일 동안 가장 크게 달라진 것</small></label><input id="note" value="${esc(mine ? mine.note : '')}" ${can ? '' : 'disabled'}>`;
  }
  h += `<div class="actions">${can ? `<button id="save">${mine ? '고쳐서 저장' : '저장'}</button>` : ''}<span class="sub" id="smsg">${mine ? '저장함 ' + when(mine.savedAt) : ''}${g.state === 'locked' ? ' · 다음 회차가 열려 이 회차는 고칠 수 없습니다' : ''}</span></div></div>`;
  const done = r.mine.length;
  h += `<h2>내 성장 ${done ? `<span class="sub" style="font-size:14px;font-weight:400">${done}회 체크함</span>` : ''}</h2>`;
  if (!done) h += '<p class="empty">저장하면 여기에 내 점수가 그려집니다. D4와 D22를 체크하면 변화가 보입니다.</p>';
  else {
    const lastR = ROUNDS.filter(x => byRound(r.mine, x.id)).pop(), av = (r.avg || {})[lastR.id] || {};
    h += personView(r.mine, { title: '내 역량별 평균', cmp: av.teamN > 1 ? { label: `우리 팀 ${lastR.id} 평균 (${av.teamN}명)`, vals: av.team } : null });
  }
  $('out').innerHTML = h;
  wireTips($('out'));
  $('out').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { S.sel = b.dataset.r; learner(); });
  if ($('save')) $('save').onclick = save;
}
async function save() {
  const scores = ITEMS.map((_, i) => { const x = document.querySelector(`input[name=q${i}]:checked`); return x ? Number(x.value) : null; });
  const miss = scores.map((v, i) => v ? 0 : i + 1).filter(Boolean);
  if (miss.length) { $('smsg').textContent = `${miss.join(', ')}번을 골라 주세요.`; return; }
  const body = { action: 'growthSave', round: S.sel, scores };
  if (S.sel === 'D22') Object.assign(body, { best: $('best').value, evidence: $('evi').value.trim(), note: $('note').value.trim() });
  $('save').disabled = true; $('smsg').textContent = '저장하는 중…';
  const r = await call(body);
  if (!r.ok) { $('save').disabled = false; $('smsg').textContent = r.error; return; }
  learner({ ok: true, text: `${S.sel} 진단을 저장했어요.` });
}

/* ---------- 운영진 · 강사 ---------- */
async function staff() {
  const r = await call({ action: 'growthAll' });
  if (!r.ok) { $('out').innerHTML = `<div class="msg err">${esc(r.error)}</div>`; return; }
  S.st = r;
  const tabs = [['all', '전체'], ['team', '팀별'], ['person', '개인별'], ['status', '체크 현황']];
  let h = `<h1>22일 성장 지표</h1><p class="sub">학습자가 D1 · D4 · D22에 스스로 고른 1~5점입니다. 평가 점수가 아니라 변화를 보는 자료입니다. 점에 마우스를 올리면 값과 인원이 나옵니다.</p>
    <div class="tabs">${tabs.map(([k, t]) => `<button class="small ${S.tab === k ? '' : 'ghost'}" data-t="${k}">${t}</button>`).join('')}<button class="small ghost" id="csv">CSV 받기</button></div><div id="pane"></div>`;
  $('out').innerHTML = h;
  $('out').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { S.tab = b.dataset.t; staff(); });
  $('csv').onclick = csv;
  pane();
}
function people() { const r = S.st; return Object.keys(r.roster).flatMap(t => r.roster[t].map(n => ({ team: t, name: n }))); }
function avgRows(rows) {
  /* 회차별로 평균 낸 가짜 한 사람 → personView에 넣습니다 */
  return ROUNDS.map(g => { const l = rows.filter(x => x.round === g.id); return l.length ? { round: g.id, scores: avgOf(l), n: l.length } : null; }).filter(Boolean);
}
function compRows(rows, labelFn) {
  return COMPS.map((c, ci) => ({ label: labelFn ? labelFn(c) : c, vals: ROUNDS.map(g => { const l = rows.filter(x => x.round === g.id); return l.length ? mean(l.map(x => comp(x.scores, ci))) : null; }), ns: ROUNDS.map(g => rows.filter(x => x.round === g.id).length) }));
}
function pane() {
  const r = S.st, rows = r.rows || [], P = people();
  let h = '';
  if (S.tab === 'all') {
    const ns = ROUNDS.map(g => rows.filter(x => x.round === g.id).length);
    h += `<div class="cards4">${COMPS.map((c, ci) => { const v = ROUNDS.map(g => { const l = rows.filter(x => x.round === g.id); return l.length ? mean(l.map(x => comp(x.scores, ci))) : null; }); const [a, b, n] = ends(v); return `<div class="c"><small>${ci + 1}. ${esc(c)}</small><b>${f1(b)}</b><span>${n > 1 ? `처음 ${f1(a)} → ${delta(a, b)}` : '한 회차만 있음'}</span></div>`; }).join('')}</div>`;
    h += `<p class="sub">체크한 사람: ${ROUNDS.map((g, k) => `${g.id} ${ns[k]}/${P.length}명`).join(' · ')}</p>`;
    h += rows.length ? personView(avgRows(rows), { title: '전체 평균 · 역량별', avg: true }) : '<p class="empty">아직 체크한 사람이 없습니다.</p>';
  }
  if (S.tab === 'team') {
    h += legend();
    h += `<div class="cards4" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))">${Object.keys(r.roster).map(t => `<div>${dumbbell(compRows(rows.filter(x => x.team === t)), { title: `${t} · ${r.roster[t].length}명`, left: 150, w: 440 })}</div>`).join('')}</div>`;
    h += `<h2>팀 × 역량 · 처음 → 최근</h2><div class="scroll"><table><tr><th>팀</th>${COMPS.map(c => `<th class="num">${esc(c)}</th>`).join('')}<th class="num">전체</th></tr>${Object.keys(r.roster).map(t => {
      const tr = rows.filter(x => x.team === t), cell = vals => { const [a, b, n] = ends(vals); return `<td class="num">${n ? `${f1(a)} → ${f1(b)} ${n > 1 ? delta(a, b) : ''}` : '·'}</td>`; };
      return `<tr><td>${esc(t)}</td>${compRows(tr).map(x => cell(x.vals)).join('')}${cell(ROUNDS.map(g => { const l = tr.filter(x => x.round === g.id); return l.length ? mean(l.map(x => total(x.scores))) : null; }))}</tr>`; }).join('')}</table></div>`;
  }
  if (S.tab === 'person') {
    if (!S.person || !P.some(p => p.name === S.person)) S.person = (P.find(p => rows.some(x => x.name === p.name)) || P[0] || {}).name || '';
    h += `<div class="row"><div><label>사람</label><select id="who2">${Object.keys(r.roster).map(t => `<optgroup label="${esc(t)}">${r.roster[t].map(n => `<option ${n === S.person ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}</select></div></div>`;
    const mine = rows.filter(x => x.name === S.person), me = P.find(p => p.name === S.person) || {};
    const teamAvg = avgOf(rows.filter(x => x.team === me.team && x.round === (ROUNDS.filter(g => mine.some(m => m.round === g.id)).pop() || {}).id));
    h += mine.length ? personView(mine, { title: `${S.person} · ${me.team || ''}`, cmp: { label: '같은 팀 같은 회차 평균', vals: teamAvg } }) : '<p class="empty">이 사람은 아직 체크하지 않았습니다.</p>';
    h += `<h2>모든 사람 · 역량별 처음 → 최근</h2><div class="scroll"><table><tr><th>팀 · 이름</th>${COMPS.map(c => `<th class="num">${esc(c)}</th>`).join('')}<th class="num">전체</th><th class="num">체크</th></tr>${P.map(p => {
      const l = rows.filter(x => x.name === p.name), sc = ROUNDS.map(g => (byRound(l, g.id) || {}).scores || null);
      const cell = vals => { const [a, b, n] = ends(vals); return `<td class="num">${n ? `${f1(a)} → ${f1(b)} ${n > 1 ? delta(a, b) : ''}` : '·'}</td>`; };
      return `<tr><td><a href="#" data-p="${esc(p.name)}">${esc(p.team)} · ${esc(p.name)}</a></td>${COMPS.map((c, ci) => cell(sc.map(s => s ? comp(s, ci) : null))).join('')}${cell(sc.map(s => s ? total(s) : null))}<td class="num">${ROUNDS.map(g => byRound(l, g.id) ? g.id : '').filter(Boolean).join(' ') || '·'}</td></tr>`; }).join('')}</table></div>`;
  }
  if (S.tab === 'status') {
    h += `<div class="scroll"><table><tr><th>팀 · 이름</th>${ROUNDS.map(g => `<th class="num">${esc(g.label)}</th>`).join('')}</tr>${P.map(p => `<tr><td>${esc(p.team)} · ${esc(p.name)}</td>${ROUNDS.map(g => { const x = rows.find(y => y.name === p.name && y.round === g.id); return `<td class="num">${x ? '✓ <span class="by">' + when(x.savedAt) + '</span>' : (r.rounds.find(z => z.id === g.id) || {}).state === 'future' ? '' : '<span style="color:var(--bad)">·</span>'}</td>`; }).join('')}</tr>`).join('')}</table></div>`;
  }
  $('pane').innerHTML = h;
  wireTips($('pane'));
  if ($('who2')) $('who2').onchange = () => { S.person = $('who2').value; pane(); };
  $('pane').querySelectorAll('[data-p]').forEach(a => a.onclick = e => { e.preventDefault(); S.person = a.dataset.p; pane(); window.scrollTo(0, 0); });
}
function csv() {
  const rows = S.st.rows || [], q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const head = ['회차', '팀', '이름', ...ITEMS.map((_, i) => 'Q' + (i + 1)), ...COMPS, '전체', '가장 오른 문항', '증거 산출물', '한 줄', '저장시각'];
  const lines = [head.map(q).join(',')].concat(rows.map(x => [x.round, x.team, x.name, ...ITEMS.map((_, i) => x.scores[i]), ...COMPS.map((_, ci) => f1(comp(x.scores, ci))), f1(total(x.scores)), x.best, x.evidence, x.note, x.savedAt].map(q).join(',')));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' })); a.download = '22일_성장진단_' + kst() + '.csv'; a.click();
}

BG.menu();
BG.meLine($('who'));
start();
