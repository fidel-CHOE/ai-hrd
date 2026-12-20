/* 주차별 상호평가 — 학습자: 그 주 설문 + 팀원 점수(합 100)·피드백, 운영진이 공개한 내 강점 보기
 * 운영진·강사: 요약(이상 신호 · 인사이트) · 개인별 점수 · 팀 진행 · 강점 검토(고쳐 쓰기 · 공개) · 운영진만 · 제출 현황 · CSV
 * 서버 = 팀 랩업 Apps Script(peer · peerSave · peerAll · peerReview). API를 비우면 이 브라우저 안 연습 모드. */
const API = 'https://script.google.com/macros/s/AKfycbyrxVyzISqUUpjY7_qi-2BydIHM7CITsTpDh6emj7_KZqivRij13xhCACehnlScAtS0DA/exec';

/* 화면이 쓰는 기본 회차(연습 모드용). 실제 회차는 서버(설정 PEER_DATES)가 줍니다 */
const DEMO_DATES = ['2026-12-24', '2027-01-08', '2027-01-15', '2027-01-22'];
const T5 = ['많이 막혔다', '조금 막혔다', '보통', '잘 됐다', '아주 잘 됐다'];

const $ = id => document.getElementById(id), esc = BG.esc;
const kst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const when = iso => iso ? new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const f2 = v => v == null || isNaN(v) ? '–' : (Math.round(v * 100) / 100).toFixed(2);
const f1 = v => v == null || isNaN(v) ? '–' : (Math.round(v * 10) / 10).toFixed(1);
const mean = l => { const v = l.filter(n => n != null && !isNaN(n)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const nl = s => esc(s).replace(/\n/g, '<br>');
const S = { sel: '', tab: 'sum', round: '', person: '', rvRound: '' };

async function call(body) {
  body = Object.assign({ token: (BG.getLogin() || {}).token }, BG.testDate() ? { asDate: BG.testDate() } : {}, body);
  const r = API ? await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })).json() : demo(body);
  if (r && r.relogin) BG.expired();
  if (r && !r.ok && /알 수 없는 요청/.test(r.error || '')) r.error = '상호평가 서버가 아직 준비되지 않았습니다. 강사에게 알려 주세요. (랩업 Apps Script를 새 버전으로 배포해야 열립니다)';
  return r;
}
const stLabel = g => g.state === 'open' ? '지금' : g.state === 'late' ? '늦게 내기' : g.state === 'locked' ? '닫힘' : `${md(g.date)} 저녁 열림`;

/* ---------- 연습 모드 ---------- */
const DK = 'baeumgyeol-peer-demo';
const md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
function demoRounds(now) {
  return DEMO_DATES.map((d, i) => {
    const open = new Date(d + 'T17:50:00+09:00').getTime(), nx = DEMO_DATES[i + 1];
    const lock = nx ? new Date(nx + 'T17:50:00+09:00').getTime() : new Date('2027-01-26T23:59:00+09:00').getTime();
    const due = open + 3 * 864e5;
    return { id: 'W' + (i + 1), date: d, label: `${i + 1}주차 · ${md(d)}`, open: new Date(open).toISOString(), due: new Date(due).toISOString(), lock: new Date(lock).toISOString(),
      state: now < open ? 'future' : now < lock ? (now > due ? 'late' : 'open') : 'locked' };
  });
}
function demo(b) {
  const db = JSON.parse(localStorage.getItem(DK) || '{"subs":[],"gives":[]}'), put = () => localStorage.setItem(DK, JSON.stringify(db));
  const w = BG.demoWho(b.token); if (!w) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
  const td = BG.testDate(), now = td ? new Date(td + 'T23:00:00+09:00').getTime() : Date.now();
  const rounds = demoRounds(now);
  if (b.action === 'peerAll') { const roster = {}; ['1팀', '2팀', '3팀', '4팀'].forEach(t => roster[t] = BG.demoMembers(t)); return { ok: true, roster, rounds: demoRounds(Date.now()), subs: db.subs, gives: db.gives }; }
  if (b.action === 'peerReview') {
    (b.items || []).forEach(it => { const g = db.gives.find(x => x.key === it.key); if (g) Object.assign(g, { pubText: it.text, pub: !!it.pub, by: w.name, at: new Date().toISOString() }); });
    put(); return { ok: true, n: (b.items || []).length };
  }
  if (w.kind !== 'learner') return { ok: false, error: '학습자 계정으로 들어와야 쓸 수 있습니다.' };
  const mates = BG.demoMembers(w.team).filter(n => n !== w.name);
  if (b.action === 'peer') return { ok: true, me: w.name, team: w.team, mates, rounds, mine: db.subs.filter(x => x.name === w.name),
    given: db.gives.filter(x => x.from === w.name), received: db.gives.filter(x => x.to === w.name && x.pub).map(x => ({ round: x.round, text: x.pubText || x.good })) };
  if (b.action === 'peerSave') {
    const g = rounds.find(x => x.id === b.round);
    if (!g || g.state === 'future') return { ok: false, error: '아직 열리지 않은 주차입니다.' };
    if (g.state === 'locked' && !w.test) return { ok: false, error: '다음 주차가 열려 닫혔습니다.' };
    const sum = (b.gives || []).reduce((s, x) => s + Number(x.score), 0);
    if (mates.length && sum !== 100) return { ok: false, error: '팀원 점수의 합이 100이 되어야 합니다.' };
    const old = db.subs.find(x => x.name === w.name && x.round === b.round), now2 = new Date().toISOString();
    const row = { round: b.round, team: w.team, name: w.name, team5: b.team5, good: b.good, bad: b.bad, toStaff: b.toStaff, hard: b.hard, meet: !!b.meet, savedAt: now2, firstAt: old ? old.firstAt : now2, late: old ? old.late : g.state === 'late' };
    if (old) Object.assign(old, row); else db.subs.push(row);
    (b.gives || []).forEach(x => {
      const key = b.round + '|' + w.name + '|' + x.name, o = db.gives.find(y => y.key === key), changed = !o || o.good !== x.good;
      const r2 = { key, round: b.round, team: w.team, from: w.name, to: x.name, score: Number(x.score), good: x.good, wish: x.wish };
      if (o) Object.assign(o, r2, changed ? { pubText: '', pub: false, by: '', at: '' } : {}); else db.gives.push(Object.assign(r2, { pubText: '', pub: false }));
    });
    put(); return { ok: true, round: b.round, savedAt: now2 };
  }
  return { ok: false, error: '알 수 없는 요청입니다.' };
}

/* ---------- 시작 ---------- */
async function start() {
  const L = BG.getLogin();
  if (!L) { $('out').innerHTML = '<div class="box">로그인하면 이번 주 상호평가가 열립니다.</div>'; return; }
  return L.kind === 'learner' ? learner() : staff();
}
window.addEventListener('bg-login', start);

/* ---------- 학습자 ---------- */
async function learner(msg) {
  const r = await call({ action: 'peer' });
  if (!r.ok) { $('out').innerHTML = `<div class="msg err">${esc(r.error)}</div>`; return; }
  S.r = r;
  const rs = r.rounds, L = BG.getLogin();
  const live = rs.filter(g => g.state === 'open' || g.state === 'late');
  if (!S.sel || !rs.some(g => g.id === S.sel && g.state !== 'future')) S.sel = (live[0] || rs.filter(g => g.state !== 'future').pop() || rs[0]).id;
  const g = rs.find(x => x.id === S.sel), mine = r.mine.find(x => x.round === S.sel) || null;
  const can = g.state === 'open' || g.state === 'late' || (g.state === 'locked' && L && L.test);
  const given = {}; r.given.filter(x => x.round === S.sel).forEach(x => { given[x.to] = x; });
  const dis = can ? '' : 'disabled';
  let h = `<h1>주차별 상호평가</h1>
    <p class="sub">매주 마지막 수업일 저녁 랩업이 끝나면 열립니다. 5분이면 됩니다. <b>다른 학습자는 내 답을 볼 수 없고</b>, 운영진·강사만 봅니다. 평가 점수에 들어가지 않습니다. 말로 꺼내기 어려운 일을 운영진이 알아채고, 잘 드러나지 않는 팀원의 강점을 찾아 주려는 자리입니다.</p>
    <div class="tabs">${rs.map(x => `<button class="small ${x.id === S.sel ? '' : 'ghost'}" data-r="${x.id}" ${x.state === 'future' ? 'disabled' : ''}>${esc(x.label)}${r.mine.some(m => m.round === x.id) ? ' ✓' : ''}<span class="state ${x.state === 'open' || x.state === 'late' ? 'open' : ''}">${stLabel(x)}</span></button>`).join('')}</div>`;
  if (msg) h += `<div class="msg ${msg.ok ? 'ok' : 'err'}">${esc(msg.text)}</div>`;
  if (g.state === 'future') h += `<div class="box">이 주차는 ${esc(md(g.date))} 저녁에 열립니다.</div>`;
  else {
    h += `<div class="box">`;
    if (g.state === 'late') h += `<div class="msg err" style="margin-top:0">마감(${esc(when(g.due))})이 지났어요. 지금 내도 받지만 '늦게 냄'으로 표시됩니다.</div>`;
    h += `<label><span class="qn">1</span>이번 주 우리 팀 프로젝트는 잘 진행되었나요?</label>
      <div class="sc" role="radiogroup" aria-label="1번 팀 진행" style="margin:4px 0 2px">${[1, 2, 3, 4, 5].map(n => `<label title="${T5[n - 1]}"><input type="radio" name="t5" value="${n}" ${mine && Number(mine.team5) === n ? 'checked' : ''} ${dis}><span>${n}</span></label>`).join('')}</div>
      <div class="anchors"><span>1 많이 막혔다</span><span>3 보통</span><span>5 아주 잘 됐다</span></div>
      <label><span class="qn">2</span>이번 주 우리 팀이 가장 잘한 부분은? <small>한두 문장</small></label><textarea id="good" rows="2" ${dis}>${esc(mine ? mine.good : '')}</textarea>
      <label><span class="qn">3</span>이번 주 가장 아쉬웠던 부분, 바뀌었으면 하는 부분은? <small>한두 문장</small></label><textarea id="bad" rows="2" ${dis}>${esc(mine ? mine.bad : '')}</textarea>
      <label><span class="qn">4</span>운영진·강사에게 제안하고 싶은 것 <small>선택</small></label><textarea id="toStaff" rows="2" ${dis}>${esc(mine ? mine.toStaff : '')}</textarea>
      <h2 style="margin-top:22px"><span class="qn">5</span>팀원 평가 · 피드백</h2>
      <p class="sub">나를 뺀 팀원에게 이번 주 점수를 나눠 주세요. <b>합이 100</b>이 되어야 합니다. 상대가 다음 주에 더 잘하길 바라는 만큼 써 주세요.</p>
      <p class="lock">· <b>고마웠던 점·강점</b>은 운영진이 확인한 뒤 <b>이름 없이</b> 그 사람에게 전해질 수 있어요.<br>· 점수와 <b>바라는 점</b>은 운영진·강사만 봅니다. 상대에게 공개되지 않습니다.</p>`;
    if (!r.mates.length) h += '<p class="empty">같은 팀원이 명단에 없습니다. 강사에게 알려 주세요.</p>';
    r.mates.forEach((n, i) => {
      const x = given[n] || {};
      h += `<div class="mate"><div class="hd"><b>${esc(r.team)} · ${esc(n)}</b><span class="pt"><input type="number" inputmode="numeric" min="0" max="100" step="1" class="score" data-i="${i}" value="${x.score != null ? x.score : ''}" aria-label="${esc(n)} 점수" ${dis}> 점</span></div>
        <label>고마웠던 점·강점 <small>이번 주에 본 구체적인 장면 하나</small></label><textarea class="mg" data-i="${i}" rows="2" ${dis}>${esc(x.good || '')}</textarea>
        <label>다음 주에 바라는 점 <small>선택 · 운영진만 봄</small></label><textarea class="mw" data-i="${i}" rows="2" ${dis}>${esc(x.wish || '')}</textarea></div>`;
    });
    if (r.mates.length) h += `<div class="sum" id="sum"></div>`;
    h += `<div class="box private" style="margin-top:16px"><label style="margin-top:0"><span class="qn">6</span>팀 안에서 말하기 어려운 일이 있으면 적어 주세요. <small>선택 · 운영진만 봄</small></label>
      <textarea id="hard" rows="2" ${dis} placeholder="없으면 비워 두세요">${esc(mine ? mine.hard : '')}</textarea>
      <label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" id="meet" style="width:auto" ${mine && mine.meet ? 'checked' : ''} ${dis}> 운영진과 따로 이야기하고 싶어요</label></div>`;
    h += `<div class="actions">${can ? `<button id="save">${mine ? '고쳐서 내기' : '내기'}</button>` : ''}<span class="sub" id="smsg">${mine ? '냄 ' + when(mine.savedAt) + (mine.late ? ' · 늦게 냄' : '') : ''}${g.state === 'locked' ? ' · 다음 주차가 열려 고칠 수 없습니다' : can ? ' · 이 주차가 닫히기 전까지 고칠 수 있어요' : ''}</span></div></div>`;
  }
  h += `<h2>내가 받은 강점</h2>`;
  if (!r.received.length) h += '<p class="empty">팀원이 남긴 강점은 운영진이 확인한 뒤 여기에 이름 없이 모입니다.</p>';
  else rs.forEach(x => { const l = r.received.filter(y => y.round === x.id); if (l.length) h += `<p class="sub" style="margin:10px 0 2px;font-weight:700">${esc(x.label)}</p>${l.map(y => `<div class="recv">${nl(y.text)}</div>`).join('')}`; });
  $('out').innerHTML = h;
  $('out').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { S.sel = b.dataset.r; learner(); });
  $('out').querySelectorAll('.score').forEach(el => el.oninput = sumUp);
  sumUp();
  if ($('save')) $('save').onclick = save;
}
function sumUp() {
  const el = $('sum'); if (!el) return;
  const v = [...document.querySelectorAll('.score')].map(x => x.value === '' ? null : Number(x.value));
  const s = v.reduce((a, b) => a + (b || 0), 0), empty = v.filter(x => x == null).length;
  el.className = 'sum ' + (s === 100 && !empty ? 'ok' : 'bad');
  el.innerHTML = `<span>합계 ${s} / 100</span><span class="lock">${s === 100 && !empty ? '맞아요' : empty ? `${empty}명 남음` : s > 100 ? `${s - 100}점 넘음` : `${100 - s}점 남음`}</span>`;
}
async function save() {
  const r = S.r, t5 = document.querySelector('input[name=t5]:checked');
  const gives = r.mates.map((n, i) => ({ name: n, score: document.querySelector(`.score[data-i="${i}"]`).value, good: document.querySelector(`.mg[data-i="${i}"]`).value.trim(), wish: document.querySelector(`.mw[data-i="${i}"]`).value.trim() }));
  const say = t => { $('smsg').textContent = t; };
  if (!t5) return say('1번을 골라 주세요.');
  if (!$('good').value.trim() || !$('bad').value.trim()) return say('2번 · 3번을 써 주세요. 한 문장이면 됩니다.');
  if (gives.some(x => x.score === '' || !(Number(x.score) >= 0 && Number(x.score) <= 100) || !Number.isInteger(Number(x.score)))) return say('팀원 점수를 0~100 정수로 모두 써 주세요.');
  if (r.mates.length && gives.reduce((s, x) => s + Number(x.score), 0) !== 100) return say('팀원 점수의 합이 100이 되어야 합니다.');
  const miss = gives.filter(x => !x.good).map(x => x.name);
  if (miss.length) return say(`${miss.join(', ')} 님의 고마웠던 점·강점을 써 주세요.`);
  $('save').disabled = true; say('내는 중…');
  const res = await call({ action: 'peerSave', round: S.sel, team5: Number(t5.value), good: $('good').value.trim(), bad: $('bad').value.trim(), toStaff: $('toStaff').value.trim(),
    hard: $('hard').value.trim(), meet: $('meet').checked, gives: gives.map(x => Object.assign(x, { score: Number(x.score) })) });
  if (!res.ok) { $('save').disabled = false; return say(res.error); }
  learner({ ok: true, text: `${(r.rounds.find(x => x.id === S.sel) || {}).label} 상호평가를 냈어요. 고마워요.` });
  window.scrollTo(0, 0);
}

/* ---------- 운영진 · 강사: 계산 ---------- */
function people() { const r = S.st; return Object.keys(r.roster).flatMap(t => r.roster[t].map(n => ({ team: t, name: n }))); }
function inRoster(n) { return people().some(p => p.name === n); }
/** 한 주차 · 한 사람이 받은 점수 → 합 · 지수(1.0 = 균등 몫) · 편차 */
function recv(round, p) {
  const n = (S.st.roster[p.team] || []).length, exp = n > 1 ? 100 / (n - 1) : null;
  const l = S.st.gives.filter(x => x.round === round && x.to === p.name && inRoster(x.from));
  if (!l.length || !exp) return null;
  const sc = l.map(x => x.score), avg = mean(sc);
  return { sum: sc.reduce((a, b) => a + b, 0), k: l.length, exp, idx: avg / exp, spread: Math.max(...sc) - Math.min(...sc), list: l };
}
function liveRounds() { return S.st.rounds.filter(g => g.state !== 'future'); }
function prevRound(id) { const rs = S.st.rounds, i = rs.findIndex(g => g.id === id); return i > 0 ? rs[i - 1] : null; }
/** 한 주차의 이상 신호(r 빨강 · y 노랑)와 인사이트(g 초록 · b 정보) */
function signals(round) {
  const st = S.st, P = people(), out = [], g = st.rounds.find(x => x.id === round), pr = prevRound(round);
  const subs = st.subs.filter(x => x.round === round && inRoster(x.name));
  const push = (lv, who, text) => out.push({ lv, who, text });
  P.forEach(p => {
    const a = recv(round, p), b = pr ? recv(pr.id, p) : null, s = subs.find(x => x.name === p.name);
    if (!s && g && (g.state === 'late' || g.state === 'locked')) push('y', p, '아직 내지 않음');
    if (s && s.meet) push('r', p, '운영진과 따로 이야기하고 싶다고 체크함');
    if (s && s.hard) push('r', p, `말하기 어려운 일: "${s.hard.slice(0, 80)}${s.hard.length > 80 ? '…' : ''}"`);
    if (a) {
      if (a.idx < 0.7) push('r', p, `받은 점수가 낮음 · 지수 ${f2(a.idx)} (합 ${a.sum}점, ${a.k}명)`);
      if (b && b.idx - a.idx >= 0.25) push('y', p, `지난주보다 크게 내림 · 지수 ${f2(b.idx)} → ${f2(a.idx)}`);
      if (a.k > 1 && a.spread >= a.exp * 0.8) push('y', p, `팀원 사이 평가가 크게 갈림 · 최고와 최저 차이 ${a.spread}점 (${a.list.map(x => x.score).join(' · ')})`);
      const team = P.filter(q => q.team === p.team).map(q => recv(round, q)).filter(Boolean);
      if (a.idx >= 1.2 && a.idx === Math.max(...team.map(x => x.idx))) push('g', p, `팀에서 가장 높게 받음 · 지수 ${f2(a.idx)} → 강점 후보`);
      if (b && a.idx - b.idx >= 0.2) push('g', p, `지난주보다 크게 오름 · 지수 ${f2(b.idx)} → ${f2(a.idx)}`);
      const hist = st.rounds.filter(x => x.date <= g.date).map(x => recv(x.id, p)).filter(Boolean);
      if (hist.length >= 2 && hist.every(x => x.idx >= 1.1)) push('g', p, `${hist.length}주 연속 지수 1.1 이상 · 수료식 후보`);
    }
    /* 준 쪽: 특정인에게만 아주 낮게, 2주 연속 똑같이 나눔 */
    const giv = st.gives.filter(x => x.round === round && x.from === p.name);
    if (giv.length > 1) {
      const exp = 100 / giv.length;
      giv.filter(x => x.score < exp * 0.4).forEach(x => push('y', p, `${x.to} 님에게만 아주 낮게 줌 · ${x.score}점 (균등 몫 ${Math.round(exp)}점)`));
      const flat = l => l.length > 1 && l.every(x => Math.abs(x.score - 100 / l.length) <= 2);
      if (flat(giv) && pr && flat(st.gives.filter(x => x.round === pr.id && x.from === p.name))) push('b', p, '2주 연속 똑같이 나눔 · 성의 없이 냈는지 확인');
    }
    if (s) {
      const others = subs.filter(x => x.team === p.team && x.name !== p.name).map(x => Number(x.team5)), m = mean(others);
      if (others.length >= 2 && m != null && Math.abs(Number(s.team5) - m) >= 2) push('y', p, `팀 진행 점수가 혼자 다름 · 본인 ${s.team5} · 나머지 평균 ${f1(m)}`);
    }
  });
  Object.keys(st.roster).forEach(t => {
    const l = subs.filter(x => x.team === t).map(x => Number(x.team5)), m = mean(l);
    if (l.length >= 2 && m <= 2.5) push('r', { team: t, name: '' }, `팀 진행 평균 ${f1(m)}점 (${l.length}명) · 팀이 막혀 있음`);
  });
  const ord = { r: 0, y: 1, g: 2, b: 3 };
  return out.sort((a, b) => ord[a.lv] - ord[b.lv]);
}
const LV = { r: '확인 필요', y: '살펴보기', g: '강점', b: '참고' };

/* ---------- 운영진 · 강사: 화면 ---------- */
async function staff(keep) {
  const r = await call({ action: 'peerAll' });
  if (!r.ok) { $('out').innerHTML = `<div class="msg err">${esc(r.error)}</div>`; return; }
  S.st = r;
  const live = liveRounds();
  if (!S.round || !live.some(g => g.id === S.round)) S.round = (live[live.length - 1] || r.rounds[0] || {}).id;
  const tabs = [['sum', '요약 · 이상 신호'], ['person', '개인별 점수'], ['team', '팀 진행'], ['review', '강점 검토'], ['private', '운영진만'], ['status', '제출 현황']];
  const hardN = r.subs.filter(x => (x.hard || x.meet) && inRoster(x.name)).length;
  $('out').innerHTML = `<h1>주차별 상호평가 · 운영진</h1>
    <p class="sub">학습자는 자기 답만 봅니다. 여기 점수 · 바라는 점 · 운영진만 칸은 학습자에게 보이지 않습니다. 강점은 '강점 검토'에서 고쳐 쓰고 공개한 것만 받은 사람에게 이름 없이 보입니다.</p>
    <div class="tabs">${tabs.map(([k, t]) => `<button class="small ${S.tab === k ? '' : 'ghost'}" data-t="${k}">${t}${k === 'private' && hardN ? ` (${hardN})` : ''}</button>`).join('')}<button class="small ghost" id="csv">CSV 받기</button></div>
    <div id="pane"></div>`;
  $('out').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { S.tab = b.dataset.t; staff(); });
  $('csv').onclick = csv;
  pane(keep);
}
function roundPicker(id, cur) {
  return `<div class="tabs" style="margin-top:2px">${S.st.rounds.map(g => `<button class="small ${g.id === cur ? '' : 'ghost'}" data-${id}="${g.id}" ${g.state === 'future' ? 'disabled' : ''}>${esc(g.label)}<span class="state ${g.state === 'open' || g.state === 'late' ? 'open' : ''}">${stLabel(g)}</span></button>`).join('')}</div>`;
}
function pane(msg) {
  const r = S.st, P = people(), R = S.round;
  let h = msg ? `<div class="msg ${msg.ok ? 'ok' : 'err'}">${esc(msg.text)}</div>` : '';
  if (!liveRounds().length) { $('pane').innerHTML = h + `<div class="box">첫 상호평가는 ${esc(md((r.rounds[0] || {}).date || '2026-12-24'))} 저녁에 열립니다.</div>`; return; }
  if (S.tab === 'sum') {
    const subs = r.subs.filter(x => x.round === R && inRoster(x.name)), sig = signals(R);
    h += roundPicker('rd', R);
    h += `<div class="cards4">
      <div class="c"><small>낸 사람</small><b>${subs.length} / ${P.length}</b><span>늦게 냄 ${subs.filter(x => x.late).length}명</span></div>
      <div class="c"><small>팀 진행 평균 (1~5)</small><b>${f1(mean(subs.map(x => Number(x.team5))))}</b><span>${Object.keys(r.roster).map(t => `${esc(t)} ${f1(mean(subs.filter(x => x.team === t).map(x => Number(x.team5))))}`).join(' · ')}</span></div>
      <div class="c"><small>확인 필요</small><b style="color:var(--bad)">${sig.filter(x => x.lv === 'r').length}</b><span>살펴보기 ${sig.filter(x => x.lv === 'y').length}건</span></div>
      <div class="c"><small>강점 신호</small><b style="color:var(--ok)">${sig.filter(x => x.lv === 'g').length}</b><span>수료식 · 칭찬 후보</span></div></div>`;
    h += `<h2>이상 신호와 인사이트</h2><p class="sub">규칙: 지수 = 받은 평균 ÷ 균등 몫(4명 팀 33점, 3명 팀 50점). 0.7 아래 · 0.25 넘게 내림 · 평가가 크게 갈림 · 특정인에게만 아주 낮게 · 팀 진행 점수 혼자 다름 · 말하기 어려운 일 · 면담 요청. 이름을 누르면 개인별로 갑니다.</p>`;
    h += sig.length ? `<div class="box">${sig.map(s => `<div class="flag"><span class="lv ${s.lv}">${LV[s.lv]}</span><div>${s.who.name ? `<a href="#" data-p="${esc(s.who.name)}"><b>${esc(s.who.team)} · ${esc(s.who.name)}</b></a>` : `<b>${esc(s.who.team)}</b>`} ${esc(s.text)}</div></div>`).join('')}</div>` : '<p class="empty">이 주차에는 눈에 띄는 신호가 없습니다.</p>';
  }
  if (S.tab === 'person') {
    const live = liveRounds();
    h += `<p class="sub">칸 = 그 주에 받은 점수 합 · 괄호는 지수(1.00 = 균등 몫). 편차 = 가장 최근 주차에 팀원끼리 준 점수의 최고 − 최저.</p>
      <div class="scroll"><table class="grid"><tr><th>팀 · 이름</th>${live.map(g => `<th>${esc(g.label)}</th>`).join('')}<th>누적 합</th><th>평균 지수</th><th>최근 편차</th></tr>${P.map(p => {
      const rs = live.map(g => recv(g.id, p)), v = rs.filter(Boolean), last = v[v.length - 1];
      return `<tr><td><a href="#" data-p="${esc(p.name)}">${esc(p.team)} · ${esc(p.name)}</a></td>${rs.map(x => `<td>${x ? `${x.sum} <span class="by">(${f2(x.idx)})</span>` : '·'}</td>`).join('')}<td><b>${v.reduce((a, b) => a + b.sum, 0) || '·'}</b></td><td>${v.length ? `<span class="bar" style="width:${Math.min(60, mean(v.map(x => x.idx)) * 40)}px"></span>${f2(mean(v.map(x => x.idx)))}` : '·'}</td><td>${last ? last.spread : '·'}</td></tr>`; }).join('')}</table></div>`;
    if (!S.person || !P.some(p => p.name === S.person)) S.person = (P[0] || {}).name || '';
    const p = P.find(x => x.name === S.person);
    if (p) {
      h += `<h2 id="pd">${esc(p.team)} · ${esc(p.name)}</h2><div class="row"><div><label>사람 바꾸기</label><select id="who2">${Object.keys(r.roster).map(t => `<optgroup label="${esc(t)}">${r.roster[t].map(n => `<option ${n === S.person ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}</select></div></div>`;
      live.slice().reverse().forEach(g => {
        const a = recv(g.id, p), s = r.subs.find(x => x.round === g.id && x.name === p.name), giv = r.gives.filter(x => x.round === g.id && x.from === p.name);
        h += `<div class="box"><b>${esc(g.label)}</b> ${a ? `<span class="chip">받은 합 ${a.sum} · 지수 ${f2(a.idx)} · 편차 ${a.spread}</span>` : '<span class="chip">받은 점수 없음</span>'} ${s ? `<span class="chip">팀 진행 ${s.team5}점${s.late ? ' · 늦게 냄' : ''}</span>` : '<span class="chip" style="color:var(--bad)">설문 안 냄</span>'}`;
        if (a) h += `<p style="margin:10px 0 4px;font-weight:700">받은 피드백</p>${a.list.map(x => `<div class="rv"><span class="meta">${esc(x.from)} → ${x.score}점${x.pub ? ' · 강점 공개함' : ''}</span><div>💪 ${nl(x.good)}</div>${x.wish ? `<div class="wish">바라는 점: ${nl(x.wish)}</div>` : ''}</div>`).join('')}`;
        if (s) h += `<p style="margin:10px 0 4px;font-weight:700">이 사람이 쓴 설문</p><div class="rv"><div><b>잘한 점</b> ${nl(s.good)}</div><div><b>아쉬운 점</b> ${nl(s.bad)}</div>${s.toStaff ? `<div><b>운영진에게</b> ${nl(s.toStaff)}</div>` : ''}${s.hard ? `<div style="color:var(--bad)"><b>말하기 어려운 일</b> ${nl(s.hard)}</div>` : ''}${s.meet ? '<div style="color:var(--bad)"><b>면담 원함</b></div>' : ''}</div>`;
        if (giv.length) h += `<p style="margin:10px 0 4px;font-weight:700">이 사람이 준 점수</p><p>${giv.map(x => `${esc(x.to)} ${x.score}`).join(' · ')}</p>`;
        h += '</div>';
      });
    }
  }
  if (S.tab === 'team') {
    const live = liveRounds();
    h += `<p class="sub">1번 팀 진행 점수의 팀 평균과 (최저~최고)입니다. 아래에 그 주 팀원들이 쓴 잘한 점 · 아쉬운 점 · 운영진 제안을 모았습니다.</p>
      <div class="scroll"><table class="grid"><tr><th>팀</th>${live.map(g => `<th>${esc(g.label)}</th>`).join('')}</tr>${Object.keys(r.roster).map(t => `<tr><td>${esc(t)}</td>${live.map(g => {
      const l = r.subs.filter(x => x.round === g.id && x.team === t && inRoster(x.name)).map(x => Number(x.team5));
      return `<td>${l.length ? `<b>${f1(mean(l))}</b> <span class="by">(${Math.min(...l)}~${Math.max(...l)}, ${l.length}명)</span>` : '·'}</td>`; }).join('')}</tr>`).join('')}</table></div>`;
    h += roundPicker('rd', R);
    Object.keys(r.roster).forEach(t => {
      const l = r.subs.filter(x => x.round === R && x.team === t && inRoster(x.name));
      h += `<div class="box"><b>${esc(t)}</b> <span class="sub">${l.length}/${r.roster[t].length}명</span>${l.length ? `<div class="scroll"><table><tr><th>이름</th><th class="num">진행</th><th>잘한 점</th><th>아쉬운 점</th><th>운영진·강사에게</th></tr>${l.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${x.team5}</td><td>${nl(x.good)}</td><td>${nl(x.bad)}</td><td>${nl(x.toStaff || '')}</td></tr>`).join('')}</table></div>` : '<p class="empty">아직 없습니다.</p>'}</div>`;
    });
  }
  if (S.tab === 'review') {
    const RR = S.rvRound && liveRounds().some(g => g.id === S.rvRound) ? S.rvRound : R;
    S.rvRound = RR;
    const l = r.gives.filter(x => x.round === RR && inRoster(x.from)).sort((a, b) => (a.team + a.to).localeCompare(b.team + b.to));
    h += roundPicker('rv', RR);
    h += `<p class="sub">학습자가 쓴 '고마웠던 점·강점'입니다. 강점 칸에 하고 싶은 말을 돌려 쓴 경우만 고치거나 공개하지 마세요. <b>공개</b>에 체크하고 저장하면 받은 사람의 화면에 이름 없이 보입니다. 학습자가 글을 고치면 공개가 풀려 다시 검토합니다.</p>
      <div class="actions" style="margin-top:0"><button id="rvSave">저장</button><button class="ghost" id="rvAll">이 주차 모두 공개에 체크</button><span class="sub" id="rvMsg">공개함 ${l.filter(x => x.pub).length} / ${l.length}</span></div>`;
    h += l.length ? l.map(x => `<div class="rv"><div class="meta">받는 사람 <b style="color:var(--ink)">${esc(x.team)} · ${esc(x.to)}</b> · 쓴 사람 ${esc(x.from)} · ${x.score}점${x.by ? ` · 검토 ${esc(x.by)} ${when(x.at)}` : ''}</div>
      ${x.pubText && x.pubText !== x.good ? `<div class="wish">원문: ${nl(x.good)}</div>` : ''}
      <textarea rows="2" data-k="${esc(x.key)}">${esc(x.pubText || x.good)}</textarea>
      <label style="display:flex;gap:8px;align-items:center;font-weight:500;margin:4px 0 0"><input type="checkbox" style="width:auto" data-pub="${esc(x.key)}" ${x.pub ? 'checked' : ''}> 공개</label>
      ${x.wish ? `<div class="wish">바라는 점(공개 안 됨): ${nl(x.wish)}</div>` : ''}</div>`).join('') : '<p class="empty">이 주차에 들어온 피드백이 없습니다.</p>';
  }
  if (S.tab === 'private') {
    const l = r.subs.filter(x => (x.hard || x.meet) && inRoster(x.name)).sort((a, b) => b.round.localeCompare(a.round));
    h += `<p class="sub">6번 '말하기 어려운 일'과 면담 요청입니다. 학습자 누구에게도 보이지 않습니다. 슬랙 운영 웹훅이 있으면 새로 들어올 때 이름 없이 알림이 갑니다.</p>`;
    h += l.length ? `<div class="scroll"><table><tr><th>주차</th><th>팀 · 이름</th><th>면담</th><th>내용</th><th>낸 때</th></tr>${l.map(x => `<tr><td>${esc((r.rounds.find(g => g.id === x.round) || {}).label || x.round)}</td><td><a href="#" data-p="${esc(x.name)}">${esc(x.team)} · ${esc(x.name)}</a></td><td>${x.meet ? '<b style="color:var(--bad)">원함</b>' : ''}</td><td>${nl(x.hard)}</td><td class="by">${when(x.savedAt)}</td></tr>`).join('')}</table></div>` : '<p class="empty">아직 없습니다.</p>';
  }
  if (S.tab === 'status') {
    h += `<div class="scroll"><table class="grid"><tr><th>팀 · 이름</th>${r.rounds.map(g => `<th>${esc(g.label)}</th>`).join('')}</tr>${P.map(p => `<tr><td>${esc(p.team)} · ${esc(p.name)}</td>${r.rounds.map(g => {
      const x = r.subs.find(y => y.name === p.name && y.round === g.id);
      return `<td>${x ? `✓ <span class="by">${when(x.firstAt || x.savedAt)}${x.late ? ' · 늦게' : ''}</span>` : g.state === 'future' ? '' : g.state === 'open' ? '<span class="by">아직</span>' : '<span style="color:var(--bad)">안 냄</span>'}</td>`; }).join('')}</tr>`).join('')}</table></div>
      <p class="sub">${r.rounds.map(g => `${esc(g.label)}: ${when(g.open)} 열림 · ${when(g.due)} 마감 · ${when(g.lock)} 닫힘`).join('<br>')}</p>`;
  }
  $('pane').innerHTML = h;
  $('pane').querySelectorAll('[data-rd]').forEach(b => b.onclick = () => { S.round = b.dataset.rd; pane(); });
  $('pane').querySelectorAll('[data-rv]').forEach(b => b.onclick = () => { S.rvRound = b.dataset.rv; pane(); });
  $('pane').querySelectorAll('[data-p]').forEach(a => a.onclick = e => { e.preventDefault(); S.person = a.dataset.p; S.tab = 'person'; staff().then(() => { const el = $('pd'); if (el) el.scrollIntoView(); }); });
  if ($('who2')) $('who2').onchange = () => { S.person = $('who2').value; pane(); const el = $('pd'); if (el) el.scrollIntoView(); };
  if ($('rvAll')) $('rvAll').onclick = () => $('pane').querySelectorAll('[data-pub]').forEach(c => { c.checked = true; });
  if ($('rvSave')) $('rvSave').onclick = review;
}
async function review() {
  const items = [...$('pane').querySelectorAll('textarea[data-k]')].map(t => ({ key: t.dataset.k, text: t.value.trim(), pub: $('pane').querySelector(`[data-pub="${CSS.escape(t.dataset.k)}"]`).checked }));
  const old = {}; S.st.gives.forEach(x => { old[x.key] = x; });
  const changed = items.filter(it => { const o = old[it.key] || {}; return it.pub !== !!o.pub || it.text !== (o.pubText || o.good); });
  if (!changed.length) { $('rvMsg').textContent = '바뀐 것이 없습니다.'; return; }
  if (changed.some(it => it.pub && !it.text)) { $('rvMsg').textContent = '빈 강점은 공개할 수 없습니다.'; return; }
  $('rvSave').disabled = true; $('rvMsg').textContent = '저장하는 중…';
  const res = await call({ action: 'peerReview', items: changed });
  if (!res.ok) { $('rvSave').disabled = false; $('rvMsg').textContent = res.error; return; }
  staff({ ok: true, text: `${changed.length}건을 저장했어요. 공개한 강점은 받은 사람 화면에 이름 없이 보입니다.` });
}
function csv() {
  const r = S.st, q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', lab = id => (r.rounds.find(g => g.id === id) || {}).label || id;
  const dl = (name, head, rows) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [head].concat(rows).map(x => x.map(q).join(',')).join('\n')], { type: 'text/csv' })); a.download = name; a.click(); };
  dl('상호평가_설문_' + kst() + '.csv', ['주차', '팀', '이름', '팀 진행', '잘한 점', '아쉬운 점', '운영진·강사에게', '말하기 어려운 일', '면담 원함', '낸 때', '늦게 냄'],
    r.subs.map(x => [lab(x.round), x.team, x.name, x.team5, x.good, x.bad, x.toStaff, x.hard, x.meet ? 'Y' : '', x.savedAt, x.late ? 'Y' : '']));
  const P = people();
  dl('상호평가_팀원점수_' + kst() + '.csv', ['주차', '팀', '받은 사람', '받은 합', '지수', '편차', '준 사람', '점수', '강점(원문)', '바라는 점', '강점(공개본)', '공개'],
    r.gives.map(x => { const p = P.find(y => y.name === x.to), a = p ? recv(x.round, p) : null; return [lab(x.round), x.team, x.to, a ? a.sum : '', a ? f2(a.idx) : '', a ? a.spread : '', x.from, x.score, x.good, x.wish, x.pubText, x.pub ? 'Y' : '']; }));
}

BG.menu();
BG.meLine($('who'));
start();
