/* 배움결 메일함 — 본문 이미지(캡처 붙여넣기)
 * 본문 글에는 [[이미지:번호]]만 들어가고, 그림 파일은 서버가 강사 드라이브의 '메일 이미지' 폴더에 비공개로 둡니다.
 * 볼 때는 로그인한 사람에게만 서버가 그림을 보내 줍니다(mailImgAdd · mailImg). app.js보다 먼저 부릅니다. */
const IMG_RE = /\[\[이미지:([\w-]{4,80})\]\]/g;
const IMG_MAX = 10;                 // 메일 한 통에 넣을 수 있는 장수
const IMGS = new Map();             // 번호 → data URL
const IMG_FAIL = new Map();         // 번호 → { why, at }
const IMG_UP = new Map();           // 올리는 중인 임시 번호 → { id, job }
const imgReal = id => (IMG_UP.get(id) || {}).id || id;

/** 이미 받은 그림은 이 탭 안에서 다시 받지 않습니다(탭을 닫으면 지워집니다) */
const imgKeep = (id, src) => { IMGS.set(id, src); try { sessionStorage.setItem('bg-img:' + id, src); } catch (e) { /* 자리가 없으면 메모리에만 */ } };
const imgSrc = id => { if (!IMGS.has(id)) { const v = sessionStorage.getItem('bg-img:' + id); if (v) IMGS.set(id, v); } return IMGS.get(id) || ''; };
const imgTag = id => { const s = imgSrc(id); return `<img class="mimg" data-img="${id}" alt="${s ? '본문 이미지' : '이미지를 불러오는 중…'}"${s ? ` src="${s}"` : ''}>`; };
const imgTags = html => html.replace(IMG_RE, (m, id) => imgTag(id));

/** app.js의 call()은 서버가 모르는 요청이면 연습 모드로 바꾸므로, 이미지는 따로 부릅니다 */
async function imgCall(body) {
  const r = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ token: (BG.getLogin() || {}).token }, body)) })).json();
  if (r && !r.ok && /알 수 없는 요청/.test(r.error || '')) r.error = '서버가 아직 이미지를 받을 준비가 안 됐어요. 강사에게 알려 주세요.';
  return r;
}

/* ---------- 보기: 화면에 나온 그림을 모아 한 번에 받습니다 ---------- */
let imgTimer = 0;
const imgBusy = new Set();
async function imgLoad() {
  const els = Array.from(document.querySelectorAll('img.mimg:not([src])')), want = [];
  els.forEach(el => {
    const id = el.dataset.img, s = imgSrc(id), f = IMG_FAIL.get(id);
    if (s) { el.src = s; el.alt = '본문 이미지'; }
    else if (f && Date.now() - f.at < 60e3) { el.alt = f.why; el.classList.add('bad'); }
    else if (!imgBusy.has(id) && !IMG_UP.has(id) && want.indexOf(id) < 0) want.push(id);
  });
  if (!want.length) return;
  const ids = want.slice(0, 20); ids.forEach(id => imgBusy.add(id));
  const r = API && !S.demoNote ? await imgCall({ action: 'mailImg', ids }).catch(() => ({ ok: false, error: '이미지를 불러오지 못했어요.' })) : { ok: true, imgs: {} };
  ids.forEach(id => {
    imgBusy.delete(id);
    const x = r.ok && r.imgs[id];
    if (x && /^data:image\/(png|jpeg|webp|gif);base64,[\w+/=]+$/.test(x.img)) imgKeep(id, x.img);
    else IMG_FAIL.set(id, { why: r.ok ? '이미지를 찾지 못했어요.' : r.error, at: Date.now() });
  });
  imgLoad();
}
new MutationObserver(() => { clearTimeout(imgTimer); imgTimer = setTimeout(imgLoad, 30); }).observe(document.documentElement, { childList: true, subtree: true });

/* 누르면 크게 */
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('img.mimg[src]');
  if (!el || el.closest('.ed')) return;
  const box = document.createElement('div'); box.className = 'imgbig'; box.innerHTML = '<button type="button" aria-label="닫기">×</button>';
  const big = document.createElement('img'); big.src = el.src; big.alt = '본문 이미지'; box.appendChild(big);
  const esc1 = ev => { if (ev.key === 'Escape') close(); }, close = () => { box.remove(); document.removeEventListener('keydown', esc1); };
  box.onclick = close; document.addEventListener('keydown', esc1);
  document.body.appendChild(box); box.querySelector('button').focus();
});

/* ---------- 올리기 ---------- */
const toUrl = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(blob); });
/** 큰 캡처는 줄입니다: 가로 1600 · 세로 4000 안쪽, 글자가 선명한 PNG가 700KB를 넘으면 JPEG */
async function imgShrink(file) {
  const bm = await createImageBitmap(file), k = Math.min(1, 1600 / bm.width, 4000 / bm.height);
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
  const g = c.getContext('2d'), out = (t, q) => new Promise(ok => c.toBlob(ok, t, q));
  g.imageSmoothingQuality = 'high'; g.drawImage(bm, 0, 0, c.width, c.height);
  let b = await out('image/png');
  if (b.size > 700e3) {
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    for (const q of [0.88, 0.75, 0.6]) { b = await out('image/jpeg', q); if (b.size < 1.2e6) break; }
  }
  return toUrl(b);
}
/** 보내기 전에: 올리는 중인 그림이 끝날 때까지 기다립니다 */
const imgReady = () => Promise.all(Array.from(IMG_UP.values()).map(x => x.job));

/* ---------- 쓰기: textarea를 그림이 보이는 칸으로 바꿉니다 ----------
 * textarea는 숨겨 두고 value를 이 칸과 잇습니다. 그래서 app.js는 전처럼 textarea의 value와 input 이벤트만 씁니다. */
function imgEditor(ta) {
  const ed = document.createElement('div'), bar = document.createElement('div');
  ed.className = 'ed'; ed.setAttribute('role', 'textbox'); ed.setAttribute('aria-multiline', 'true'); ed.setAttribute('aria-label', '본문');
  ed.contentEditable = 'plaintext-only';
  const plain = ed.contentEditable === 'plaintext-only'; if (!plain) ed.contentEditable = 'true';
  ed.style.minHeight = `calc(${ta.rows} * 1.6em + 18px)`;
  bar.className = 'edbar'; bar.innerHTML = '<button type="button" class="ghost small">🖼 이미지 넣기</button><span class="sub">캡처한 화면은 본문에 커서를 두고 Ctrl+V</span>';
  const note = bar.querySelector('span'), hint = note.textContent;

  /* 그림은 한 줄을 차지합니다. 화면에서는 줄바꿈 글자 없이 다음 글이 아래에 오므로, 읽을 때 줄바꿈을 넣고(read) 그릴 때 하나 뺍니다(draw) */
  const read = () => {
    let s = '', pic = false;
    const walk = n => n.childNodes.forEach(x => {
      if (pic && (x.nodeType !== 3 || x.data)) { s += '\n'; pic = false; }
      if (x.nodeType === 3) s += x.data;
      else if (x.nodeName === 'IMG') { if (x.dataset.img) { s += `[[이미지:${imgReal(x.dataset.img)}]]`; pic = true; } }
      else if (x.nodeName === 'BR') s += '\n';
      else { if (/^(DIV|P|LI)$/.test(x.nodeName) && s && !s.endsWith('\n')) s += '\n'; walk(x); }
    });
    walk(ed); return s.replace(/\u00a0/g, ' ').replace(/(\[\[이미지:[\w-]+\]\]\n)\n$/, '$1');
  };
  const draw = v => { ed.innerHTML = imgTags(BG.esc(String(v == null ? '' : v).replace(/\r/g, '').replace(/(\[\[이미지:[\w-]+\]\])\n(?=[\s\S])/g, '$1'))); };
  const changed = () => ta.dispatchEvent(new Event('input', { bubbles: true }));
  draw(ta.value);
  Object.defineProperty(ta, 'value', { configurable: true, get: read, set: draw });
  ta.hidden = true; ta.after(ed, bar);

  /* 파일 고르기 창을 다녀와도 커서 자리를 기억합니다 */
  let last = null;
  const mark = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.getRangeAt(0).commonAncestorContainer)) last = s.getRangeAt(0).cloneRange(); };
  ['keyup', 'mouseup', 'input', 'blur'].forEach(k => ed.addEventListener(k, mark));
  ed.addEventListener('input', changed);

  function put(img) {
    let r = last;
    if (!r || !ed.contains(r.commonAncestorContainer)) { r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); }
    r.deleteContents();
    const pre = document.createRange(); pre.selectNodeContents(ed); pre.setEnd(r.startContainer, r.startOffset);
    const before = pre.toString(), tail = document.createTextNode('\n'), f = document.createDocumentFragment();
    if (before && !before.endsWith('\n')) f.append('\n');
    f.append(img, tail); r.insertNode(f);
    r.setStart(tail, 1); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); last = r.cloneRange();
  }
  async function add(file) {
    if ((read().match(IMG_RE) || []).length >= IMG_MAX) { note.textContent = `이미지는 메일 한 통에 ${IMG_MAX}장까지 넣을 수 있어요.`; return; }
    if (BG.readOnly()) { note.textContent = BG.RO_MSG; return; }
    const tmp = 'tmp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), up = { id: '', job: null };
    IMG_UP.set(tmp, up);
    const img = document.createElement('img'); img.className = 'mimg up'; img.dataset.img = tmp; img.alt = '이미지를 올리는 중…';
    put(img); changed(); note.textContent = '이미지를 올리는 중…';
    up.job = (async () => {
      let r;
      try {
        const url = await imgShrink(file).catch(() => { throw new Error('이 파일은 이미지로 읽지 못했어요. PNG나 JPG로 넣어 주세요.'); });
        IMGS.set(tmp, url); document.querySelectorAll(`img[data-img="${tmp}"]`).forEach(x => { x.src = url; });
        r = API && !S.demoNote ? await imgCall({ action: 'mailImgAdd', data: url }) : { ok: true, id: 'demo-' + tmp };
      } catch (e) { r = { ok: false, error: e.message || String(e) }; }
      if (r.ok) { up.id = r.id; imgKeep(r.id, IMGS.get(tmp)); }
      document.querySelectorAll(`img[data-img="${tmp}"]`).forEach(x => { if (r.ok) { x.dataset.img = r.id; x.classList.remove('up'); x.alt = '본문 이미지'; } else x.remove(); });
      if (r.ok) up.job = null; else IMG_UP.delete(tmp);
      note.textContent = r.ok ? hint : '이미지를 넣지 못했어요: ' + r.error;
      if (ta.isConnected) changed();
      return r.ok;
    })();
    return up.job;
  }
  const pics = list => Array.from(list || []).filter(f => /^image\//.test(f.type));
  ed.addEventListener('paste', e => {
    const d = e.clipboardData, text = d.getData('text/plain'), fs = pics(d.files);
    /* 워드·엑셀에서 복사하면 글과 그림이 함께 옵니다. 글이 있으면 글을 붙입니다 */
    if (!text.trim() && fs.length) { e.preventDefault(); mark(); fs.forEach(add); }
    else if (!plain) { e.preventDefault(); document.execCommand('insertText', false, text); }
  });
  ed.addEventListener('dragover', e => { if (Array.from(e.dataTransfer.types).indexOf('Files') >= 0) e.preventDefault(); });
  ed.addEventListener('drop', e => { if (e.dataTransfer.files.length) { e.preventDefault(); pics(e.dataTransfer.files).forEach(add); } });
  bar.querySelector('button').onclick = () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true;
    i.onchange = () => pics(i.files).forEach(add); i.click();
  };
}
