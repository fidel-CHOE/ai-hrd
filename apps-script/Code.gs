/**
 * 배움결 모의 훈련신고 센터 — Apps Script 백엔드
 * 교육용 연습 시스템입니다. 실제 기관에 신고되지 않습니다.
 *
 * 시트 3개를 씁니다(setup()이 만들어 줍니다).
 *   설정   : key | value | 메모      — 기한·수료 기준·강사 코드
 *   팀     : 팀 | 팀코드 | 고객사     — 팀별 제출 코드
 *   신고   : 신고 1건 = 1행(현재 상태)
 *   이력   : 제출·심사 한 번 = 1행(History, 지우지 않음). 없으면 저절로 생깁니다.
 * Admin 모드: 화면의 Admin 탭에서 강사 코드로 현황·History를 봅니다.
 */

const SHEET_CONFIG = '설정';
const SHEET_TEAMS = '팀';
const SHEET_FILINGS = '신고';
const SHEET_HISTORY = '이력';
const HISTORY_HEADERS = ['시각', '구분', '신고번호', '팀', '신고종류', '상태', '내용', '이전 상태'];

const TYPES = {
  RECOG: '훈련과정 인정신청',
  START: '훈련 실시신고',
  CHANGE: '변경신고',
  DONE: '완료신고(수료자 보고·비용 신청)'
};

const FILING_HEADERS = ['신고번호', '제출시각', '팀', '신고종류', '과정명', '기준일', '내용(JSON)',
  '자동점검', '상태', '심사의견', '심사시각', '원신고번호'];

/** 처음 한 번 실행: 시트와 기본 설정을 만듭니다. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = ss.getSheetByName(SHEET_CONFIG) || ss.insertSheet(SHEET_CONFIG);
  if (cfg.getLastRow() === 0) {
    cfg.appendRow(['key', 'value', '메모']);
    cfg.getRange(2, 1, 7, 3).setValues([
      ['INSTRUCTOR_CODE', 'change-me', '강사 심사 코드. 학습자에게 알려 주지 마세요'],
      ['RECOG_DAYS_BEFORE', 14, '[확인 필요] 인정신청: 훈련 개시일 며칠 전까지'],
      ['START_DAYS_BEFORE', 3, '[확인 필요] 실시신고: 훈련 개시일 며칠 전까지'],
      ['CHANGE_DAYS_BEFORE', 1, '[확인 필요] 변경신고: 변경 적용일 며칠 전까지'],
      ['DONE_DAYS_AFTER', 30, '[확인 필요] 완료신고: 훈련 종료일 후 며칠 이내'],
      ['ATTENDANCE_MIN', 0.8, '[확인 필요] 수료 기준 출석률(0~1)'],
      ['OPEN', 'Y', 'N이면 제출을 받지 않음']
    ]);
  }
  if (cfg.getDataRange().getValues().every(r => String(r[0]) !== 'TEAM_SHEET_ID'))
    cfg.appendRow(['TEAM_SHEET_ID', '', '공통 팀코드: 팀 랩업 시트의 ID(주소의 /d/ 와 /edit 사이). 넣으면 이 시트의 팀 탭 대신 그 코드를 씀']);
  const teams = ss.getSheetByName(SHEET_TEAMS) || ss.insertSheet(SHEET_TEAMS);
  if (teams.getLastRow() === 0) {
    teams.appendRow(['팀', '팀코드', '고객사']);
    teams.getRange(2, 1, 4, 3).setValues([
      ['1팀', 'team1-code', '한결생활'],
      ['2팀', 'team2-code', '코드스텝아카데미'],
      ['3팀', 'team3-code', '푸른내일청소년재단'],
      ['4팀', 'team4-code', '브루앤코']
    ]);
  }
  const f = ss.getSheetByName(SHEET_FILINGS) || ss.insertSheet(SHEET_FILINGS);
  if (f.getLastRow() === 0) {
    f.appendRow(FILING_HEADERS);
    f.setFrozenRows(1);
  }
  historySheet_();
}

/** 이력 시트(없으면 만듦) */
function historySheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(SHEET_HISTORY);
  if (!h) { h = ss.insertSheet(SHEET_HISTORY); h.appendRow(HISTORY_HEADERS); h.setFrozenRows(1); }
  return h;
}

function addHistory_(kind, id, team, type, status, content, prev) {
  historySheet_().appendRow([new Date(), kind, id, team, type, status, content || '', prev || '']);
}

/* ---------- 입출력 ---------- */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const p = e.parameter || {};
    if (p.action === 'config') return json_({ ok: true, config: publicConfig_(), types: TYPES });
    if (p.action === 'list') {
      const team = teamByCode_(p.code);
      if (!team) return json_({ ok: false, error: '팀코드가 맞지 않습니다.' });
      return json_({ ok: true, team: team, filings: listFilings_(team) });
    }
    if (p.action === 'review-list') {
      if (!isInstructor_(p.code)) return json_({ ok: false, error: '강사 코드가 맞지 않습니다.' });
      return json_({ ok: true, filings: listFilings_(null) });
    }
    return json_({ ok: true, service: '배움결 모의 훈련신고 센터' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/** 화면은 Content-Type: text/plain 으로 JSON을 보냅니다(브라우저 사전 요청을 피하려고). */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    if (body.action === 'submit') return json_(submit_(body));
    if (body.action === 'review') return json_(review_(body));
    if (body.action === 'admin') return json_(admin_(body));
    return json_({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- 설정 ---------- */

function config_() {
  const rows = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_CONFIG).getDataRange().getValues();
  const c = {};
  rows.slice(1).forEach(r => { if (r[0]) c[String(r[0]).trim()] = r[1]; });
  return c;
}

/** 강사 코드는 빼고 화면에 보여 줄 값만 */
function publicConfig_() {
  const c = config_();
  delete c.INSTRUCTOR_CODE;
  return c;
}

function teamByCode_(code) {
  if (!code) return null;
  // 공통 팀코드: TEAM_SHEET_ID(팀 랩업 시트)가 있으면 그 시트의 '팀' 탭만 봅니다.
  const centralId = String(config_().TEAM_SHEET_ID || '').trim();
  if (centralId) {
    try {
      const c = SpreadsheetApp.openById(centralId).getSheetByName('팀').getDataRange().getValues();
      const h = c.slice(1).find(r => r[0] && String(r[1]).trim() === String(code).trim());
      return h ? String(h[0]).trim() : null;
    } catch (e) { return null; }
  }
  const rows = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TEAMS).getDataRange().getValues();
  const hit = rows.slice(1).find(r => String(r[1]).trim() === String(code).trim());
  return hit ? String(hit[0]) : null;
}

function isInstructor_(code) {
  const c = config_();
  return code && String(code).trim() === String(c.INSTRUCTOR_CODE).trim() && c.INSTRUCTOR_CODE !== 'change-me';
}

/* ---------- 날짜 ---------- */

function day_(s) {               // 'YYYY-MM-DD' → 그날 0시(스크립트 시간대)
  if (!s) return null;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
function today_() { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
function diffDays_(a, b) { return Math.round((a - b) / 86400000); }   // a - b (일)

/* ---------- 자동 점검 ---------- */

function check_(type, d, c, related) {
  const notes = [];
  const t = today_();
  if (type === 'RECOG' || type === 'START') {
    const start = day_(d.startDate);
    const need = Number(type === 'RECOG' ? c.RECOG_DAYS_BEFORE : c.START_DAYS_BEFORE);
    if (!start) notes.push('✗ 훈련 개시일이 없습니다.');
    else {
      const left = diffDays_(start, t);
      if (left < need) notes.push('✗ 기한 초과: 개시일 ' + need + '일 전까지 제출해야 하는데 ' + left + '일 전에 제출했습니다.');
      else notes.push('✓ 기한 안: 개시일 ' + left + '일 전 제출(기준 ' + need + '일 전).');
    }
    if (type === 'START') {
      if (!related) notes.push('✗ 승인된 인정신청 번호가 없습니다. 인정 전 실시는 지원 대상이 아닐 수 있습니다.');
      const n = (d.trainees || '').split('\n').filter(x => x.trim()).length;
      notes.push((n > 0 ? '✓' : '✗') + ' 훈련생 ' + n + '명 등록.');
    }
  }
  if (type === 'CHANGE') {
    const eff = day_(d.effectiveDate);
    const need = Number(c.CHANGE_DAYS_BEFORE);
    if (!related) notes.push('✗ 변경할 원 신고번호가 없습니다.');
    if (!eff) notes.push('✗ 변경 적용일이 없습니다.');
    else {
      const left = diffDays_(eff, t);
      notes.push((left >= need ? '✓ 기한 안' : '✗ 기한 초과') + ': 변경 적용일 ' + left + '일 전 제출(기준 ' + need + '일 전).');
    }
  }
  if (type === 'DONE') {
    const end = day_(d.endDate);
    const need = Number(c.DONE_DAYS_AFTER);
    if (!related) notes.push('✗ 승인된 실시신고 번호가 없습니다.');
    if (!end) notes.push('✗ 훈련 종료일이 없습니다.');
    else {
      const after = diffDays_(t, end);
      if (after < 0) notes.push('✗ 훈련이 아직 끝나지 않았습니다(종료일 ' + d.endDate + ').');
      else notes.push((after <= need ? '✓ 기한 안' : '✗ 기한 초과') + ': 종료 ' + after + '일 후 제출(기준 ' + need + '일 이내).');
    }
    const min = Number(c.ATTENDANCE_MIN);
    const rows = attendance_(d.attendance);
    const pass = rows.filter(r => r.rate >= min).length;
    notes.push('수료 판정(출석률 ' + Math.round(min * 100) + '% 이상): ' + pass + '명 수료 / ' + (rows.length - pass) + '명 미수료.');
    if (Number(d.claimCount) && Number(d.claimCount) !== pass)
      notes.push('✗ 비용 신청 인원(' + d.claimCount + '명)이 수료 인원(' + pass + '명)과 다릅니다.');
    const ev = d.evidence || [];
    ['출석부', '수료자 명단', '훈련비 증빙(세금계산서 등)'].forEach(x => {
      if (ev.indexOf(x) < 0) notes.push('✗ 증빙 빠짐: ' + x);
    });
  }
  return notes;
}

/** "이름, 출석시간, 총시간" 줄들 → [{name, rate}] */
function attendance_(text) {
  return String(text || '').split('\n').map(l => l.split(/[,\t]/).map(x => x.trim())).filter(a => a[0])
    .map(a => ({ name: a[0], rate: Number(a[2]) > 0 ? Number(a[1]) / Number(a[2]) : 0 }));
}

/* ---------- 제출 ---------- */

function submit_(b) {
  const c = config_();
  if (String(c.OPEN).toUpperCase() === 'N') return { ok: false, error: '지금은 제출을 받지 않습니다.' };
  const team = teamByCode_(b.code);
  if (!team) return { ok: false, error: '팀코드가 맞지 않습니다.' };
  if (!TYPES[b.type]) return { ok: false, error: '신고 종류가 맞지 않습니다.' };
  const d = b.data || {};

  // 이어지는 신고는 승인된 앞 신고가 있어야 함: 실시←인정, 변경←인정/실시, 완료←실시
  let related = null;
  if (b.type !== 'RECOG') {
    const need = { START: ['RECOG'], CHANGE: ['RECOG', 'START'], DONE: ['START'] }[b.type];
    const prev = listFilings_(team).find(f => f.id === String(d.refId || '').trim());
    if (prev && need.indexOf(prev.typeKey) >= 0 && prev.status === '승인') related = prev;
  }

  const notes = check_(b.type, d, c, related);
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_FILINGS);
  const seq = sh.getLastRow();                       // 머리행 포함이라 1부터
  const id = b.type + '-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MMdd') + '-' + ('00' + seq).slice(-3);
  const baseDate = d.startDate || d.effectiveDate || d.endDate || '';
  sh.appendRow([id, new Date(), team, b.type, d.courseName || (related && related.courseName) || '', baseDate,
    JSON.stringify(d), notes.join('\n'), '제출', '', '', related ? related.id : (d.refId || '')]);
  addHistory_('제출', id, team, b.type, '제출', notes.join('\n'), '');
  return { ok: true, id: id, notes: notes };
}

/* ---------- 심사 ---------- */

function review_(b) {
  if (!isInstructor_(b.code)) return { ok: false, error: '강사 코드가 맞지 않습니다.' };
  if (['승인', '반려', '보완 요청'].indexOf(b.decision) < 0) return { ok: false, error: '심사 결과가 맞지 않습니다.' };
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_FILINGS);
  const ids = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(b.id));
  if (i < 0) return { ok: false, error: '신고번호를 찾지 못했습니다.' };
  const row = sh.getRange(i + 2, 1, 1, FILING_HEADERS.length).getValues()[0];
  sh.getRange(i + 2, 9, 1, 3).setValues([[b.decision, b.comment || '', new Date()]]);
  addHistory_('심사', String(b.id), row[2], row[3], b.decision, b.comment || '', row[8]);
  return { ok: true };
}

/* ---------- Admin ---------- */

function admin_(b) {
  if (!isInstructor_(b.code)) return { ok: false, error: '강사 코드가 맞지 않습니다.' };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const h = historySheet_();
  const history = h.getLastRow() < 2 ? [] : h.getRange(2, 1, h.getLastRow() - 1, HISTORY_HEADERS.length).getValues()
    .map(r => ({ at: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), kind: r[1], id: String(r[2]), team: String(r[3]),
      typeKey: r[4], type: TYPES[r[4]] || r[4], status: r[5], content: String(r[6]), prev: String(r[7]) }));
  const teams = ss.getSheetByName(SHEET_TEAMS).getDataRange().getValues().slice(1).filter(r => r[0])
    .map(r => ({ team: String(r[0]), client: String(r[2]) }));
  return { ok: true, filings: listFilings_(null), history: history, teams: teams, config: publicConfig_(), types: TYPES, sheetUrl: ss.getUrl() };
}

/* ---------- 목록 ---------- */

function listFilings_(team) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_FILINGS);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, FILING_HEADERS.length).getValues()
    .filter(r => r[0] && (!team || r[2] === team))
    .map(r => ({
      id: String(r[0]), submittedAt: r[1] ? new Date(r[1]).toISOString() : '', team: r[2],
      typeKey: r[3], type: TYPES[r[3]] || r[3], courseName: r[4], baseDate: r[5] instanceof Date
        ? Utilities.formatDate(r[5], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(r[5]),
      data: safeParse_(r[6]), notes: String(r[7]), status: r[8], comment: r[9],
      reviewedAt: r[10] ? new Date(r[10]).toISOString() : '', refId: r[11]
    }))
    .reverse();
}

function safeParse_(s) { try { return JSON.parse(s); } catch (e) { return {}; } }
