/**
 * 배움결 과정 홈 · 팀 랩업 — Apps Script 백엔드 (공통 팀코드의 원본 시트)
 *
 * 시트(setup()이 만들고, 다시 실행하면 빠진 탭·칸만 채웁니다)
 *   설정   : key | value | 메모
 *   팀     : 팀 | 팀코드 | 고객사 | 코드 변경 필요(Y/N) | 슬랙 웹훅(선택)
 *            ← 랩업·Gate·모의 신고가 모두 이 팀코드를 씁니다(Gate·모의 신고는 TEAM_SHEET_ID로 이 시트를 읽음)
 *   명단   : 이름 | 팀            ← 학습자 이름은 여기에만 둡니다(저장소에 넣지 않음)
 *   운영진 : 이름 | 코드          ← 랩업 코멘트를 남길 수 있는 계정
 *   일정   : 날짜(YYYY-MM-DD) | 구분 | 주요 내용 | 오늘의 질문
 *   기록   : 개인 기록 1건(사람 × 날짜 × 아침/저녁) = 1행
 *   팀합의 : 팀 × 날짜 = 1행
 *   결정   : 결정 1건 = 1행
 *   코멘트 : 코멘트 1건 = 1행 (대상 = 이름 또는 '팀 전체')
 *   자료   : 날짜 | 제목 | 형식 | 링크 | 메모 | 번호   ← 과정 홈 Admin에서 넣습니다. 오늘 이후 자료는 잠김
 *
 * 슬랙(선택): 설정 SLACK_WEBHOOK = 전체·운영 채널 웹훅, 팀 탭 E열 = 팀 채널 웹훅.
 *   SOS · 코멘트가 생기면 알림. installTriggers()를 한 번 실행하면 수업일 08:50 · 17:30 알림.
 */

const TZ = 'Asia/Seoul';
const SITE = 'https://ai-hrd.visioncampus.co.kr';
const SH = { CFG: '설정', TEAMS: '팀', ROSTER: '명단', STAFF: '운영진', DAYS: '일정', ENTRIES: '기록', TEAMDAY: '팀합의',
  DECISIONS: '결정', COMMENTS: '코멘트', MATERIALS: '자료' };
const H = {
  TEAMS: ['팀', '팀코드', '고객사', '코드 변경 필요(Y/N)', '슬랙 웹훅(선택)'],
  ENTRIES: ['키', '날짜', '구분', '팀', '이름', '내용(JSON)', '저장시각', '(예전 코멘트)', '(예전 코멘트 시각)'],
  TEAMDAY: ['키', '날짜', '팀', '내용(JSON)', '마지막 수정', '저장시각'],
  DECISIONS: ['결정번호', '날짜', '팀', '결정', '이유·근거', '담당', '상태', '작성자', '저장시각'],
  COMMENTS: ['번호', '날짜', '팀', '대상', '작성자', '내용', '시각'],
  MATERIALS: ['날짜', '제목', '형식', '링크', '메모', '번호']
};
const TEAM_ALL = '팀 전체';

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

/* ---------- 처음 한 번 + 업데이트 때마다 실행 ---------- */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TZ);
  const cfg = sheet_(SH.CFG);
  if (cfg.getLastRow() === 0) cfg.appendRow(['key', 'value', '메모']);
  const want = [
    ['ADMIN_CODE', 'change-me', '강사(관리자) 코드. 과정 홈 Admin · 랩업 운영 화면. change-me면 막혀 있음'],
    ['OPEN', 'Y', 'N이면 저장을 받지 않음(읽기는 됨)'],
    ['ALLOW_FUTURE', 'N', 'Y면 오늘 이후 날짜에도 쓸 수 있음(사전 점검용)'],
    ['NOTICE', '', '과정 홈 맨 위에 띄울 한 줄 공지(비우면 안 보임)'],
    ['SLACK_WEBHOOK', '', '(선택) 전체·운영 채널 Incoming Webhook URL. SOS와 아침·마감 알림이 여기로 갑니다']
  ];
  const have = cfg.getDataRange().getValues().map(r => String(r[0]));
  want.forEach(w => { if (have.indexOf(w[0]) < 0) cfg.appendRow(w); });

  const teams = sheet_(SH.TEAMS);
  if (teams.getLastRow() === 0) {
    teams.appendRow(H.TEAMS);
    teams.getRange(2, 1, 4, 5).setValues([
      ['1팀', 'team1-code', '한결생활', 'Y', ''],
      ['2팀', 'team2-code', '코드스텝아카데미', 'Y', ''],
      ['3팀', 'team3-code', '푸른내일청소년재단', 'Y', ''],
      ['4팀', 'team4-code', '브루앤코', 'Y', '']
    ]);
  } else if (teams.getLastColumn() < 5) {
    teams.getRange(1, 4, 1, 2).setValues([[H.TEAMS[3], H.TEAMS[4]]]);
    if (teams.getLastRow() > 1) teams.getRange(2, 4, teams.getLastRow() - 1, 1).setValue('Y');
  }
  teams.getRange('B:B').setNumberFormat('@');

  const roster = sheet_(SH.ROSTER);
  if (roster.getLastRow() === 0) { roster.appendRow(['이름', '팀']); roster.appendRow(['(여기에 이름)', '1팀']); }
  const staff = sheet_(SH.STAFF);
  if (staff.getLastRow() === 0) { staff.appendRow(['이름', '코드']); staff.appendRow(['(운영진 이름)', 'change-me']); }

  const days = sheet_(SH.DAYS);
  if (days.getLastRow() === 0) {
    days.getRange('A:A').setNumberFormat('@');
    days.appendRow(['날짜', '구분', '주요 내용', '오늘의 질문']);
    days.getRange(2, 1, DEFAULT_DAYS.length, 4).setValues(DEFAULT_DAYS);
  }
  [[SH.ENTRIES, H.ENTRIES], [SH.TEAMDAY, H.TEAMDAY], [SH.DECISIONS, H.DECISIONS], [SH.COMMENTS, H.COMMENTS]].forEach(([n, h]) => {
    const s = sheet_(n);
    if (s.getLastRow() === 0) { s.getRange('A:C').setNumberFormat('@'); s.appendRow(h); s.setFrozenRows(1); }
  });
  const mat = sheet_(SH.MATERIALS);
  if (mat.getLastRow() === 0) { mat.getRange('A:A').setNumberFormat('@'); mat.appendRow(H.MATERIALS); mat.setFrozenRows(1); }
  else {
    if (mat.getLastColumn() < 6) mat.getRange(1, 6).setValue('번호');
    const n = mat.getLastRow() - 1;
    if (n > 0) {
      const ids = mat.getRange(2, 6, n, 1).getValues();
      ids.forEach((r, i) => { if (!r[0]) ids[i][0] = newId_('M') + i; });
      mat.getRange(2, 6, n, 1).setValues(ids);
    }
  }
}

/** 슬랙 아침·마감 알림 트리거를 만듭니다(한 번만 실행). */
function installTriggers() {
  ScriptApp.getProjectTriggers().filter(t => ['remindMorning', 'remindEvening'].indexOf(t.getHandlerFunction()) >= 0)
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('remindMorning').timeBased().atHour(8).nearMinute(50).everyDays(1).inTimezone(TZ).create();
  ScriptApp.newTrigger('remindEvening').timeBased().atHour(17).nearMinute(30).everyDays(1).inTimezone(TZ).create();
}
function remindMorning() {
  const d = days_().find(x => x.date === today_());
  if (d) slack_(config_().SLACK_WEBHOOK, `:sunrise: 오늘 ${d.title}\n09:00 아침 Scrum을 써 주세요 → ${SITE}/wrapup/`);
}
function remindEvening() {
  const d = days_().find(x => x.date === today_());
  if (d) slack_(config_().SLACK_WEBHOOK, `:memo: 마감 Wrap-up 시간이에요 (완료 기준 체크 · 판단 기준 1줄) → ${SITE}/wrapup/`);
}

/* ---------- 공통 ---------- */

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}
function rows_(name) {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  return s && s.getLastRow() > 1 ? s.getDataRange().getValues().slice(1) : [];
}
function ymd_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v || '').trim();
}
function iso_(v) { return v ? new Date(v).toISOString() : ''; }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function parse_(s) { try { return JSON.parse(s || '{}'); } catch (e) { return {}; } }
function newId_(p) { return p + Utilities.formatDate(new Date(), TZ, 'MMddHHmmss') + Math.floor(Math.random() * 90 + 10); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

function slack_(url, text) {
  url = String(url || '').trim();
  if (!/^https:\/\/hooks\.slack\.com\//.test(url)) return;
  try { UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ text: text }), muteHttpExceptions: true }); }
  catch (e) { /* 알림 실패는 저장을 막지 않습니다 */ }
}

/* ---------- 입출력 ---------- */

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.action === 'config') return json_(Object.assign({ ok: true }, publicInfo_()));
    return json_({ ok: true, service: '배움결 과정 홈 · 팀 랩업' });
  } catch (err) { return json_({ ok: false, error: String(err) }); }
}

/** 화면은 Content-Type: text/plain 으로 JSON을 보냅니다(브라우저 사전 요청을 피하려고). */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents || '{}');
    const fn = {
      auth: auth_, changeCode: changeCode_, team: teamData_, save: saveEntry_, teamSave: saveTeamDay_, decision: saveDecision_,
      staff: staffData_, admin: staffData_, commentAdd: commentAdd_, commentDelete: commentDelete_,
      hubAdmin: hubAdmin_, materialSave: materialSave_, materialDelete: materialDelete_, setTeamCode: setTeamCode_
    }[b.action];
    if (!fn) return json_({ ok: false, error: '알 수 없는 요청입니다.' });
    return json_(fn(b));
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
function teams_() {
  return rows_(SH.TEAMS).filter(r => r[0]).map((r, i) => ({ row: i + 2, team: String(r[0]).trim(), code: String(r[1]).trim(),
    client: String(r[2] || ''), mustChange: String(r[3] || '').trim().toUpperCase() === 'Y', webhook: String(r[4] || '').trim() }));
}
function materials_(withLocked) {
  const today = today_();
  return rows_(SH.MATERIALS).filter(r => r[1]).map(r => {
    const m = { id: String(r[5] || ''), date: ymd_(r[0]) || '공통', title: String(r[1]), type: String(r[2] || ''), note: String(r[4] || '') };
    const url = String(r[3] || '').trim();
    const locked = m.date !== '공통' && m.date > today;
    if (!/^https:\/\//.test(url)) m.missing = true;
    else if (locked && !withLocked) m.locked = true;
    else { m.url = url; if (locked) m.locked = true; }
    return m;
  });
}
function publicInfo_() {
  const c = config_();
  return { days: days_(), teams: teams_().map(t => ({ team: t.team, client: t.client })), materials: materials_(false),
    notice: c.NOTICE || '', open: c.OPEN !== 'N', today: today_(), allowFuture: c.ALLOW_FUTURE === 'Y' };
}
function teamByCode_(code) {
  if (!code) return null;
  return teams_().find(t => t.code && t.code === String(code).trim()) || null;
}
function members_(team) {
  return rows_(SH.ROSTER).filter(r => r[0] && String(r[1]).trim() === team).map(r => String(r[0]).trim());
}
function isAdmin_(code) {
  const c = config_();
  return !!code && c.ADMIN_CODE && c.ADMIN_CODE !== 'change-me' && String(code).trim() === c.ADMIN_CODE;
}
/** 운영진 코드 → 이름. 관리자 코드도 운영진으로 봅니다('강사'). */
function staffName_(code) {
  if (!code) return '';
  if (isAdmin_(code)) return '강사';
  const hit = rows_(SH.STAFF).find(r => r[0] && String(r[1]).trim() && String(r[1]).trim() !== 'change-me' && String(r[1]).trim() === String(code).trim());
  return hit ? String(hit[0]).trim() : '';
}
function canWrite_(date) {
  const c = config_();
  if (c.OPEN === 'N') return '지금은 저장을 받지 않습니다.';
  if (!days_().some(d => d.date === date)) return '일정에 없는 날짜입니다.';
  if (c.ALLOW_FUTURE !== 'Y' && date > today_()) return '아직 오지 않은 날짜에는 쓸 수 없습니다.';
  return '';
}
function authTeam_(b) {
  const t = teamByCode_(b.code);
  if (!t) return { error: '팀코드가 맞지 않습니다. 팀원에게 바뀐 코드를 물어보세요.' };
  if (b.name !== undefined && members_(t.team).indexOf(String(b.name)) < 0) return { error: '팀 명단에 없는 이름입니다.' };
  return { team: t };
}

/* ---------- 팀코드 (랩업 · Gate · 모의 신고 공통) ---------- */

function auth_(b) {
  const a = authTeam_({ code: b.code });
  if (a.error) return { ok: false, error: a.error };
  return { ok: true, team: a.team.team, client: a.team.client, members: members_(a.team.team), mustChange: a.team.mustChange };
}

function validNewCode_(newCode, exceptTeam) {
  newCode = String(newCode || '').trim();
  if (!/^[0-9A-Za-z가-힣_-]{4,20}$/.test(newCode)) return '새 코드는 4~20자, 글자·숫자·-·_ 만 씁니다.';
  if (/^team\d-code$/i.test(newCode)) return '처음 코드와 다른 코드를 정해 주세요.';
  if (teams_().some(t => t.team !== exceptTeam && t.code === newCode)) return '다른 코드를 정해 주세요.';
  return '';
}

function changeCode_(b) {
  const t = teamByCode_(b.code);
  if (!t) return { ok: false, error: '지금 팀코드가 맞지 않습니다.' };
  const why = validNewCode_(b.newCode, t.team);
  if (why) return { ok: false, error: why };
  sheet_(SH.TEAMS).getRange(t.row, 2, 1, 3).setValues([[String(b.newCode).trim(), t.client, 'N']]);
  return { ok: true, team: t.team, code: String(b.newCode).trim() };
}

function setTeamCode_(b) {
  if (!isAdmin_(b.admin)) return { ok: false, error: '강사 코드가 맞지 않습니다.' };
  const t = teams_().find(x => x.team === String(b.team));
  if (!t) return { ok: false, error: '팀을 찾지 못했습니다.' };
  const code = String(b.newCode || '').trim();
  if (!code) return { ok: false, error: '코드를 넣어 주세요.' };
  if (teams_().some(x => x.team !== t.team && x.code === code)) return { ok: false, error: '다른 팀과 같은 코드입니다.' };
  sheet_(SH.TEAMS).getRange(t.row, 2, 1, 3).setValues([[code, t.client, b.mustChange ? 'Y' : 'N']]);
  return { ok: true };
}

/* ---------- 읽기 ---------- */

function entries_(team) {
  return rows_(SH.ENTRIES).filter(r => r[0] && (!team || String(r[3]) === team)).map(r => ({
    date: ymd_(r[1]), slot: String(r[2]), team: String(r[3]), name: String(r[4]), data: parse_(r[5]), savedAt: iso_(r[6]), key: String(r[0])
  }));
}
function teamDays_(team) {
  return rows_(SH.TEAMDAY).filter(r => r[0] && (!team || String(r[2]) === team)).map(r => ({
    date: ymd_(r[1]), team: String(r[2]), data: parse_(r[3]), by: String(r[4] || ''), savedAt: iso_(r[5])
  }));
}
function decisions_(team) {
  return rows_(SH.DECISIONS).filter(r => r[0] && (!team || String(r[2]) === team)).map(r => ({
    id: String(r[0]), date: ymd_(r[1]), team: String(r[2]), what: String(r[3] || ''), why: String(r[4] || ''),
    owner: String(r[5] || ''), status: String(r[6] || ''), by: String(r[7] || ''), savedAt: iso_(r[8])
  }));
}
/** name을 주면 그 팀의 '팀 전체' 코멘트와 그 사람의 코멘트만 */
function comments_(team, name) {
  return rows_(SH.COMMENTS).filter(r => r[0] && (!team || String(r[2]) === team) &&
    (name === undefined || String(r[3]) === TEAM_ALL || String(r[3]) === name)).map(r => ({
    id: String(r[0]), date: ymd_(r[1]), team: String(r[2]), target: String(r[3]), by: String(r[4]), text: String(r[5] || ''), at: iso_(r[6])
  }));
}

function teamData_(b) {
  const a = authTeam_({ code: b.code });
  if (a.error) return { ok: false, error: a.error };
  const team = a.team.team;
  return Object.assign({ ok: true, team: team, client: a.team.client, members: members_(team), mustChange: a.team.mustChange,
    entries: entries_(team), teamDays: teamDays_(team), decisions: decisions_(team),
    comments: comments_(team, b.name ? String(b.name) : '') }, publicInfo_());
}

/* ---------- 쓰기 ---------- */

function upsert_(sheetName, key, row) {
  const s = sheet_(sheetName);
  const keys = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
  const i = keys.indexOf(key);
  if (i >= 0) {
    const existing = s.getRange(i + 2, 1, 1, Math.max(s.getLastColumn(), row.length)).getValues()[0];
    const merged = existing.map((v, j) => (row[j] === undefined ? v : row[j]));
    s.getRange(i + 2, 1, 1, merged.length).setValues([merged]);
    return existing;
  }
  s.appendRow(row.map(v => (v === undefined ? '' : v)));
  return null;
}
function deleteByKey_(sheetName, col, key) {
  const s = sheet_(sheetName);
  if (s.getLastRow() < 2) return false;
  const keys = s.getRange(2, col, s.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
  const i = keys.indexOf(String(key));
  if (i < 0) return false;
  s.deleteRow(i + 2);
  return true;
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
  const a = authTeam_(b);
  if (a.error) return { ok: false, error: a.error };
  const date = String(b.date || ''), slot = b.slot === '저녁' ? '저녁' : '아침';
  const why = canWrite_(date);
  if (why) return { ok: false, error: why };
  const key = [date, slot, a.team.team, b.name].join('|');
  const data = clean_(b.data);
  const old = upsert_(SH.ENTRIES, key, [key, date, slot, a.team.team, String(b.name), JSON.stringify(data), new Date(), undefined, undefined]);
  if (slot === '아침' && data.sos === true && !(old && parse_(old[5]).sos === true)) {
    slack_(config_().SLACK_WEBHOOK, `:sos: ${a.team.team} ${b.name} — ${data.block || data.today || '도움 요청'}`);
  }
  return { ok: true, savedAt: new Date().toISOString() };
}

function saveTeamDay_(b) {
  const a = authTeam_(b);
  if (a.error) return { ok: false, error: a.error };
  const date = String(b.date || '');
  const why = canWrite_(date);
  if (why) return { ok: false, error: why };
  const key = [date, a.team.team].join('|');
  upsert_(SH.TEAMDAY, key, [key, date, a.team.team, JSON.stringify(clean_(b.data)), String(b.name), new Date()]);
  return { ok: true };
}

function saveDecision_(b) {
  const a = authTeam_(b);
  if (a.error) return { ok: false, error: a.error };
  const d = b.decision || {};
  const date = String(d.date || '');
  const why = canWrite_(date);
  if (why) return { ok: false, error: why };
  if (!String(d.what || '').trim()) return { ok: false, error: '결정 내용을 적어 주세요.' };
  let id = String(d.id || '');
  if (id) {
    if (!decisions_(a.team.team).some(x => x.id === id)) return { ok: false, error: '우리 팀 결정이 아닙니다.' };
  } else id = newId_('D');
  const status = ['합의', '보류', '재논의'].indexOf(d.status) >= 0 ? d.status : '합의';
  upsert_(SH.DECISIONS, id, [id, date, a.team.team, String(d.what).slice(0, 1000), String(d.why || '').slice(0, 1000),
    String(d.owner || '').slice(0, 100), status, String(b.name), new Date()]);
  return { ok: true, id: id };
}

/* ---------- 운영진 (코멘트) ---------- */

function staffData_(b) {
  const code = b.staff || b.admin;
  const who = staffName_(code);
  if (!who) return { ok: false, error: '운영진 코드가 맞지 않습니다.' };
  const roster = {};
  teams_().forEach(t => { roster[t.team] = members_(t.team); });
  return Object.assign({ ok: true, who: who, role: isAdmin_(code) ? 'admin' : 'staff', roster: roster,
    entries: entries_(null), teamDays: teamDays_(null), decisions: decisions_(null), comments: comments_(null) }, publicInfo_());
}

function commentAdd_(b) {
  const who = staffName_(b.staff);
  if (!who) return { ok: false, error: '운영진 코드가 맞지 않습니다.' };
  const t = teams_().find(x => x.team === String(b.team));
  if (!t) return { ok: false, error: '팀을 찾지 못했습니다.' };
  const target = String(b.target || TEAM_ALL);
  if (target !== TEAM_ALL && members_(t.team).indexOf(target) < 0) return { ok: false, error: '팀 명단에 없는 이름입니다.' };
  const text = String(b.text || '').trim().slice(0, 1500);
  if (!text) return { ok: false, error: '코멘트를 적어 주세요.' };
  const id = newId_('C'), date = String(b.date || today_());
  sheet_(SH.COMMENTS).appendRow([id, date, t.team, target, who, text, new Date()]);
  slack_(t.webhook, `:speech_balloon: ${who}님이 ${target === TEAM_ALL ? t.team + ' 전체' : target + '님'}에게 ${date} 랩업 코멘트를 남겼어요 → ${SITE}/wrapup/`);
  return { ok: true, id: id, by: who, at: new Date().toISOString() };
}

function commentDelete_(b) {
  const who = staffName_(b.staff);
  if (!who) return { ok: false, error: '운영진 코드가 맞지 않습니다.' };
  const c = comments_(null).find(x => x.id === String(b.id));
  if (!c) return { ok: false, error: '코멘트를 찾지 못했습니다.' };
  if (c.by !== who && !isAdmin_(b.staff)) return { ok: false, error: '내가 쓴 코멘트만 지울 수 있습니다.' };
  deleteByKey_(SH.COMMENTS, 1, c.id);
  return { ok: true };
}

/* ---------- 과정 홈 Admin (자료 · 팀코드) ---------- */

function hubAdmin_(b) {
  if (!isAdmin_(b.admin)) return { ok: false, error: '강사 코드가 맞지 않습니다.' };
  return Object.assign(publicInfo_(), { ok: true, materials: materials_(true),
    teamCodes: teams_().map(t => ({ team: t.team, client: t.client, code: t.code, mustChange: t.mustChange, slack: !!t.webhook })) });
}

function materialSave_(b) {
  if (!isAdmin_(b.admin)) return { ok: false, error: '강사 코드가 맞지 않습니다.' };
  const m = b.material || {};
  const date = String(m.date || '공통');
  if (date !== '공통' && !days_().some(d => d.date === date)) return { ok: false, error: '일정에 없는 날짜입니다.' };
  if (!String(m.title || '').trim()) return { ok: false, error: '제목을 적어 주세요.' };
  const url = String(m.url || '').trim();
  if (!/^https:\/\//.test(url)) return { ok: false, error: '링크는 https:// 로 시작해야 합니다(구글 드라이브 링크).' };
  const s = sheet_(SH.MATERIALS);
  const id = String(m.id || '') || newId_('M');
  const row = [date, String(m.title).slice(0, 200), String(m.type || '').slice(0, 20), url, String(m.note || '').slice(0, 300), id];
  const ids = s.getLastRow() > 1 ? s.getRange(2, 6, s.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
  const i = ids.indexOf(id);
  if (i >= 0) s.getRange(i + 2, 1, 1, 6).setValues([row]); else s.appendRow(row);
  return { ok: true, id: id };
}

function materialDelete_(b) {
  if (!isAdmin_(b.admin)) return { ok: false, error: '강사 코드가 맞지 않습니다.' };
  return deleteByKey_(SH.MATERIALS, 6, b.id) ? { ok: true } : { ok: false, error: '자료를 찾지 못했습니다.' };
}
