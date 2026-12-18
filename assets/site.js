/* 배움결 사이트 공통: 햄버거 메뉴 · 공통 팀코드(랩업 · Gate · 모의 신고) · 코드 바꾸기 팝업
 * 각 페이지에서 <script src="/assets/site.js"></script> 후 BG.menu() 를 부릅니다. */
(function () {
  /* 공통 팀코드를 맡는 웹 앱(= 팀 랩업 Apps Script). 비우면 브라우저 안 연습 모드. */
  const AUTH = 'https://script.google.com/macros/s/AKfycbyrxVyzISqUUpjY7_qi-2BydIHM7CITsTpDh6emj7_KZqivRij13xhCACehnlScAtS0DA/exec';
  const LOGIN = 'bg-login';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const MENU = [
    { t: '과정 홈', h: '/', kids: [['오늘', '/#today'], ['전체 일정', '/#schedule']] },
    { t: '팀 랩업', h: '/wrapup/', kids: [['랩업 쓰기', '/wrapup/#wrap'], ['팀 보드', '/wrapup/#board'], ['내 기록', '/wrapup/#mine']] },
    { t: 'Gate Agent', h: '/gate/' },
    { t: '모의 훈련신고 센터', h: '/filing/', kids: [['안내', '/filing/#guide'], ['신고하기', '/filing/#new'], ['우리 팀 현황', '/filing/#mine']] },
    { t: '고객사 소개', h: '/clients/' },
    { sep: '내 팀' },
    { t: '팀코드 바꾸기 (Change Code)', act: 'change' },
    { t: '나가기', act: 'logout' },
    { sep: '운영진 · 강사' },
    { t: '랩업 운영 (코멘트)', h: '/wrapup/#admin' },
    { t: '과정 홈 Admin (자료 · 팀코드)', h: '/#admin' },
    { t: 'Gate Admin', h: '/gate/#admin' },
    { t: '모의 신고 심사 · Admin', h: '/filing/#review', kids: [['강사 심사', '/filing/#review'], ['Admin', '/filing/#admin']] }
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
.bg-modal input{width:100%;box-sizing:border-box;font:inherit;font-size:15px;padding:9px 11px;border:1px solid light-dark(#e3e6ee,#2c3152);border-radius:8px;background:light-dark(#fff,#12152a);color:inherit}
.bg-modal .row{display:flex;gap:8px;justify-content:flex-end;margin-top:16px}
.bg-modal button{font:inherit;font-weight:600;border:0;border-radius:8px;padding:9px 16px;cursor:pointer;background:#1E2761;color:#fff}
.bg-modal button.ghost{background:light-dark(#eef1fb,#232a4d);color:inherit}
.bg-modal .err{color:light-dark(#b42318,#ff8a80);font-size:14px;margin-top:8px;min-height:1em}`;

  /* ---------- 저장 ---------- */
  const getLogin = () => { try { return JSON.parse(localStorage.getItem(LOGIN) || 'null'); } catch (e) { return null; } };
  const setLogin = v => { if (v) localStorage.setItem(LOGIN, JSON.stringify(v)); else localStorage.removeItem(LOGIN); };

  /* ---------- 연습 모드 팀코드 ---------- */
  const DK = 'bg-demo-codes';
  function demoCodes() {
    let d = null; try { d = JSON.parse(localStorage.getItem(DK) || 'null'); } catch (e) {}
    if (!d) { d = { '1팀': ['team1-code', true], '2팀': ['team2-code', true], '3팀': ['team3-code', true], '4팀': ['team4-code', true] }; localStorage.setItem(DK, JSON.stringify(d)); }
    return d;
  }
  const CLIENTS = { '1팀': '한결생활', '2팀': '코드스텝아카데미', '3팀': '푸른내일청소년재단', '4팀': '브루앤코' };
  function demoTeamByCode(code) {
    const d = demoCodes(); const t = Object.keys(d).find(k => d[k][0] === String(code || '').trim());
    return t ? { team: t, client: CLIENTS[t], mustChange: d[t][1], members: ['가', '나', '다', '라'].map(x => `${t.replace('팀', '')}팀 학습자${x}`) } : null;
  }
  function demoChange(code, newCode) {
    const t = demoTeamByCode(code); if (!t) return { ok: false, error: '지금 팀코드가 맞지 않습니다.' };
    newCode = String(newCode || '').trim();
    if (!/^[0-9A-Za-z가-힣_-]{4,20}$/.test(newCode)) return { ok: false, error: '새 코드는 4~20자, 글자·숫자·-·_ 만 씁니다.' };
    if (/^team\d-code$/i.test(newCode)) return { ok: false, error: '처음 코드와 다른 코드를 정해 주세요.' };
    const d = demoCodes(); if (Object.keys(d).some(k => k !== t.team && d[k][0] === newCode)) return { ok: false, error: '다른 코드를 정해 주세요.' };
    d[t.team] = [newCode, false]; localStorage.setItem(DK, JSON.stringify(d)); return { ok: true, team: t.team, code: newCode };
  }

  async function post(body) {
    const r = await fetch(AUTH, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    return r.json();
  }
  async function auth(code) {
    if (!AUTH) { const t = demoTeamByCode(code); return t ? Object.assign({ ok: true }, t) : { ok: false, error: '팀코드가 맞지 않습니다.' }; }
    return post({ action: 'auth', code: code });
  }
  async function changeCode(code, newCode) {
    if (!AUTH) return demoChange(code, newCode);
    return post({ action: 'changeCode', code: code, newCode: newCode });
  }

  /* ---------- 코드 바꾸기 팝업 ---------- */
  function changeDialog(opt) {
    opt = opt || {};
    return new Promise(resolve => {
      const m = document.createElement('div'); m.className = 'bg-modal';
      m.innerHTML = `<div class="card" role="dialog" aria-modal="true">
        <h3>${opt.forced ? '처음 들어오셨네요. 팀코드를 새로 정해 주세요' : '팀코드 바꾸기'}</h3>
        <p>${opt.forced ? `${esc(opt.team || '')} 처음 코드는 누구나 알 수 있어서, 우리 팀만 아는 코드로 바꿉니다.` : ''} 바꾼 코드는 <b>랩업 · Gate · 모의 신고</b> 세 곳에 함께 적용됩니다. 바꾼 뒤 팀원에게 슬랙으로 알려 주세요.</p>
        ${opt.forced ? '' : `<label>지금 팀코드</label><input data-k="cur" autocomplete="off" value="${esc(opt.code || '')}">`}
        <label>새 팀코드 <small style="font-weight:400">(4~20자)</small></label><input data-k="n1" autocomplete="off">
        <label>새 팀코드 한 번 더</label><input data-k="n2" autocomplete="off">
        <div class="err" data-k="err"></div>
        <div class="row">${opt.forced ? '' : '<button class="ghost" data-k="no">취소</button>'}<button data-k="ok">바꾸기</button></div></div>`;
      document.body.appendChild(m);
      const q = k => m.querySelector(`[data-k="${k}"]`);
      (q('cur') && !q('cur').value ? q('cur') : q('n1')).focus();
      if (q('no')) q('no').onclick = () => { m.remove(); resolve(null); };
      q('ok').onclick = async () => {
        const cur = opt.forced ? opt.code : q('cur').value.trim(), n1 = q('n1').value.trim();
        if (!n1 || n1 !== q('n2').value.trim()) { q('err').textContent = '새 코드 두 칸이 같아야 합니다.'; return; }
        q('ok').disabled = true; q('err').textContent = '바꾸는 중…';
        const r = await changeCode(cur, n1).catch(e => ({ ok: false, error: String(e) }));
        q('ok').disabled = false;
        if (!r.ok) { q('err').textContent = r.error; return; }
        const L = getLogin() || {}; setLogin(Object.assign(L, { code: r.code, team: r.team }));
        m.querySelector('.card').innerHTML = `<h3>바꿨어요</h3><p>${esc(r.team)}의 새 팀코드는 <b style="font-size:17px">${esc(r.code)}</b> 입니다. 지금 팀 슬랙 채널에 알려 주세요.</p><div class="row"><button data-k="done">확인</button></div>`;
        m.querySelector('[data-k="done"]').onclick = () => { m.remove(); window.dispatchEvent(new CustomEvent('bg-code-changed', { detail: r })); resolve(r.code); };
      };
    });
  }

  /** 팀코드 확인 + 처음이면 바꾸기 팝업. 돌려주는 값: {ok, code, team, client, members} */
  async function ensure(code) {
    const r = await auth(code).catch(e => ({ ok: false, error: '연결에 실패했습니다: ' + e }));
    if (!r.ok) return r;
    if (r.mustChange) {
      const nc = await changeDialog({ forced: true, code: code, team: r.team });
      if (!nc) return { ok: false, error: '팀코드를 바꿔야 들어갈 수 있습니다.' };
      code = nc;
    }
    return Object.assign({}, r, { ok: true, code: code, mustChange: false });
  }

  /* ---------- 햄버거 메뉴 ---------- */
  function menu() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const top = document.querySelector('.top'); if (!top) return;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'bg-burger'; btn.setAttribute('aria-label', '메뉴');
    btn.innerHTML = '<i></i>메뉴'; top.appendChild(btn);
    const scrim = document.createElement('div'); scrim.className = 'bg-scrim';
    const panel = document.createElement('nav'); panel.className = 'bg-panel';
    const path = location.pathname.replace(/index\.html$/, '');
    const here = h => { const [p, hs] = h.split('#'); return p === path && (!hs || location.hash === '#' + hs); };
    const L = getLogin();
    let html = `<button class="x" aria-label="닫기">×</button><div class="who2">${L && L.team ? esc(L.team) + (L.name ? ' · ' + esc(L.name) : '') : '㈜배움결 프로젝트'}</div>`;
    MENU.forEach(it => {
      if (it.sep) { html += `<div class="sep">${esc(it.sep)}</div>`; return; }
      if (it.act) { html += `<button class="it" data-act="${it.act}">${esc(it.t)}</button>`; return; }
      html += `<a href="${it.h}" class="${here(it.h) ? 'on' : ''}">${esc(it.t)}</a>`;
      if (it.kids) html += '<div class="kids">' + it.kids.map(k => `<a href="${k[1]}">${esc(k[0])}</a>`).join('') + '</div>';
    });
    panel.innerHTML = html;
    document.body.appendChild(scrim); document.body.appendChild(panel);
    const close = () => { panel.classList.remove('on'); scrim.classList.remove('on'); };
    btn.onclick = () => { panel.classList.add('on'); scrim.classList.add('on'); };
    scrim.onclick = close; panel.querySelector('.x').onclick = close;
    panel.querySelectorAll('a').forEach(a => a.addEventListener('click', close));
    panel.querySelector('[data-act="change"]').onclick = async () => { close(); const L2 = getLogin(); await changeDialog({ code: L2 && L2.code }); };
    panel.querySelector('[data-act="logout"]').onclick = () => { setLogin(null); localStorage.removeItem('baeumgyeol-wrapup-login'); location.reload(); };
  }

  window.BG = { AUTH: AUTH, auth: auth, ensure: ensure, changeDialog: changeDialog, getLogin: getLogin, setLogin: setLogin, menu: menu, demoTeamByCode: demoTeamByCode, esc: esc };
})();
