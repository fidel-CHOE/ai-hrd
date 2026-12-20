/* 배움결 사이트 공통: 햄버거 메뉴 · 로그인(이름 + 비밀번호) · 비밀번호 바꾸기
 * 각 페이지에서 <script src="/assets/site.js"></script> 후 BG.menu() 를 부릅니다.
 * 로그인하면 랩업 · Gate · 모의 신고가 모두 그 사람의 팀으로 열립니다(팀코드는 화면에 나오지 않는 내부 값). */
(function () {
  /* 로그인을 맡는 웹 앱(= 팀 랩업 Apps Script). 비우면 브라우저 안 연습 모드. */
  const AUTH = 'https://script.google.com/macros/s/AKfycbyrxVyzISqUUpjY7_qi-2BydIHM7CITsTpDh6emj7_KZqivRij13xhCACehnlScAtS0DA/exec';
  const LOGIN = 'bg-login';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* 메뉴: who = 보이는 계정 ('all' 누구나, 'learner' 학습자, 'staff' 운영진·강사, 'admin' 강사, 'out' 로그인 전) */
  const MENU = [
    { t: '과정 홈', h: '/', kids: [['오늘', '/#today'], ['전체 일정', '/#schedule']] },
    { t: '팀 랩업', h: '/wrapup/', kids: [['랩업 쓰기', '/wrapup/#wrap'], ['팀 보드', '/wrapup/#board'], ['내 기록', '/wrapup/#mine']] },
    { t: '배움결 메일함', h: '/mail/' },
    { t: 'Gate Agent', h: '/gate/' },
    { t: '과제 제출', h: '/submit/' },
    { t: '22일 성장 진단', h: '/growth/' },
    { t: '주차별 상호평가', h: '/peer/' },
    { t: '모의 훈련신고 센터', h: '/filing/', kids: [['안내', '/filing/#guide'], ['신고하기', '/filing/#new'], ['우리 팀 현황', '/filing/#mine']] },
    { t: '배움결 · 고객사 소개', h: '/clients/' },
    { sep: '내 계정', who: 'in' },
    { t: '비밀번호 바꾸기', act: 'pw', who: 'real' },
    { t: '나가기 (로그아웃)', act: 'logout', who: 'in' },
    { t: '로그인', act: 'login', who: 'out' },
    { sep: '운영진 · 강사', who: 'staff' },
    { t: '랩업 운영 (코멘트)', h: '/wrapup/#admin', who: 'staff' },
    { t: '과정 홈 Admin (자료 · 계정)', h: '/#admin', who: 'admin' },
    { t: '메일함 운영 (예약 · 열람 현황)', h: '/mail/', who: 'staff' },
    { t: '과제 제출 현황', h: '/submit/', who: 'staff' },
    { t: '성장 지표 (개인 · 팀 · 전체)', h: '/growth/', who: 'staff' },
    { t: '상호평가 결과 · 강점 검토', h: '/peer/', who: 'staff' },
    { t: 'Gate Admin', h: '/gate/#admin', who: 'admin' },
    { t: '모의 신고 심사 · Admin', h: '/filing/#review', who: 'admin', kids: [['강사 심사', '/filing/#review'], ['Admin', '/filing/#admin']] }
  ];

  const css = `
.bg-burger{margin-left:auto;background:transparent;border:1px solid #ffffff55;color:#fff;border-radius:8px;padding:5px 11px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;display:flex;gap:7px;align-items:center}
.bg-burger i{display:block;width:16px;height:2px;background:#fff;box-shadow:0 5px 0 #fff,0 -5px 0 #fff;margin:6px 0}
.top>a:not(.bg-keep){display:none!important}
.top .who{margin-left:auto}.top .who+.bg-burger{margin-left:10px}
.bg-scrim{position:fixed;inset:0;background:#0006;z-index:40;display:none}.bg-scrim.on{display:block}
.bg-panel{position:fixed;top:0;right:0;height:100%;width:min(330px,88vw);background:light-dark(#fff,#1b1f38);color:light-dark(#1f2233,#e8e9f2);z-index:41;transform:translateX(105%);transition:transform .18s;overflow:auto;padding:14px 10px 40px;box-shadow:-8px 0 30px #0003;font-family:Pretendard,"맑은 고딕",sans-serif}
.bg-panel.on{transform:none}
.bg-panel .x{float:right;background:transparent;border:0;font-size:22px;cursor:pointer;color:inherit;padding:2px 8px}
.bg-panel .who2{font-size:13px;color:light-dark(#5a5f73,#a9adc4);padding:4px 10px 10px}
.bg-panel a,.bg-panel button.it{display:block;width:100%;text-align:left;text-decoration:none;color:inherit;font:inherit;font-size:15px;font-weight:600;padding:8px 10px;border-radius:8px;background:transparent;border:0;cursor:pointer}
.bg-panel a:hover,.bg-panel button.it:hover{background:light-dark(#eef1fb,#232a4d)}
.bg-panel a.on{background:light-dark(#eef1fb,#232a4d)}
.bg-panel .kids a{font-weight:400;font-size:14px;padding:5px 10px 5px 26px;color:light-dark(#5a5f73,#a9adc4)}
.bg-panel .sep{font-size:12px;letter-spacing:.04em;color:light-dark(#5a5f73,#a9adc4);margin:16px 10px 4px;padding-top:12px;border-top:1px solid light-dark(#e3e6ee,#2c3152)}
.bg-modal{position:fixed;inset:0;z-index:50;background:#0008;display:flex;align-items:center;justify-content:center;padding:16px}
.bg-modal .card{background:light-dark(#fff,#1b1f38);color:light-dark(#1f2233,#e8e9f2);border-radius:16px;padding:22px 22px 18px;max-width:420px;width:100%;font-family:Pretendard,"맑은 고딕",sans-serif;box-shadow:0 20px 60px #0005}
.bg-modal h3{margin:0 0 6px;font-size:19px}.bg-modal p{margin:0 0 10px;font-size:14.5px;color:light-dark(#5a5f73,#a9adc4);line-height:1.6}
.bg-modal label{display:block;font-weight:600;font-size:14px;margin:10px 0 4px}
.bg-modal input,.bg-modal select{width:100%;box-sizing:border-box;font:inherit;font-size:15px;padding:9px 11px;border:1px solid light-dark(#e3e6ee,#2c3152);border-radius:8px;background:light-dark(#fff,#12152a);color:inherit}
.bg-modal .row{display:flex;gap:8px;justify-content:flex-end;margin-top:16px}
.bg-modal button{font:inherit;font-weight:600;border:0;border-radius:8px;padding:9px 16px;cursor:pointer;background:#1E2761;color:#fff}
.bg-modal button.ghost{background:light-dark(#eef1fb,#232a4d);color:inherit}
.bg-modal .err{color:light-dark(#b42318,#ff8a80);font-size:14px;margin-top:8px;min-height:1em}
.bg-me{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:light-dark(#eef1fb,#232a4d);border-radius:10px;padding:9px 14px;margin:10px 0;font-size:14.5px}
.bg-me button{font:inherit;font-size:13px;font-weight:600;border:0;border-radius:8px;padding:5px 12px;cursor:pointer;background:#1E2761;color:#fff}
.bg-test{position:sticky;top:0;z-index:30;display:flex;gap:8px 14px;align-items:center;flex-wrap:wrap;background:#FFF4CC;color:#4a3b00;border-bottom:1px solid #e9d27a;padding:7px 16px;font-family:Pretendard,"맑은 고딕",sans-serif;font-size:14px}
.bg-test label{display:flex;gap:6px;align-items:center;font-weight:600}
.bg-test select{font:inherit;font-size:13.5px;padding:3px 6px;border:1px solid #d9c36a;border-radius:6px;background:#fff;color:#2b2300}
.bg-test button{font:inherit;font-size:13px;font-weight:600;border:1px solid #d9c36a;border-radius:7px;padding:3px 10px;cursor:pointer;background:#fff;color:#4a3b00}
.bg-test .m{font-size:13px;opacity:.85}`;

  /* ---------- 저장 ---------- */
  const getLogin = () => {
    try { const L = JSON.parse(localStorage.getItem(LOGIN) || 'null'); return L && L.token ? L : null; } catch (e) { return null; }
  };
  const setLogin = v => { if (v) localStorage.setItem(LOGIN, JSON.stringify(v)); else localStorage.removeItem(LOGIN); };
  const keep = r => ({ token: r.token, name: r.name, kind: r.kind, role: r.role, team: r.team || '', client: r.client || '', teamCode: r.teamCode || '', test: !!r.test });

  /* ---------- 테스트 계정: 날짜 바꿔 보기 ---------- */
  const TD = 'bg-test-date';
  /** 테스트 계정으로 들어와 있고 날짜를 골랐으면 그 날짜(YYYY-MM-DD), 아니면 '' */
  const testDate = () => { const L = getLogin(); return L && L.test ? (localStorage.getItem(TD) || '') : ''; };

  /* ---------- 연습 모드 계정 (AUTH가 비어 있을 때) ---------- */
  const DK = 'bg-demo-accounts';
  const CLIENTS = { '1팀': '한결생활', '2팀': '코드스텝아카데미', '3팀': '푸른내일청소년재단', '4팀': '브루앤코' };
  function demoAccounts() {
    let d = null; try { d = JSON.parse(localStorage.getItem(DK) || 'null'); } catch (e) {}
    if (!d) {
      d = {};
      ['1팀', '2팀', '3팀', '4팀'].forEach(t => ['가', '나', '다', '라'].forEach(x => { d[`${t.replace('팀', '')}팀 학습자${x}`] = { kind: 'learner', role: '학습자', team: t, pw: '' }; }));
      d['운영진A'] = { kind: 'staff', role: '운영진', pw: '', first: 'demo-staff' };
      d['강사'] = { kind: 'admin', role: '강사', pw: '', first: 'demo-admin' };
    }
    if (!d['테스트']) { d['테스트'] = { kind: 'learner', role: '테스트', team: '1팀', pw: 'test', test: true }; localStorage.setItem(DK, JSON.stringify(d)); }
    return d;
  }
  const demoSave = d => localStorage.setItem(DK, JSON.stringify(d));
  const demoProfile = (n, a) => Object.assign({ ok: true, name: n, kind: a.kind, role: a.role, token: 'demo:' + n },
    a.kind === 'learner' ? { team: a.team, client: CLIENTS[a.team], teamCode: 'demo-' + a.team } : {}, a.test ? { test: true } : {});
  function demoWho(token) {
    const n = String(token || '').replace(/^demo:/, ''), a = demoAccounts()[n];
    return a && a.pw ? Object.assign({ name: n }, a) : null;
  }
  function demoMembers(team) { const d = demoAccounts(); return Object.keys(d).filter(n => d[n].team === team && !d[n].test); }
  function demoAuth(b) {
    const d = demoAccounts();
    if (b.action === 'login') {
      const n = String(b.name || '').trim(); if (!n) return { ok: false, error: '이름을 넣어 주세요.' };
      const a = d[n]; if (!a) return { ok: false, error: '명단에 없는 이름입니다. (연습 모드: 1팀 학습자가 · 운영진A · 강사)' };
      if (!a.pw) {
        if (b.newPw === undefined) return { ok: false, needSet: true, name: n, staff: a.kind !== 'learner' };
        if (a.kind !== 'learner' && String(b.first || '') !== a.first) return { ok: false, needSet: true, name: n, staff: true, error: '처음 코드가 맞지 않습니다. (연습 모드: demo-staff / demo-admin)' };
        if (String(b.newPw).length < 4) return { ok: false, needSet: true, name: n, staff: a.kind !== 'learner', error: '비밀번호는 4~40자로 정해 주세요.' };
        a.pw = String(b.newPw); demoSave(d);
      } else if (a.pw !== String(b.pw || '')) return { ok: false, error: '비밀번호가 맞지 않습니다. 잊었으면 강사에게 초기화를 부탁하세요.' };
      return Object.assign(demoProfile(n, a), { firstTime: b.newPw !== undefined });
    }
    const w = demoWho(b.token);
    if (b.action === 'me') return w ? demoProfile(w.name, w) : { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
    if (b.action === 'changePw') {
      if (!w) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
      if (w.pw !== String(b.pw || '')) return { ok: false, error: '지금 비밀번호가 맞지 않습니다.' };
      if (String(b.newPw || '').length < 4) return { ok: false, error: '비밀번호는 4~40자로 정해 주세요.' };
      d[w.name].pw = String(b.newPw); demoSave(d); return demoProfile(w.name, d[w.name]);
    }
    if (b.action === 'testSet') {
      if (!w || !w.test) return { ok: false, error: '테스트 계정만 쓸 수 있습니다.' };
      if (!CLIENTS[b.team]) return { ok: false, error: '팀을 찾지 못했습니다.' };
      d[w.name].team = b.team; demoSave(d); return demoProfile(w.name, d[w.name]);
    }
    if (b.action === 'testClear') {
      if (!w || !w.test) return { ok: false, error: '테스트 계정만 쓸 수 있습니다.' };
      let n = 0; const k = 'baeumgyeol-wrapup-demo';
      try {
        const db = JSON.parse(localStorage.getItem(k) || '{}');
        ['entries', 'decisions', 'comments'].forEach(x => { const a = db[x] || []; db[x] = a.filter(e => (e.name || e.by) !== w.name); n += a.length - db[x].length; });
        const t = db.teamDays || []; db.teamDays = t.filter(e => !(e.firstBy === w.name && e.by === w.name)); n += t.length - db.teamDays.length;
        localStorage.setItem(k, JSON.stringify(db));
      } catch (e) {}
      return { ok: true, removed: n };
    }
    return { ok: false, error: '알 수 없는 요청입니다.' };
  }

  async function post(body) {
    if (!AUTH) return demoAuth(body);
    const r = await fetch(AUTH, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    return r.json();
  }

  /* ---------- 팝업 ---------- */
  function modal(html) {
    const m = document.createElement('div'); m.className = 'bg-modal';
    m.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(m);
    const q = k => m.querySelector(`[data-k="${k}"]`);
    m.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter' && q('ok')) q('ok').click(); }));
    return { m, q };
  }

  /** 로그인 팝업. 처음이면 비밀번호를 정합니다. 돌려주는 값: 저장된 로그인 또는 null */
  function loginDialog(opt) {
    opt = opt || {};
    return new Promise(resolve => {
      const { m, q } = modal(`<h3>로그인</h3>
        <p>${esc(opt.why || '이름이 ID입니다. 처음 들어오면 비밀번호를 정합니다.')}</p>
        <div data-k="s1"><label>이름</label><input data-k="name" autocomplete="username" placeholder="예: 홍길동">
          <div data-k="pick" hidden><label>누구신가요?</label><select data-k="sel"></select></div>
          <label>비밀번호</label><input data-k="pw" type="password" autocomplete="current-password"></div>
        <div data-k="s2" hidden><p data-k="hello"></p>
          <div data-k="firstBox" hidden><label>처음 코드 <small style="font-weight:400">(강사에게 받은 코드, 한 번만)</small></label><input data-k="first" autocomplete="off"></div>
          <label>새 비밀번호 <small style="font-weight:400">(4자 이상)</small></label><input data-k="n1" type="password" autocomplete="new-password">
          <label>새 비밀번호 한 번 더</label><input data-k="n2" type="password" autocomplete="new-password"></div>
        <div class="err" data-k="err"></div>
        <div class="row">${opt.forced ? '<a href="/" style="margin-right:auto;align-self:center;font-size:14px;color:inherit">← 과정 홈으로</a>' : '<button class="ghost" data-k="no">닫기</button>'}<button data-k="ok">들어가기</button></div>`);
      q('name').value = opt.name || '';
      q(opt.name ? 'pw' : 'name').focus();
      let setting = null;
      if (q('no')) q('no').onclick = () => { m.remove(); resolve(null); };
      q('name').addEventListener('input', () => { q('pick').hidden = true; });
      q('ok').onclick = async () => {
        const name = !q('pick').hidden && q('sel').value ? q('sel').value : q('name').value.trim();
        const body = { action: 'login', name: setting || name };
        if (setting) {
          const n1 = q('n1').value;
          if (!n1 || n1 !== q('n2').value) { q('err').textContent = '새 비밀번호 두 칸이 같아야 합니다.'; return; }
          body.newPw = n1; if (!q('firstBox').hidden) body.first = q('first').value.trim();
        } else body.pw = q('pw').value;
        q('ok').disabled = true; q('err').textContent = '확인 중…';
        const r = await post(body).catch(e => ({ ok: false, error: '연결에 실패했습니다: ' + e }));
        q('ok').disabled = false; q('err').textContent = r.error || '';
        if (r.choose) {
          q('sel').innerHTML = r.choose.map(c => `<option value="${esc(c.name)}">${esc(c.label)}</option>`).join('');
          q('pick').hidden = false; return;
        }
        if (r.needSet) {
          setting = r.name; q('s1').hidden = true; q('s2').hidden = false; q('firstBox').hidden = !r.staff;
          q('hello').innerHTML = `<b>${esc(r.name)}</b>님, 처음 오셨네요. 앞으로 쓸 비밀번호를 정해 주세요. 잊으면 강사가 초기화해 줍니다.`;
          q('ok').textContent = '비밀번호 정하고 들어가기'; (r.staff ? q('first') : q('n1')).focus(); return;
        }
        if (!r.ok) return;
        const L = keep(r); setLogin(L); m.remove();
        window.dispatchEvent(new CustomEvent('bg-login', { detail: L }));
        resolve(L);
      };
    });
  }

  function pwDialog() {
    const L = getLogin(); if (!L) return loginDialog();
    return new Promise(resolve => {
      const { m, q } = modal(`<h3>비밀번호 바꾸기</h3><p>${esc(L.name)}님의 비밀번호를 바꿉니다. 다른 기기에서는 다시 로그인해야 합니다.</p>
        <label>지금 비밀번호</label><input data-k="pw" type="password" autocomplete="current-password">
        <label>새 비밀번호 <small style="font-weight:400">(4자 이상)</small></label><input data-k="n1" type="password" autocomplete="new-password">
        <label>새 비밀번호 한 번 더</label><input data-k="n2" type="password" autocomplete="new-password">
        <div class="err" data-k="err"></div><div class="row"><button class="ghost" data-k="no">취소</button><button data-k="ok">바꾸기</button></div>`);
      q('pw').focus();
      q('no').onclick = () => { m.remove(); resolve(null); };
      q('ok').onclick = async () => {
        if (!q('n1').value || q('n1').value !== q('n2').value) { q('err').textContent = '새 비밀번호 두 칸이 같아야 합니다.'; return; }
        q('ok').disabled = true; q('err').textContent = '바꾸는 중…';
        const r = await post({ action: 'changePw', token: L.token, pw: q('pw').value, newPw: q('n1').value }).catch(e => ({ ok: false, error: String(e) }));
        q('ok').disabled = false;
        if (!r.ok) { q('err').textContent = r.error; return; }
        setLogin(keep(r));
        q('ok').parentNode.innerHTML = '<button data-k="done">확인</button>'; q('err').textContent = '';
        m.querySelector('p').textContent = '바꿨어요.'; m.querySelectorAll('label,input').forEach(x => x.remove());
        q('done').onclick = () => { m.remove(); resolve(true); };
      };
    });
  }

  /** 로그인이 필요할 때. opt.learner = 학습자만, opt.staff = 운영진·강사만. 맞는 로그인이 없으면 팝업. */
  async function require(opt) {
    opt = opt || {};
    const ok = L => L && (!opt.learner || L.kind === 'learner') && (!opt.staff || L.kind !== 'learner');
    let L = getLogin();
    if (ok(L)) return L;
    const why = opt.learner ? '학습자 이름으로 로그인해 주세요.' : opt.staff ? '운영진 · 강사 계정으로 로그인해 주세요.' : '';
    L = await loginDialog({ why: why || undefined });
    return ok(L) ? L : null;
  }
  /** 서버가 '다시 로그인'이라고 하면 로그인을 지웁니다. */
  function expired() { setLogin(null); }
  function logout() { setLogin(null); localStorage.removeItem(TD); localStorage.removeItem('baeumgyeol-wrapup-login'); location.reload(); }

  /** 페이지 안의 "○○님으로 들어와 있어요" 줄. el 안에 그립니다. */
  function meLine(el, opt) {
    opt = opt || {};
    const draw = () => {
      const L = getLogin();
      if (L && (!opt.learner || L.kind === 'learner')) {
        el.innerHTML = `<span>👤 <b>${esc(L.name)}</b>${L.team ? ' · ' + esc(L.team) + ' ' + esc(L.client) : ' · ' + esc(L.role)}</span><button type="button" data-out>다른 사람으로</button>`;
        el.querySelector('[data-out]').onclick = async () => { setLogin(null); draw(); await loginDialog(); };
      } else {
        el.innerHTML = `<span>${opt.learner ? '학습자 이름으로 로그인하면 우리 팀으로 바로 씁니다.' : '로그인해 주세요.'}</span><button type="button" data-in>로그인</button>`;
        el.querySelector('[data-in]').onclick = () => require(opt);
      }
    };
    window.addEventListener('bg-login', draw); draw();
  }

  /* ---------- 테스트 모드 띠 ---------- */
  const WK = '일월화수목금토';
  const md = d => { const [y, m, dd] = d.split('-').map(Number); return `${m}/${dd} (${WK[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]})`; };
  async function testInfo() {
    let c = null; try { c = JSON.parse(sessionStorage.getItem('bg-test-info') || 'null'); } catch (e) {}
    if (c) return c;
    if (AUTH) { try { const r = await (await fetch(AUTH + '?action=config')).json(); if (r.ok) c = { days: r.days || [], teams: (r.teams || []).map(t => t.team) }; } catch (e) {} }
    if (!c) c = { days: (window.BG_DAYS || []).map(d => Array.isArray(d) ? { date: d[0], title: d[2] } : d), teams: Object.keys(CLIENTS) };
    if (c.days.length) sessionStorage.setItem('bg-test-info', JSON.stringify(c));
    return c;
  }
  async function testBar() {
    const old = document.querySelector('.bg-test'); if (old) old.remove();
    const L = getLogin(); if (!L || !L.test) return;
    const bar = document.createElement('div'); bar.className = 'bg-test';
    const top = document.querySelector('.top'); if (top) top.insertAdjacentElement('afterend', bar); else document.body.prepend(bar);
    bar.innerHTML = '🧪 <b>테스트 모드</b><span class="m">불러오는 중…</span>';
    const c = await testInfo(), td = testDate();
    bar.innerHTML = `🧪 <b>테스트 모드</b>
      <label>날짜 <select data-t="date"><option value="">진짜 오늘</option>${c.days.map(d => `<option value="${esc(d.date)}" ${d.date === td ? 'selected' : ''}>${esc(md(d.date))} ${esc(String(d.title || '').slice(0, 24))}</option>`).join('')}</select></label>
      <label>팀 <select data-t="team">${c.teams.map(t => `<option ${t === L.team ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <button type="button" data-t="clear">내 테스트 기록 지우기</button><span class="m" data-t="msg">${td ? '학습자가 ' + esc(md(td)) + '에 보는 화면입니다. 미래 날짜에도 쓸 수 있어요.' : '학습자와 같은 화면입니다.'}</span>`;
    const q = k => bar.querySelector(`[data-t="${k}"]`);
    q('date').onchange = () => { if (q('date').value) localStorage.setItem(TD, q('date').value); else localStorage.removeItem(TD); location.reload(); };
    q('team').onchange = async () => {
      q('msg').textContent = '팀 바꾸는 중…';
      const r = await post({ action: 'testSet', token: L.token, team: q('team').value }).catch(e => ({ ok: false, error: String(e) }));
      if (!r.ok) { q('msg').textContent = r.error; return; }
      setLogin(keep(r)); location.reload();
    };
    q('clear').onclick = async () => {
      const b = q('clear');
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '정말 지우기 (랩업 기록 · 팀 합의 · 결정 · 코멘트)'; return; }
      b.disabled = true; q('msg').textContent = '지우는 중…';
      const r = await post({ action: 'testClear', token: L.token }).catch(e => ({ ok: false, error: String(e) }));
      if (!r.ok) { b.disabled = false; q('msg').textContent = r.error; return; }
      q('msg').textContent = `${r.removed}건 지웠어요. 새로 고칩니다…`; setTimeout(() => location.reload(), 900);
    };
  }

  /* ---------- 과정 홈(첫 페이지) 말고는 로그인해야 봅니다 ---------- */
  function guard() {
    const p = location.pathname.replace(/index\.html$/, '');
    if (p === '/' || getLogin()) return;
    loginDialog({ forced: true, why: '이 페이지는 로그인한 사람만 볼 수 있어요. 이름이 ID이고, 처음이면 비밀번호를 정합니다.' });
  }

  /* ---------- 햄버거 메뉴 ---------- */
  function menu() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const top = document.querySelector('.top'); if (!top) return;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'bg-burger'; btn.setAttribute('aria-label', '메뉴');
    btn.innerHTML = '<i></i>메뉴'; top.appendChild(btn);
    const scrim = document.createElement('div'); scrim.className = 'bg-scrim';
    const panel = document.createElement('nav'); panel.className = 'bg-panel';
    document.body.appendChild(scrim); document.body.appendChild(panel);
    const close = () => { panel.classList.remove('on'); scrim.classList.remove('on'); };
    const draw = () => {
      const path = location.pathname.replace(/index\.html$/, '');
      const here = h => { const [p, hs] = h.split('#'); return p === path && (!hs || location.hash === '#' + hs); };
      const L = getLogin(), k = L ? L.kind : '';
      const see = w => !w || w === 'all' || (w === 'in' && L) || (w === 'real' && L && !L.test) || (w === 'out' && !L) || (w === 'learner' && k === 'learner') ||
        (w === 'staff' && (k === 'staff' || k === 'admin')) || (w === 'admin' && k === 'admin');
      let html = `<button class="x" aria-label="닫기">×</button><div class="who2">${L ? (L.test ? '🧪 ' : '') + esc(L.name) + ' · ' + esc(L.team ? L.team + ' ' + L.client : L.role) : '㈜배움결 프로젝트'}</div>`;
      MENU.filter(it => see(it.who)).forEach(it => {
        if (it.sep) { html += `<div class="sep">${esc(it.sep)}</div>`; return; }
        if (it.act) { html += `<button class="it" data-act="${it.act}">${esc(it.t)}</button>`; return; }
        html += `<a href="${it.h}" class="${here(it.h) ? 'on' : ''}">${esc(it.t)}</a>`;
        if (it.kids) html += '<div class="kids">' + it.kids.map(x => `<a href="${x[1]}">${esc(x[0])}</a>`).join('') + '</div>';
      });
      panel.innerHTML = html;
      panel.querySelector('.x').onclick = close;
      panel.querySelectorAll('a').forEach(a => a.addEventListener('click', close));
      const act = (n, f) => { const b = panel.querySelector(`[data-act="${n}"]`); if (b) b.onclick = () => { close(); f(); }; };
      act('pw', pwDialog); act('logout', logout); act('login', () => loginDialog());
    };
    btn.onclick = () => { draw(); panel.classList.add('on'); scrim.classList.add('on'); };
    scrim.onclick = close;
    window.addEventListener('bg-login', draw);
    testBar(); window.addEventListener('bg-login', testBar);
    guard();
  }

  window.BG = { AUTH, post, getLogin, setLogin, loginDialog, pwDialog, require, expired, logout, meLine, menu, esc,
    demoWho, demoMembers, CLIENTS, testDate };
})();
