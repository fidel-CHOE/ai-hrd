/**
 * 배움결 팀 랩업 — Apps Script 백엔드
 * 아침 Scrum · 저녁 Wrap-up · 팀 합의 · 결정 기록을 Google Sheets에 저장합니다.
 *
 * 시트(setup()이 만들어 줍니다)
 *   설정   : key | value | 메모
 *   팀     : 팀 | 팀코드 | 고객사
 *   명단   : 이름 | 팀            ← 학습자 이름은 여기에만 둡니다(저장소에 넣지 않음)
 *   일정   : 날짜(YYYY-MM-DD) | 구분 | 주요 내용 | 오늘의 질문
 *   기록   : 개인 기록 1건(사람 × 날짜 × 아침/저녁) = 1행
 *   팀합의 : 팀 × 날짜 = 1행
 *   결정   : 결정 1건 = 1행
 *   자료   : 날짜(YYYY-MM-DD 또는 공통) | 제목 | 형식 | 링크 | 메모   ← 과정 홈(/)의 '오늘의 자료'
 */

const TZ = 'Asia/Seoul';
const SH = { CFG: '설정', TEAMS: '팀', ROSTER: '명단', DAYS: '일정', ENTRIES: '기록', TEAMDAY: '팀합의', DECISIONS: '결정', MATERIALS: '자료' };
const H = {
  ENTRIES: ['키', '날짜', '구분', '팀', '이름', '내용(JSON)', '저장시각', '강사 코멘트', '코멘트 시각'],
  TEAMDAY: ['키', '날짜', '팀', '내용(JSON)', '마지막 수정', '저장시각'],
  DECISIONS: ['결정번호', '날짜', '팀', '결정', '이유·근거', '담당', '상태', '작성자', '저장시각']
};

const DEFAULT_DAYS = [
  ['2026-12-21', 'P4', 'D1 입사 첫날 · 문제 가설 · 인터뷰 · 요구분석 (G1)', '의뢰 메일의 "증상"과 내가 세운 "진짜 문제" 가설은 무엇이 다른가?'],
  ['2026-12-22', 'P4', 'D2 프로그램 체계도 · 학습목표 · 개략설계 (G2)', '체계도에서 핵심 과정을 하나 고른 기준은 무엇이었나?'],
  ['2026-12-23', 'P4', 'D3 레슨 설계 · 모집 메일 · 평가 명세 (G3)', 'AI 초안에서 내가 고친 곳과, 고친 이유는?'],
  ['2026-12-24', 'P4', 'D4 운영 계획 · 제안서 · G4 심사', 'G4에서 받은 질문 중 다음에 미리 준비할 것은?'],
  ['2026-12-30', 'P6', '경쟁 PT · 위탁사 선정', '심사자(고객사)로 볼 때 가장 설득력 있던 제안의 이유는?'],
  ['2026-12-31', 'P6', '킥오프 · 역할 계약 · 과정 구조', '역할 계약에서 내가 맡은 것과, 팀이 나에게 기대하는 것은?'],
  ['2027-01-04', 'P6', '과정 개요서 · 개략설계 · 흐름도', '팀 과정 구조에서 아직 합의되지 않은 칸은 어디인가?'],
  ['2027-01-05', 'P6', '모듈·레슨 설계 · 출정식', '멘토 피드백 중 우리 설계를 바꿀 한 가지는?'],
  ['2027-01-06', 'P6', '평가 명세 · PRD 판정기 · 브리핑①', 'PRD 판정기에서 어디서 막혔고 어떻게 고쳤나?'],
  ['2027-01-07', 'P6', '상호 리뷰① · 사전 보고서 · 브리핑②', '리뷰에서 가져온 것 1개와 준 것 1개는?'],
  ['2027-01-08', 'P6', 'Gate① 설계 심사 · 모의 실시신고', 'Gate①에서 보류된(또는 통과한) 이유를 한 줄로 쓴다면?'],
  ['2027-01-11', 'P6', '개발 착수 Forms·DB (오후 취업박람회)', '설계서와 실제 화면이 달라진 곳은 어디인가?'],
  ['2027-01-12', 'P6', '자동 안내 · 교안 · 홍보·모집', '첫 사용자 후기에서 고칠 한 가지는?'],
  ['2027-01-13', 'P6', '학습도우미 (오후 1차 멘토링)', '학습도우미가 "근거 없음"으로 보류해야 하는 질문은 어떤 것인가?'],
  ['2027-01-14', 'P6', '통합 · 변경 요청 대응 · 중간 동료평가', '고객사 변경 요청을 받아들일지 정한 기준은?'],
  ['2027-01-15', 'P6', 'Gate② 시스템 시연 · 파일럿 준비', '파일럿 날 가장 걱정되는 장면과 대비책은?'],
  ['2027-01-18', 'P6', '강의스킬 Day1 · 내 차시 다듬기', '내 차시에서 학습자가 가장 헷갈릴 지점은 어디인가?'],
  ['2027-01-19', 'P6', '강의스킬 Day2 · 파일럿 강의', '파일럿 데이터(L1·L2)가 말해 준 것 한 가지는?'],
  ['2027-01-20', 'P6', '현직자 특강 · 2차 멘토링', '멘토링에서 들은 현업의 기준 중 우리 결과물에 넣을 것은?'],
  ['2027-01-21', 'P6', 'MK 신규 의뢰 · AI 스프린트', 'P4 D1 과제를 다시 해 보니 무엇이 빨라지고 무엇이 그대로였나?'],
  ['2027-01-22', 'P6', '개인 Skill 완성 · 공유회', '내 Skill에서 AI에게 맡기지 않은 판단은 무엇인가?'],
  ['2027-01-25', 'P6', 'Gate③ · 최종 발표회', '7주 전체에서 가장 큰 배움 한 줄과, 포트폴리오 문장 3개는?'],
  ['2027-01-26', 'P6', '수료', '다음 프로젝트에서도 계속할 습관 한 가지는?']
];

/** 처음 한 번 실행 */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = sheet_(SH.CFG);
  if (cfg.getLastRow() === 0) {
    cfg.appendRow(['key', 'value', '메모']);
    cfg.getRange(2, 1, 4, 3).setValues([
      ['ADMIN_CODE', 'change-me', '강사 코드. change-me면 Admin이 막혀 있음'],
      ['OPEN', 'Y', 'N이면 저장을 받지 않음(읽기는 됨)'],
      ['ALLOW_FUTURE', 'N', 'Y면 오늘 이후 날짜에도 쓸 수 있음(사전 점검용)'],
      ['NOTICE', '', '과정 홈 맨 위에 띄울 한 줄 공지(비우면 안 보임)']
    ]);
  }
  const teams = sheet_(SH.TEAMS);
  if (teams.getLastRow() === 0) {
    teams.appendRow(['팀', '팀코드', '고객사']);
    teams.getRange(2, 1, 4, 3).setValues([
      ['1팀', 'team1-code', '한결생활'],
      ['2팀', 'team2-code', '코드스텝아카데미'],
      ['3팀', 'team3-code', '푸른내일청소년재단'],
      ['4팀', 'team4-code', '브루앤코']
    ]);
  }
  const roster = sheet_(SH.ROSTER);
  if (roster.getLastRow() === 0) {
    roster.appendRow(['이름', '팀']);
    roster.appendRow(['(여기에 이름)', '1팀']);
  }
  const days = sheet_(SH.DAYS);
  if (days.getLastRow() === 0) {
    days.getRange('A:A').setNumberFormat('@');
    days.appendRow(['날짜', '구분', '주요 내용', '오늘의 질문']);
    days.getRange(2, 1, DEFAULT_DAYS.length, 4).setValues(DEFAULT_DAYS);
  }
  const mat = sheet_(SH.MATERIALS);
  if (mat.getLastRow() === 0) {
    mat.getRange('A:A').setNumberFormat('@');
    mat.appendRow(['날짜', '제목', '형식', '링크', '메모']);
    mat.appendRow(['공통', 'AI 규칙 카드', 'docx', '(구글 드라이브 링크)', '학습자 자료만. 강사용 자료는 넣지 않습니다']);
  }
  [[SH.ENTRIES, H.ENTRIES], [SH.TEAMDAY, H.TEAMDAY], [SH.DECISIONS, H.DECISIONS]].forEach(([n, h]) => {
    const s = sheet_(n);
    if (s.getLastRow() === 0) { s.getRange('A:C').setNumberFormat('@'); s.appendRow(h); s.setFrozenRows(1); }
  });
  ss.setSpreadsheetTimeZone(TZ);
}

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}
function rows_(name) {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  return s ? s.getDataRange().getValues().slice(1) : [];
}
function ymd_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v || '').trim();
}
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function parse_(s) { try { return JSON.parse(s || '{}'); } catch (e) { return {}; } }

/* ---------- 입출력 ---------- */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.action === 'config') return json_(Object.assign({ ok: true }, publicInfo_()));
    return json_({ ok: true, service: '배움결 팀 랩업' });
  } catch (err) { return json_({ ok: false, error: String(err) }); }
}

/** 화면은 Content-Type: text/plain 으로 JSON을 보냅니다(브라우저 사전 요청을 피하려고). */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents || '{}');
    switch (b.action) {
      case 'team': return json_(teamData_(b));
      case 'save': return json_(saveEntry_(b));
      case 'teamSave': return json_(saveTeamDay_(b));
      case 'decision': return json_(saveDecision_(b));
      case 'admin': return json_(admin_(b));
      case 'comment': return json_(comment_(b));
      default: return json_({ ok: false, error: '알 수 없는 요청입니다.' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- 설정·확인 ---------- */

function config_() {
  const c = {};
  rows_(SH.CFG).forEach(r => { if (r[0]) c[String(r[0]).trim()] = String(r[1]).trim(); });
  return c;
}
function days_() {
  return rows_(SH.DAYS).filter(r => r[0]).map(r => ({ date: ymd_(r[0]), phase: String(r[1] || ''), title: String(r[2] || ''), question: String(r[3] || '') }));
}
function materials_() {
  return rows_(SH.MATERIALS).filter(r => r[1] && /^https:\/\//.test(String(r[3]).trim())).map(r => ({
    date: ymd_(r[0]) || '공통', title: String(r[1]), type: String(r[2] || ''), url: String(r[3]).trim(), note: String(r[4] || '')
  }));
}
function teams_() {
  return rows_(SH.TEAMS).filter(r => r[0]).map(r => ({ team: String(r[0]).trim(), code: String(r[1]).trim(), client: String(r[2] || '') }));
}
function publicInfo_() {
  const c = config_();
  return { days: days_(), teams: teams_().map(t => ({ team: t.team, client: t.client })), materials: materials_(),
    notice: c.NOTICE || '', open: c.OPEN !== 'N', today: today_(), allowFuture: c.ALLOW_FUTURE === 'Y' };
}
function teamByCode_(code) {
  if (!code) return null;
  return teams_().find(t => t.code === String(code).trim()) || null;
}
function members_(team) {
  return rows_(SH.ROSTER).filter(r => r[0] && String(r[1]).trim() === team).map(r => String(r[0]).trim());
}
function isAdmin_(code) {
  const c = config_();
  return !!code && c.ADMIN_CODE && c.ADMIN_CODE !== 'change-me' && String(code).trim() === c.ADMIN_CODE;
}
function canWrite_(date) {
  const c = config_();
  if (c.OPEN === 'N') return '지금은 저장을 받지 않습니다.';
  if (!days_().some(d => d.date === date)) return '일정에 없는 날짜입니다.';
  if (c.ALLOW_FUTURE !== 'Y' && date > today_()) return '아직 오지 않은 날짜에는 쓸 수 없습니다.';
  return '';
}
function auth_(b) {
  const t = teamByCode_(b.code);
  if (!t) return { error: '팀코드가 맞지 않습니다.' };
  if (b.name !== undefined && members_(t.team).indexOf(String(b.name)) < 0) return { error: '팀 명단에 없는 이름입니다.' };
  return { team: t };
}

/* ---------- 읽기 ---------- */

function entries_(team) {
  return rows_(SH.ENTRIES).filter(r => r[0] && (!team || String(r[3]) === team)).map(r => ({
    date: ymd_(r[1]), slot: String(r[2]), team: String(r[3]), name: String(r[4]), data: parse_(r[5]),
    savedAt: r[6] ? new Date(r[6]).toISOString() : '', comment: String(r[7] || ''), key: String(r[0])
  }));
}
function teamDays_(team) {
  return rows_(SH.TEAMDAY).filter(r => r[0] && (!team || String(r[2]) === team)).map(r => ({
    date: ymd_(r[1]), team: String(r[2]), data: parse_(r[3]), by: String(r[4] || ''), savedAt: r[5] ? new Date(r[5]).toISOString() : ''
  }));
}
function decisions_(team) {
  return rows_(SH.DECISIONS).filter(r => r[0] && (!team || String(r[2]) === team)).map(r => ({
    id: String(r[0]), date: ymd_(r[1]), team: String(r[2]), what: String(r[3] || ''), why: String(r[4] || ''),
    owner: String(r[5] || ''), status: String(r[6] || ''), by: String(r[7] || ''), savedAt: r[8] ? new Date(r[8]).toISOString() : ''
  }));
}

function teamData_(b) {
  const a = auth_({ code: b.code });
  if (a.error) return { ok: false, error: a.error };
  const team = a.team.team;
  return Object.assign({ ok: true, team: team, client: a.team.client, members: members_(team),
    entries: entries_(team), teamDays: teamDays_(team), decisions: decisions_(team) }, publicInfo_());
}

/* ---------- 쓰기 ---------- */

function upsert_(sheetName, key, row) {
  const s = sheet_(sheetName);
  const keys = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
  const i = keys.indexOf(key);
  if (i >= 0) {
    const existing = s.getRange(i + 2, 1, 1, s.getLastColumn()).getValues()[0];
    const merged = existing.map((v, j) => (row[j] === undefined ? v : row[j]));
    s.getRange(i + 2, 1, 1, merged.length).setValues([merged]);
  } else {
    s.appendRow(row.map(v => (v === undefined ? '' : v)));
  }
}

function clean_(data) {
  const out = {};
  Object.keys(data || {}).slice(0, 40).forEach(k => {
    const v = data[k];
    out[String(k).slice(0, 30)] = typeof v === 'boolean' ? v : String(v == null ? '' : v).slice(0, 3000);
  });
  return out;
}

function saveEntry_(b) {
  const a = auth_(b);
  if (a.error) return { ok: false, error: a.error };
  const date = String(b.date || ''), slot = b.slot === '저녁' ? '저녁' : '아침';
  const why = canWrite_(date);
  if (why) return { ok: false, error: why };
  const key = [date, slot, a.team.team, b.name].join('|');
  upsert_(SH.ENTRIES, key, [key, date, slot, a.team.team, String(b.name), JSON.stringify(clean_(b.data)), new Date(), undefined, undefined]);
  return { ok: true, savedAt: new Date().toISOString() };
}

function saveTeamDay_(b) {
  const a = auth_(b);
  if (a.error) return { ok: false, error: a.error };
  const date = String(b.date || '');
  const why = canWrite_(date);
  if (why) return { ok: false, error: why };
  const key = [date, a.team.team].join('|');
  upsert_(SH.TEAMDAY, key, [key, date, a.team.team, JSON.stringify(clean_(b.data)), String(b.name), new Date()]);
  return { ok: true };
}

function saveDecision_(b) {
  const a = auth_(b);
  if (a.error) return { ok: false, error: a.error };
  const d = b.decision || {};
  const date = String(d.date || '');
  const why = canWrite_(date);
  if (why) return { ok: false, error: why };
  if (!String(d.what || '').trim()) return { ok: false, error: '결정 내용을 적어 주세요.' };
  let id = String(d.id || '');
  if (id) {
    const mine = decisions_(a.team.team).some(x => x.id === id);
    if (!mine) return { ok: false, error: '우리 팀 결정이 아닙니다.' };
  } else {
    id = 'D' + Utilities.formatDate(new Date(), TZ, 'MMddHHmmss') + Math.floor(Math.random() * 90 + 10);
  }
  const status = ['합의', '보류', '재논의'].indexOf(d.status) >= 0 ? d.status : '합의';
  upsert_(SH.DECISIONS, id, [id, date, a.team.team, String(d.what).slice(0, 1000), String(d.why || '').slice(0, 1000),
    String(d.owner || '').slice(0, 100), status, String(b.name), new Date()]);
  return { ok: true, id: id };
}

/* ---------- 강사 ---------- */

function admin_(b) {
  if (!isAdmin_(b.admin)) return { ok: false, error: '강사 코드가 맞지 않습니다.' };
  const roster = {};
  teams_().forEach(t => { roster[t.team] = members_(t.team); });
  return Object.assign({ ok: true, roster: roster, entries: entries_(null), teamDays: teamDays_(null), decisions: decisions_(null) }, publicInfo_());
}

function comment_(b) {
  if (!isAdmin_(b.admin)) return { ok: false, error: '강사 코드가 맞지 않습니다.' };
  const s = sheet_(SH.ENTRIES);
  if (s.getLastRow() < 2) return { ok: false, error: '기록이 없습니다.' };
  const keys = s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
  const i = keys.indexOf(String(b.key));
  if (i < 0) return { ok: false, error: '기록을 찾지 못했습니다.' };
  s.getRange(i + 2, 8, 1, 2).setValues([[String(b.comment || '').slice(0, 1000), new Date()]]);
  return { ok: true };
}
