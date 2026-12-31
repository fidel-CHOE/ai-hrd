/**
 * 배움결 과정 홈 · 팀 랩업 — Apps Script 백엔드 (로그인과 팀 정보의 원본 시트)
 *
 * 로그인: 이름이 ID입니다. 처음 들어올 때 비밀번호를 정하고, 그 뒤로는 이름 + 비밀번호로 들어옵니다.
 *   학습자 = '명단' 탭, 운영진·강사 = '운영진' 탭. 비밀번호를 잊으면 과정 홈 Admin(강사)에서 초기화합니다.
 *   운영진·강사는 처음 비밀번호를 정할 때 '처음 코드'가 한 번 더 필요합니다(아무나 강사 계정을 먼저 차지하지 못하게).
 *
 * 시트(setup()이 만들고, 다시 실행하면 빠진 탭·칸만 채웁니다)
 *   설정   : key | value | 메모
 *   팀     : 팀 | 팀코드(자동) | 고객사 | (안 씀) | 슬랙 웹훅(선택)
 *            ← 팀코드는 Gate·모의 신고가 팀을 알아보는 내부 값입니다. 학습자는 로그인만 하면 되고 코드를 몰라도 됩니다.
 *   명단   : 이름 | 팀 | 비밀번호(자동) | 마지막 접속        ← 학습자 이름은 여기에만 둡니다(저장소에 넣지 않음)
 *   운영진 : 이름 | 역할(운영진/강사) | 비밀번호(자동) | 처음 코드
 *   일정   : 날짜(YYYY-MM-DD) | 구분 | 주요 내용 | 오늘의 질문
 *   기록   : 개인 기록 1건(사람 × 날짜 × 아침/저녁) = 1행
 *   팀합의 : 팀 × 날짜 = 1행
 *   결정   : 결정 1건 = 1행
 *   코멘트 : 코멘트 1건 = 1행 (대상 = 이름 또는 '팀 전체')
 *   자료   : 날짜 | 제목 | 형식 | 링크 | 메모 | 번호   ← 과정 홈 Admin에서 넣습니다. 오늘 이후 자료는 잠김
 *   제출   : 과제 제출 1건 = 1행 (/submit/). 파일은 설정 SUBMIT_FOLDER_ID 폴더 › 팀_이름 폴더에 저장
 *   성장진단 : 22일 성장 자기진단 1회 = 1행 (/growth/). 사람 × 회차(D1·D4·D22). 없으면 처음 저장할 때 만듭니다
 *   상호평가 : 주차별 상호평가 설문 1건 = 1행 (/peer/). 사람 × 주차. 학습자는 자기 것만, 운영진·강사만 전체를 봅니다
 *   상호평가_팀원 : 팀원 점수·피드백 1건 = 1행 (준 사람 × 받은 사람 × 주차). '강점(공개본)'·'공개'는 운영진이 검토해 정합니다
 *   메일   : 배움결 메일함 메일 1통 = 1행 (/mail/). 날짜·시각이 되면 받는 사람(전체·팀·이름)에게 보입니다. 비어 있으면 setup이 P4 기본 메일을 넣습니다
 *   메일읽음 : 학습자가 메일을 처음 연 시각 (메일 × 사람)
 *   역할   : 고객사 인물 16명과 그 역할 카드를 가진 학습자(H열). 메일 보내기·역할 답장이 이 표로 오갑니다
 *   주고받은메일 : 학습자가 고객사 인물에게 보낸 메일과 그 인물(역할 학습자 또는 강사)의 답장 1통 = 1행
 *            ← 회차 = 설정 PEER_DATES(쉼표로 날짜, 비우면 아래 PEER_DEFAULT), 여는 시각 = 설정 PEER_OPEN_TIME(기본 17:50)
 *
 * 슬랙(선택): 설정 SLACK_WEBHOOK = 전체·운영 채널 웹훅, 팀 탭 E열 = 팀 채널 웹훅.
 *   SOS · 코멘트가 생기면 알림. installTriggers()를 한 번 실행하면 수업일 08:50 · 17:30 알림.
 */

const TZ = 'Asia/Seoul';
const SITE = 'https://ai-hrd.visioncampus.co.kr';
/** 배포한 코드의 판. 웹 앱 주소를 브라우저로 열면 보입니다. Code.gs를 고칠 때마다 올립니다. */
const VERSION = '2026-12-31-1 (고객사 안에서 보내기)';
const SH = { CFG: '설정', TEAMS: '팀', ROSTER: '명단', STAFF: '운영진', DAYS: '일정', ENTRIES: '기록', TEAMDAY: '팀합의',
  DECISIONS: '결정', COMMENTS: '코멘트', MATERIALS: '자료', SUBMIT: '제출', GROWTH: '성장진단',
  PEER: '상호평가', PEERG: '상호평가_팀원', MAIL: '메일', MAILREAD: '메일읽음', ROLES: '역할', MAILX: '주고받은메일' };
const H = {
  TEAMS: ['팀', '팀코드(자동)', '고객사', '(안 씀)', '슬랙 웹훅(선택)'],
  ROSTER: ['이름', '팀', '비밀번호(자동)', '마지막 접속'],
  STAFF: ['이름', '역할(운영진/강사)', '비밀번호(자동)', '처음 코드'],
  ENTRIES: ['키', '날짜', '구분', '팀', '이름', '내용(JSON)', '저장시각', '(예전 코멘트)', '(예전 코멘트 시각)'],
  TEAMDAY: ['키', '날짜', '팀', '내용(JSON)', '마지막 수정', '저장시각', '처음 쓴 사람'],
  DECISIONS: ['결정번호', '날짜', '팀', '결정', '이유·근거', '담당', '상태', '남긴 사람', '저장시각', '마지막 수정'],
  COMMENTS: ['번호', '날짜', '팀', '대상', '작성자', '내용', '시각', '작성자 구분', '수정시각'],
  MATERIALS: ['날짜', '제목', '형식', '링크', '메모', '번호'],
  SUBMIT: ['번호', '날짜', '팀', '이름', '종류', '파일 이름', '링크', '크기(KB)', '제출시각', '상태', '메모', '파일ID'],
  GROWTH: ['키', '회차', '팀', '이름', '점수(1~12번, JSON)', '가장 많이 오른 문항', '그 증거 산출물', '한 줄', '저장시각', '처음 저장'],
  PEER: ['키', '회차', '팀', '이름', '팀 진행(1~5)', '가장 잘한 부분', '아쉬운 부분', '운영진·강사에게 제안', '말하기 어려운 일(운영진만)', '면담 원함', '저장시각', '처음 저장', '늦게 냄'],
  PEERG: ['키', '회차', '팀', '준 사람', '받은 사람', '점수', '강점(원문)', '바라는 점(운영진만)', '강점(공개본)', '공개', '검토한 사람', '검토시각'],
  MAIL: ['번호', '날짜', '시각(HH:mm)', '받는 사람(전체·팀·이름, 쉼표)', '보낸 사람', '보낸 주소', '참조', '제목', '본문', '첨부(줄마다 제목 | 링크)', '강사 메모(학습자 안 봄)', '마지막 수정'],
  MAILREAD: ['키', '번호', '이름', '팀', '처음 연 시각'],
  ROLES: ['역할번호', '인물', '직함', '고객사', '위탁 팀(이 고객사 일을 맡은 팀)', '역할 맡은 팀', '주소(가상)', '역할 카드 가진 학습자(이름, 명단과 같게)'],
  MAILX: ['번호', '스레드', '보낸시각', '종류(보냄/답장)', '쓴 사람(학습자 이름)', '보낸 역할', '받는 학습자', '받는 역할', '제목', '본문', '판정', '이유', '바꾸고 싶은 문장', '첨부', '팀(위탁 팀)', '시험(테스트 계정 = Y)', '참조(역할번호 · 학습자 이름)']
};
/** 주차별 상호평가: 그 주 마지막 수업일. 12/28~31 주(수업 이틀)는 1/8에 합칩니다. 설정 PEER_DATES로 바꿀 수 있습니다 */
const PEER_DEFAULT = ['2026-12-24', '2027-01-08', '2027-01-15', '2027-01-22'];
/** 22일 성장 자기진단: 회차와 여는 날(이 날부터 쓸 수 있고, 다음 회차가 열리면 앞 회차는 잠깁니다). 화면(growth/index.html)과 같게 */
const GROWTH_ROUNDS = [
  { id: 'D1', date: '2026-12-21', label: 'D1 아침 (12/21)' },
  { id: 'D4', date: '2026-12-24', label: 'D4 회고 (12/24)' },
  { id: 'D22', date: '2027-01-25', label: 'D22 최종 발표 날 (1/25)' }
];
const GROWTH_N = 12;
/** 제출 종류(화면과 같게) */
const SUBMIT_KINDS = ['워크북', '직접본(손으로 먼저)', 'AI 반영본', 'Gate 판정 캡처', '제안서', '기타'];
const TEAM_ALL = '팀 전체';
/** 배움결 메일함 기본 메일(P4): [번호, 날짜, 시각, 받는 사람, 보낸 사람, 보낸 주소, 참조, 제목, 본문, 첨부, 강사 메모]. '메일' 탭이 비었을 때만 setup이 넣습니다 */
/** 고객사 인물(역할 카드) 16명: [역할번호, 인물, 직함, 고객사, 위탁 팀, 역할 맡은 팀, 주소]. 카드 가진 학습자 이름은 시트 H열에만 씁니다(공개 저장소에 넣지 않음) */
const DEFAULT_ROLES = [
  ["R01-1", "박성근", "대표이사", "한결생활", "1팀", "4팀", "sgpark@hangyeol.co.kr"],
  ["R01-2", "윤미래", "총무팀 주임", "한결생활", "1팀", "4팀", "mryoon@hangyeol.co.kr"],
  ["R01-3", "김철호", "생산2팀 야간조 반장", "한결생활", "1팀", "4팀", "chkim@hangyeol.co.kr"],
  ["R01-4", "이하늘", "생산2팀 야간조 사원", "한결생활", "1팀", "4팀", "hnlee@hangyeol.co.kr"],
  ["R02-1", "정도윤", "원장", "코드스텝 아카데미", "2팀", "1팀", "dy.jung@codestep.kr"],
  ["R02-2", "허성민", "교무팀장", "코드스텝 아카데미", "2팀", "1팀", "sm.heo@codestep.kr"],
  ["R02-3", "한도경", "강남 캠퍼스 선임 강사", "코드스텝 아카데미", "2팀", "1팀", "dk.han@codestep.kr"],
  ["R02-4", "오세린", "강남 캠퍼스 전임 강사", "코드스텝 아카데미", "2팀", "1팀", "sr.oh@codestep.kr"],
  ["R03-1", "김현주", "사무국장", "푸른내일청소년재단", "3팀", "2팀", "hjkim@bluetomorrow.or.kr"],
  ["R03-2", "정해나", "사무국 주임", "푸른내일청소년재단", "3팀", "2팀", "hnjung@bluetomorrow.or.kr"],
  ["R03-3", "송미정", "B센터장", "푸른내일청소년재단", "3팀", "2팀", "mjsong@bluetomorrow.or.kr"],
  ["R03-4", "강도현", "D센터 청소년지도사", "푸른내일청소년재단", "3팀", "2팀", "dhkang@bluetomorrow.or.kr"],
  ["R04-1", "오정훈", "운영본부장", "브루앤코", "4팀", "3팀", "jh.oh@brewandco.kr"],
  ["R04-2", "신유리", "운영본부 교육팀 대리", "브루앤코", "4팀", "3팀", "yr.shin@brewandco.kr"],
  ["R04-3", "임재현", "슈퍼바이저(SV)", "브루앤코", "4팀", "3팀", "jh.lim@brewandco.kr"],
  ["R04-4", "최미영", "수원 영통점 점주", "브루앤코", "4팀", "3팀", "my.choi@brewandco.kr"]
];
const DEFAULT_MAILS = [
  ["M1221-1", "2026-12-21", "09:40", "1팀", "과정개발팀장", "devlead@baeumgyeol.co.kr", "", "FW: 신입 정착 프로그램 관련 문의드립니다", "1팀 여러분,\n\n우리 팀 첫 프로젝트입니다. 한결생활에서 한지원 대표님께 온 의뢰 메일을 그대로 전달합니다.\n방금 나눠 드린 고객사 브리프 3장과 같은 메일이에요. 먼저 이 메일만 읽어 주세요. 읽으면서 \"이 사람 지금 무슨 기분이지?\"도 같이 생각해 보시고요.\n\n과정개발팀장 드림\n\n> ---------- 전달된 메시지 ----------\n> 보낸사람: 박성근 sgpark@hangyeol.co.kr\n> 받는사람: 한지원 대표 jwhan@baeumgyeol.co.kr\n> 참조: 윤미래 주임 mryoon@hangyeol.co.kr\n> 날짜: 2026-12-16 (수) 오후 8:47\n> 제목: 신입 정착 프로그램 관련 문의드립니다\n>\n> 한 대표님, 지난번 협회 모임에서 인사드린 한결생활 박성근입니다.\n>\n> 저희가 신입을 뽑으면 3개월을 못 넘기고 나가는 경우가 너무 많습니다. 뽑아놓고 가르쳐놓으면 나가니까 현장 반장들도 이제 신입 받는 걸 싫어합니다. 입문교육을 이틀 하긴 하는데 한 번 하고 끝나니 소용이 없는 것 같습니다.\n>\n> 들어와서 1년은 버티고 자리 잡을 수 있게, 회사에 대한 마음가짐이랑 조직 생활을 꾸준히 잡아 주는 신입 정착 프로그램을 만들고 싶습니다. 입사 첫날부터 1년까지 단계별로 돌아가면 좋겠습니다.\n>\n> 예산은 효과만 있으면 쓸 생각입니다. 내년 1분기 채용 전에는 첫 단계가 돌아가면 좋겠습니다.\n>\n> 자세한 건 윤미래 주임이 자료 드릴 겁니다. 뭐 좀 해주세요.\n>\n> 박성근 드림", "", "D1 09:39 고객사 배정 직후. 브리프 3장(의뢰 메일)과 같은 내용"],
  ["M1221-2", "2026-12-21", "09:40", "2팀", "과정개발팀장", "devlead@baeumgyeol.co.kr", "", "FW: 강사 AI 활용 역량 프로그램 제안 요청", "2팀 여러분,\n\n우리 팀 첫 프로젝트입니다. 코드스텝 아카데미에서 한지원 대표님께 온 의뢰 메일을 그대로 전달합니다.\n방금 나눠 드린 고객사 브리프 3장과 같은 메일이에요. 먼저 이 메일만 읽어 주세요. 읽으면서 \"이 사람 지금 무슨 기분이지?\"도 같이 생각해 보시고요.\n\n과정개발팀장 드림\n\n> ---------- 전달된 메시지 ----------\n> 보낸사람: 정도윤 dy.jung@codestep.kr\n> 받는사람: 한지원 대표 jwhan@baeumgyeol.co.kr\n> 참조: 허성민 교무팀장 sm.heo@codestep.kr\n> 날짜: 2026-12-18 (금) 오후 3:14\n> 제목: 강사 AI 활용 역량 프로그램 제안 요청\n>\n> 한지원 대표님, 코드스텝 아카데미 정도윤입니다.\n>\n> 강사들이 수업 준비에 시간을 너무 씁니다. 전임 강사 기준 주당 평균 15시간 가까이 준비에 쓰고, 과정이 늘면서 더 심해졌습니다. 야근이 늘고 수업 품질에도 영향이 있습니다.\n>\n> AI 툴(교안 생성, 실습 문제 생성, 코드 리뷰 자동화 등)을 쓰면 이 시간을 크게 줄일 수 있다고 봅니다. 특강 한 번으로는 안 바뀐다는 걸 알기 때문에, 강사 18명이 AI로 일하는 방식 자체를 바꾸는 강사 AI 활용 역량 프로그램을 1년 단위로 만들고 싶습니다. 올해 들어온 강사들과 앞으로 들어올 강사들도 같이 가야 합니다.\n>\n> 조건은 하나입니다. 프로그램 후 준비 시간이 실제로 얼마나 줄었는지 측정할 수 있어야 합니다. 측정이 안 되는 교육은 하지 않습니다.\n>\n> 1월 중 강사들 수업이 없는 시간대로 시작했으면 합니다. 제안 부탁드립니다.\n>\n> 정도윤", "", "D1 09:39 고객사 배정 직후. 브리프 3장(의뢰 메일)과 같은 내용"],
  ["M1221-3", "2026-12-21", "09:40", "3팀", "과정개발팀장", "devlead@baeumgyeol.co.kr", "", "FW: 지도사 선생님들 소진 예방 프로그램 상의드립니다", "3팀 여러분,\n\n우리 팀 첫 프로젝트입니다. 푸른내일청소년재단에서 한지원 대표님께 온 의뢰 메일을 그대로 전달합니다.\n방금 나눠 드린 고객사 브리프 3장과 같은 메일이에요. 먼저 이 메일만 읽어 주세요. 읽으면서 \"이 사람 지금 무슨 기분이지?\"도 같이 생각해 보시고요.\n\n과정개발팀장 드림\n\n> ---------- 전달된 메시지 ----------\n> 보낸사람: 김현주 hjkim@bluetomorrow.or.kr\n> 받는사람: 한지원 대표 jwhan@baeumgyeol.co.kr\n> 날짜: 2026-12-17 (목) 오후 10:31\n> 제목: 지도사 선생님들 소진 예방 프로그램 상의드립니다\n>\n> 한지원 대표님, 안녕하세요. 푸른내일청소년재단 김현주입니다.\n>\n> 작년에 대표님 강의 들었던 인연으로 염치없이 메일 드립니다.\n>\n> 저희 센터 선생님들 소진이 심합니다. 올해만 여덟 분이 그만두셨고, 남은 분들도 많이 지쳐 있어요. 위기 청소년 사례가 늘면서 선생님들이 감정적으로 소모되는 것 같습니다.\n>\n> 작년에 힐링 워크숍을 한 번 했는데, 그날은 좋았지만 금방 원래대로 돌아가더라고요. 그래서 이번에는 한 번으로 끝나지 않고 1년 내내 선생님들 곁에 있는 소진 예방 프로그램을 만들고 싶습니다. 42분 전원이 대상인데 센터가 여섯 곳이라 한자리에 모이기는 어렵습니다.\n>\n> 예산이 얼마 없긴 한데… 그래도 뭐라도 해드리고 싶어서요. 내년 상반기 안에는 꼭 시작하고 싶습니다.\n>\n> 바쁘신데 죄송합니다. 상의드릴 수 있으면 감사하겠습니다.\n>\n> 김현주 드림", "", "D1 09:39 고객사 배정 직후. 브리프 3장(의뢰 메일)과 같은 내용"],
  ["M1221-4", "2026-12-21", "09:40", "4팀", "과정개발팀장", "devlead@baeumgyeol.co.kr", "", "FW: 가맹점주 정기 재교육 아카데미 문의", "4팀 여러분,\n\n우리 팀 첫 프로젝트입니다. 브루앤코에서 한지원 대표님께 온 의뢰 메일을 그대로 전달합니다.\n방금 나눠 드린 고객사 브리프 3장과 같은 메일이에요. 먼저 이 메일만 읽어 주세요. 읽으면서 \"이 사람 지금 무슨 기분이지?\"도 같이 생각해 보시고요.\n\n과정개발팀장 드림\n\n> ---------- 전달된 메시지 ----------\n> 보낸사람: 오정훈 jh.oh@brewandco.kr\n> 받는사람: 한지원 대표 jwhan@baeumgyeol.co.kr\n> 참조: 신유리 대리 (교육팀) yr.shin@brewandco.kr\n> 날짜: 2026-12-18 (금) 오전 11:26\n> 제목: 가맹점주 정기 재교육 아카데미 문의\n>\n> 한지원 대표님, 브루앤코 운영본부 오정훈입니다.\n>\n> 점주님들이 매뉴얼을 안 지킵니다. 레시피, 접객, 청결 기준이 다 매뉴얼에 있는데 매장마다 제각각입니다. 앱 리뷰에 “매장마다 맛이 다르다”는 얘기가 계속 올라오고, 브랜드 전체 이미지에 영향이 갑니다.\n>\n> 오픈 전에 5일 교육을 하고 매뉴얼도 드리는데, 시간이 지나면 다들 자기 방식대로 합니다. 상반기에 재교육 영상도 돌렸지만 달라진 게 없습니다.\n>\n> 그래서 점주님들이 정기적으로 다시 배우는 가맹점주 아카데미를 만들고 싶습니다. 매뉴얼 재교육과 서비스 마인드 교육이 1년 동안 단계별로 돌아가는 체계면 좋겠습니다.\n>\n> 120개 매장 전 점주 대상이고, 예산은 본사가 부담합니다. 내년 2월 신메뉴 출시 전에 첫 단계를 돌리고 싶습니다.\n>\n> 교육팀 신유리 대리가 자료를 드릴 겁니다. 잘 부탁드립니다.\n>\n> 오정훈 드림", "", "D1 09:39 고객사 배정 직후. 브리프 3장(의뢰 메일)과 같은 내용"],
  ["M1222-0", "2026-12-22", "08:40", "전체", "서지우 선임", "jiwoo.seo@baeumgyeol.co.kr", "과정개발팀장 devlead@baeumgyeol.co.kr", "[D2] 어제 분석 결과서 피드백 — 설계 들어가기 전에 딱 한 곳만", "안녕하세요, 과정개발팀 서지우입니다. 어제 첫날 고생 많으셨어요.\n\n밤에 여러분 분석 결과서를 다 읽었습니다. 처음 해 본 분석인데 인터뷰에서 건져 온 말들이 정말 좋았어요. 특히 “엇갈린 곳”을 숨기지 않고 그대로 적은 결과서가 많아서 반가웠습니다. 고객사에 가져가도 부끄럽지 않을 문장이 꽤 있었어요.\n\n그런데 세 가지가 자주 보였습니다.\n\n1. 의뢰인이 말한 해결책이 어느새 원인 칸에 들어가 있었습니다. 메일에서 빨간색으로 칠했던 문장(“마인드 교육이 필요하다”)이 결과서에서는 원인처럼 쓰여 있는 경우요. 원인 칸의 문장마다 “이건 누가 말한 거지?”를 물어봐 주세요.\n\n2. 인터뷰에서 들은 말과 내 해석이 섞여 있었습니다. [인 ○○] 꼬리표가 붙었는데 그분이 실제로 그렇게 말하지는 않은 문장. 해석이면 [인 ○○, 해석]으로 바꿔 주세요.\n\n3. 원인이 교육 쪽으로만 정리된 결과서가 많았습니다. 인터뷰에서 들은 환경 이야기(시간, 도구, 평가 제도)가 결과서에서 사라졌어요. 오늘 체계도에서 NT가 같이 나와야 하는데, 결과서에 없으면 체계도에도 못 나옵니다.\n\n오늘 설계를 시작하기 전에 딱 한 곳만 고쳐 주세요. 설계는 분석 위에 서는 집이라, 기초가 기울면 위층이 다 기웁니다. 고친 곳은 워크북 1-1에 한 줄 남겨 주시고요.\n\n오늘은 체계도와 학습목표, 판단 지점이 두 번 있는 날입니다. 손으로 먼저 쓰는 거, 처음엔 답답해도 나중에 고객 앞에서 “왜 이렇게 설계했어요?”라는 질문에 답할 수 있게 해 줍니다.\n\n오늘도 잘 부탁드려요.\n\n서지우 드림\n\n--\n서지우 · 과정개발팀 선임 · ㈜배움결", "", "전날(D1) G①·샘플 피드백에서 메모한 공통 실수로 마지막 문단을 바꿔 보냅니다 · 전날 밤 예약 전송"],
  ["M1223-0", "2026-12-23", "08:40", "전체", "서지우 선임", "jiwoo.seo@baeumgyeol.co.kr", "과정개발팀장 devlead@baeumgyeol.co.kr", "[D3] 어제 설계서 피드백 — 교안 쓰기 전에 한 곳만", "안녕하세요, 서지우입니다.\n\n어제 설계서들 잘 봤습니다. 이틀 만에 체계도까지 온 건 정말 빠른 겁니다. 고객 확인에서 “빼 달라”는 요청을 받고도 근거로 설득할 문장을 써 둔 분들이 있었는데, 그게 바로 12월 30일에 쓰일 무기예요.\n\n다만 세 가지가 보였어요.\n\n1. TLO가 두 문장인 명세서가 있었습니다. 핵심 수행은 하나여야 평가가 선명해집니다. 나머지는 ILO로 내려 주세요.\n\n2. 평가표의 합격 기준이 학습목표의 정도(D)와 달랐습니다. 목표는 “빠짐없이”인데 기준은 “5개 이상”처럼요. 둘 중 하나로 맞춰 주세요.\n\n3. 어느 ILO에도 연결되지 않는 레슨이 코스맵에 남아 있었습니다. “회사 소개”, “비전 공유” 같은 레슨이요. 빼거나 10분으로 줄여 주세요.\n\n오늘은 교안을 씁니다. 교안은 설계가 실제 교실에서 말이 되는 곳이에요. 설계의 빈틈이 교안에서 가장 크게 드러납니다. 시작 전에 한 곳만 고쳐 주시고, 워크북 1번에 한 줄 남겨 주세요.\n\n그리고 오늘 오후 안내문은 고객사 이름으로 나가는 글입니다. 우리 말투가 아니라 그분들 말투로요.\n\n서지우 드림\n\n--\n서지우 · 과정개발팀 선임 · ㈜배움결", "", "전날(D2) G②·샘플 피드백의 공통 실수로 확정해 보냅니다 · 전날 밤 예약 전송"],
  ["M1224-0", "2026-12-24", "08:40", "전체", "서지우 선임", "jiwoo.seo@baeumgyeol.co.kr", "과정개발팀장 devlead@baeumgyeol.co.kr", "[D4] 어제 교안 피드백 — 마지막 날, 한 곳만", "안녕하세요, 서지우입니다.\n\n어제 교안들, 정말 수업이 그려졌습니다. 몇 분 것은 제가 내일 바로 들고 들어가도 되겠다 싶었어요.\n\n다만 세 가지가 보였어요.\n\n1. 15분 넘게 한 덩어리로 된 활동이 있었습니다. 학습자는 10분이 넘으면 지금 무엇을 하는지 잊습니다. 5분 단위로 쪼개 주세요.\n\n2. 체크포인트가 “시간 조절”처럼 막연했습니다. “○분에 ○을 시작 못 하면 ○을 줄인다”로 써 주세요. 연습은 줄이지 않습니다.\n\n3. 안내문 첫 줄이 교육 소개로 시작하는 경우가 있었습니다. 첫 줄은 학습자의 문제입니다.\n\n오늘은 운영과 평가입니다. 교육은 교육장에서 끝나지 않아요. 오늘 계획이 그걸 증명하는 곳입니다. G③에서 보류가 남은 분은 그것부터, 나머지는 세 가지 중 하나를 고쳐서 워크북 1-1에 한 줄 남겨 주세요.\n\n1. 오후 심사, 응원합니다. 사업개발팀 강태호 팀장님은 숫자의 출처를 꼭 물어보십니다.\n\n2. 서지우 드림\n\n--\n서지우 · 과정개발팀 선임 · ㈜배움결", "", "전날(D3) G③ 판정의 공통 실수로 확정해 보냅니다 · 전날 밤 예약 전송"]
];

const TOKEN_DAYS = 60;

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
  secret_();
  touchDrive_();
  const cfg = sheet_(SH.CFG);
  if (cfg.getLastRow() === 0) cfg.appendRow(['key', 'value', '메모']);
  const want = [
    ['ADMIN_CODE', 'change-me', '강사 코드(예비용). 로그인과 별도로 Admin을 열 때 씁니다. change-me면 막혀 있음'],
    ['OPEN', 'Y', 'N이면 저장을 받지 않음(읽기는 됨)'],
    ['ALLOW_FUTURE', 'N', 'Y면 오늘 이후 날짜에도 쓸 수 있음(사전 점검용)'],
    ['NOTICE', '', '과정 홈 맨 위에 띄울 한 줄 공지(비우면 안 보임)'],
    ['SLACK_WEBHOOK', '', '(선택) 전체·운영 채널 Incoming Webhook URL. SOS와 아침·마감 알림이 여기로 갑니다'],
    ['SLACK_MAIL_WEBHOOK', '', '(선택) 배움결 메일함에서 학습자가 메일을 보내거나 답장하면 알릴 채널의 Incoming Webhook URL'],
    ['MATERIALS_FOLDER_ID', '', '학습자 자료 드라이브 폴더 ID(주소의 folders/ 뒤). 과정 홈 Admin의 자료 넣기 창에서 이 폴더를 둘러봅니다'],
    ['PEER_DATES', '', '(선택) 상호평가 여는 날, 쉼표로(예: 2026-12-24,2027-01-08). 비우면 12/24·1/8·1/15·1/22'],
    ['PEER_OPEN_TIME', '17:50', '상호평가가 열리는 시각(그날 저녁 랩업이 끝나는 때)'],
    ['TEST_NAME', '테스트', '테스트 계정 이름. 학습자와 같은 화면을 보고, 날짜·학습자를 바꿔 볼 수 있습니다'],
    ['TEST_PW', '', '테스트 계정 비밀번호(4자 이상). 비우면 테스트 계정이 꺼집니다'],
    ['OBS_NAME', 'observer', '둘러보기 계정 이름. 다른 강사·이해관계자에게 사이트를 보여 줄 때 씁니다. 보기만 되고 아무것도 저장되지 않습니다'],
    ['OBS_PW', '', '둘러보기 계정 비밀번호(4자 이상). 비우면 계정이 꺼지고, 바꾸면 이미 들어온 사람도 나가게 됩니다'],
    ['OBS_REAL_NAMES', 'N', 'Y면 둘러보기 계정에 학습자 실명을 보여 줍니다. N이면 학습자1처럼 가립니다'],
    ['OBS_LINKS', 'N', 'Y면 둘러보기 계정이 강의 자료와 첨부 링크를 열 수 있습니다. N이면 제목만 보입니다'],
    ['PICKER_CLIENT_ID', '', '(선택) 구글 드라이브 고르기 창: OAuth 클라이언트 ID (README 참고)'],
    ['PICKER_API_KEY', '', '(선택) 구글 드라이브 고르기 창: API 키'],
    ['PICKER_APP_ID', '', '(선택) 구글 드라이브 고르기 창: 클라우드 프로젝트 번호'],
    ['SUBMIT_FOLDER_ID', '', '과제 제출 파일을 모을 드라이브 폴더 주소(또는 ID). 비우면 setup이 내 드라이브에 「배움결 과제 제출」 폴더를 만들어 넣습니다'],
    ['SUBMIT_MAX_MB', '20', '한 파일 최대 크기(MB, 최대 25). 더 큰 파일은 링크로 냅니다']
  ];
  const have = cfg.getDataRange().getValues().map(r => String(r[0]));
  want.forEach(w => { if (have.indexOf(w[0]) < 0) cfg.appendRow(w); });

  /* 팀: 팀코드는 내부 값. 누구나 아는 처음 코드(team1-code 등)는 무작위로 바꿉니다. */
  const teams = sheet_(SH.TEAMS);
  if (teams.getLastRow() === 0) {
    teams.appendRow(H.TEAMS);
    teams.getRange(2, 1, 4, 5).setValues([
      ['1팀', '', '한결생활', '', ''], ['2팀', '', '코드스텝아카데미', '', ''],
      ['3팀', '', '푸른내일청소년재단', '', ''], ['4팀', '', '브루앤코', '', '']
    ]);
  }
  teams.getRange(1, 1, 1, 5).setValues([H.TEAMS]);
  teams.getRange('B:B').setNumberFormat('@');
  if (teams.getLastRow() > 1) {
    const n = teams.getLastRow() - 1, vals = teams.getRange(2, 1, n, 4).getValues();
    vals.forEach(r => { if (r[0] && (!String(r[1]).trim() || /^team\d-code$/i.test(String(r[1]).trim()))) r[1] = randCode_(); r[3] = ''; });
    teams.getRange(2, 1, n, 4).setValues(vals);
  }

  const roster = sheet_(SH.ROSTER);
  if (roster.getLastRow() === 0) { roster.appendRow(H.ROSTER); roster.appendRow(['(여기에 이름)', '1팀', '', '']); }
  else roster.getRange(1, 1, 1, 4).setValues([H.ROSTER]);
  roster.setFrozenRows(1);

  const staff = sheet_(SH.STAFF);
  const ac = config_().ADMIN_CODE;
  if (staff.getLastRow() === 0) staff.appendRow(H.STAFF);
  else if (String(staff.getRange(1, 2).getValue()).trim() === '코드') {
    /* 예전 형식(이름 | 코드) → 새 형식. 예전 코드는 '처음 코드'로 옮깁니다. */
    const n = staff.getLastRow() - 1;
    if (n > 0) {
      const old = staff.getRange(2, 1, n, 2).getValues();
      staff.getRange(2, 1, n, 4).setValues(old.map(r => [r[0], '운영진', '', String(r[1]) === 'change-me' ? '' : r[1]]));
    }
  }
  staff.getRange(1, 1, 1, 4).setValues([H.STAFF]);
  staff.getRange('D:D').setNumberFormat('@');
  staff.setFrozenRows(1);
  if (!rows_(SH.STAFF).some(r => String(r[1]).trim() === '강사')) staff.appendRow(['강사', '강사', '', ac && ac !== 'change-me' ? ac : '']);

  const days = sheet_(SH.DAYS);
  if (days.getLastRow() === 0) {
    days.getRange('A:A').setNumberFormat('@');
    days.appendRow(['날짜', '구분', '주요 내용', '오늘의 질문']);
    days.getRange(2, 1, DEFAULT_DAYS.length, 4).setValues(DEFAULT_DAYS);
  }
  [[SH.ENTRIES, H.ENTRIES], [SH.TEAMDAY, H.TEAMDAY], [SH.DECISIONS, H.DECISIONS], [SH.COMMENTS, H.COMMENTS], [SH.SUBMIT, H.SUBMIT], [SH.GROWTH, H.GROWTH], [SH.PEER, H.PEER], [SH.PEERG, H.PEERG]].forEach(([n, h]) => {
    const s = sheet_(n);
    if (s.getLastRow() === 0) { s.getRange('A:C').setNumberFormat('@'); s.appendRow(h); s.setFrozenRows(1); }
    else s.getRange(1, 1, 1, h.length).setValues([h]);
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
  mailHead_();
  rolesHead_();
  submitRoot_();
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
  if (!d) return;
  const n = mails_().filter(m => m.date === d.date && m.at <= Date.now()).length;
  slack_(config_().SLACK_WEBHOOK, `:sunrise: 오늘 ${d.title}\n09:00 아침 Scrum을 써 주세요 → ${SITE}/wrapup/` + (n ? `\n:envelope_with_arrow: 배움결 메일함에 새 메일 ${n}통 → ${SITE}/mail/` : ''));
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
/** 조회 요청 한 번 안에서는 같은 탭을 한 번만 읽습니다. 저장 요청은 늘 새로 읽습니다(null = 안 씀). */
let READ_MEMO = null;
function rows_(name) {
  if (READ_MEMO && READ_MEMO[name]) return READ_MEMO[name].slice();
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  const v = s ? s.getDataRange().getValues().slice(1) : [];
  if (READ_MEMO) READ_MEMO[name] = v;
  return v.slice();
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
function randCode_() { return 't' + Utilities.getUuid().replace(/-/g, '').slice(0, 14); }

function slack_(url, text) {
  url = String(url || '').trim();
  if (!/^https:\/\/hooks\.slack\.com\//.test(url)) return;
  try { UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ text: text }), muteHttpExceptions: true }); }
  catch (e) { /* 알림 실패는 저장을 막지 않습니다 */ }
}

/** 메일 도착 알림. 저장이 끝나고 잠금을 푼 뒤 doPost가 보냅니다. 학습자 이름·제목은 넣지 않습니다. */
let MAIL_ALERT = '';
/** 편집기에서 실행: 설정 SLACK_MAIL_WEBHOOK 주소로 시험 알림을 한 번 보내고, 결과를 실행 로그에 남깁니다. */
function testMailSlack() {
  const url = String(config_().SLACK_MAIL_WEBHOOK || '').trim();
  if (!/^https:\/\/hooks\.slack\.com\//.test(url)) { console.log('설정 탭 SLACK_MAIL_WEBHOOK에 https://hooks.slack.com/ 주소가 없습니다.'); return; }
  const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ text: ':envelope_with_arrow: 배움결 메일함 시험 알림이에요 → ' + SITE + '/mail/' }) });
  console.log(res.getResponseCode() === 200 ? '보냈습니다. 슬랙 채널을 확인하세요.' : '슬랙이 거절했습니다: ' + res.getResponseCode() + ' ' + res.getContentText());
}

/* ---------- 입출력 ---------- */

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.action === 'config') return json_(Object.assign({ ok: true }, publicInfo_('', true)));
    return json_({ ok: true, service: '배움결 과정 홈 · 팀 랩업', version: VERSION });
  } catch (err) { return json_({ ok: false, error: String(err) }); }
}

/** 시트에 쓰지 않는 요청. 줄을 서지 않고 동시에 처리합니다. 시트에 쓰는 기능은 여기에 넣지 마세요. */
const READ_ACTIONS = ['me', 'team', 'staff', 'admin', 'hub', 'hubAdmin', 'driveList', 'driveInfo', 'subs',
  'growth', 'growthAll', 'peer', 'peerAll', 'mail', 'mailAll', 'mailImg', 'testPeople'];
/** 쓰지만 전체 줄을 서지 않는 요청: login은 자기 행의 칸만 고치고, submit · mailImgAdd는 폴더를 만들 때만 스스로 잠급니다. */
const NO_LOCK_ACTIONS = READ_ACTIONS.concat(['login', 'submit', 'mailImgAdd']);
const BUSY = '지금 저장이 몰려 있어요. 잠시 뒤에 다시 눌러 주세요.';

/** 화면은 Content-Type: text/plain 으로 JSON을 보냅니다(브라우저 사전 요청을 피하려고). */
function doPost(e) {
  let lock = null;
  MAIL_ALERT = '';
  try {
    const b = JSON.parse(e.postData.contents || '{}');
    READ_MEMO = READ_ACTIONS.indexOf(b.action) >= 0 ? {} : null;
    if (obsToken_(b.token)) return json_(observe_(b));
    if (NO_LOCK_ACTIONS.indexOf(b.action) < 0) {
      const l = LockService.getScriptLock();
      if (!l.tryLock(20000)) return json_({ ok: false, error: BUSY });
      lock = l;
    }
    const fn = action_(b.action);
    if (!fn) return json_({ ok: false, error: '알 수 없는 요청입니다. 페이지를 새로 고쳐 주세요.' });
    return json_(fn(b));
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    if (lock) lock.releaseLock();
    if (MAIL_ALERT) { try { slack_(config_().SLACK_MAIL_WEBHOOK, MAIL_ALERT); } catch (e) { /* 알림 실패는 저장을 막지 않습니다 */ } }
  }
}
function action_(name) {
  return {
      login: login_, me: me_, changePw: changePw_,
      team: teamData_, save: saveEntry_, teamSave: saveTeamDay_, decision: saveDecision_,
      staff: staffData_, admin: staffData_, commentAdd: commentAdd_, commentEdit: commentEdit_, commentDelete: commentDelete_,
      hubAdmin: hubAdmin_, materialSave: materialSave_, materialDelete: materialDelete_, resetPw: resetPw_,
      driveList: driveList_, driveInfo: driveInfo_, driveShare: driveShare_,
      hub: hubData_, testSet: testSet_, testPeople: testPeople_, testClear: testClear_,
      subs: subsData_, submit: submit_, subDelete: subDelete_, subsAll: subsAll_,
      growth: growth_, growthSave: growthSave_, growthAll: growthAll_,
      peer: peer_, peerSave: peerSave_, peerAll: peerAll_, peerReview: peerReview_,
      mail: mail_, mailRead: mailRead_, mailAll: mailAll_, mailSave: mailSave_, mailDelete: mailDelete_,
      mailSend: mailSend_, mailReply: mailReply_, mailImgAdd: mailImgAdd_, mailImg: mailImg_
  }[name];
}

/** 꼭 필요한 부분만 잠급니다. */
function withLock_(fn) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(20000)) throw new Error(BUSY);
  try { return fn(); } finally { l.releaseLock(); }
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
    client: String(r[2] || ''), webhook: String(r[4] || '').trim() }));
}
function teamOf_(team) { return teams_().find(t => t.team === team) || null; }
/** anon = 로그인하지 않은 사람: 자료 제목만 보이고 링크는 주지 않습니다. */
function materials_(withLocked, day, anon) {
  const today = day || today_();
  return rows_(SH.MATERIALS).filter(r => r[1]).map(r => {
    const m = { id: String(r[5] || ''), date: ymd_(r[0]) || '공통', title: String(r[1]), type: String(r[2] || ''), note: String(r[4] || '') };
    const url = String(r[3] || '').trim();
    const locked = m.date !== '공통' && m.date > today;
    if (!/^https:\/\//.test(url)) m.missing = true;
    else if (locked && !withLocked) m.locked = true;
    else if (anon) m.needLogin = true;
    else { m.url = url; if (locked) m.locked = true; }
    return m;
  });
}
/** day: 테스트 계정이 고른 날짜(없으면 진짜 오늘) */
function publicInfo_(day, anon) {
  const c = config_();
  return { days: days_(), teams: teams_().map(t => ({ team: t.team, client: t.client })), materials: materials_(false, day, anon),
    notice: c.NOTICE || '', open: c.OPEN !== 'N', today: day || today_(), allowFuture: c.ALLOW_FUTURE === 'Y', testDay: day || '' };
}
/** 테스트 계정이면 화면이 보낸 날짜(일정에 있는 날만), 아니면 '' */
function testDay_(a, b) {
  const d = String((b && b.asDate) || '');
  return a && a.test && d && days_().some(x => x.date === d) ? d : '';
}
function members_(team) {
  return rows_(SH.ROSTER).filter(r => r[0] && String(r[1]).trim() === team).map(r => String(r[0]).trim());
}
function canWrite_(date, me) {
  const c = config_();
  if (c.OPEN === 'N' && !(me && me.test)) return '지금은 저장을 받지 않습니다.';
  if (!days_().some(d => d.date === date)) return '일정에 없는 날짜입니다.';
  if (me && me.test) return '';
  if (c.ALLOW_FUTURE !== 'Y' && date > today_()) return '아직 오지 않은 날짜에는 쓸 수 없습니다.';
  return '';
}

/* ---------- 계정 · 로그인 ---------- */

function secret_() {
  const p = PropertiesService.getScriptProperties();
  let s = p.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SECRET', s); }
  return s;
}
function hex_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function pwHash_(name, pw) { return 'h1:' + hex_(secret_() + '|' + name + '|' + pw); }
const baseName_ = n => String(n || '').replace(/\s+/g, '').replace(/[①②③④⑤ABCabc0-9()]+$/, '');

/** 모든 계정: 학습자(명단) + 운영진·강사(운영진) */
function accounts_() {
  const out = [];
  rows_(SH.ROSTER).forEach((r, i) => {
    const name = String(r[0] || '').trim();
    if (name && name.charAt(0) !== '(') out.push({ sheet: SH.ROSTER, row: i + 2, name: name, kind: 'learner', role: '학습자',
      team: String(r[1] || '').trim(), hash: String(r[2] || '').trim(), last: iso_(r[3]) });
  });
  rows_(SH.STAFF).forEach((r, i) => {
    const name = String(r[0] || '').trim();
    if (name && name.charAt(0) !== '(') out.push({ sheet: SH.STAFF, row: i + 2, name: name, kind: String(r[1]).trim() === '강사' ? 'admin' : 'staff',
      role: String(r[1]).trim() === '강사' ? '강사' : '운영진', hash: String(r[2] || '').trim(), first: String(r[3] || '').trim() });
  });
  const t = testAcct_();
  if (t && !out.some(a => a.name === t.name)) out.push(t);
  const o = obsAcct_();
  if (o && !out.some(a => a.name === o.name)) out.push(o);
  return out;
}
/** 테스트 계정: 시트 명단에 없고, 비밀번호는 설정 TEST_PW. 팀은 화면에서 바꿉니다(스크립트 속성 TEST_TEAM). */
function testAcct_() {
  const c = config_(), pw = String(c.TEST_PW || '');
  if (pw.length < 4) return null;
  const name = String(c.TEST_NAME || '테스트').trim() || '테스트';
  const team = PropertiesService.getScriptProperties().getProperty('TEST_TEAM') || (teams_()[0] || {}).team || '1팀';
  return { sheet: '', row: 0, name: name, kind: 'learner', role: '테스트', test: true, team: team, hash: pwHash_(name, pw), last: '' };
}
function setHash_(acct, hash) { if (acct.sheet) sheet_(acct.sheet).getRange(acct.row, 3).setValue(hash); }

function token_(a) {
  const exp = Date.now() + TOKEN_DAYS * 864e5;
  const body = Utilities.base64EncodeWebSafe(JSON.stringify(Object.assign({ n: a.name, k: a.kind, e: exp }, a.as ? { s: a.ro ? obsAlias_(a.as) : a.as } : {}, a.ro ? { o: 1 } : {})), Utilities.Charset.UTF_8);
  return body + '.' + hex_(secret_() + '|' + body + '|' + a.hash).slice(0, 40);
}
/** 토큰 → 계정. 비밀번호를 바꾸거나 초기화하면 예전 토큰은 쓸 수 없습니다. */
function who_(token) {
  token = String(token || '');
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const body = token.slice(0, dot), sig = token.slice(dot + 1);
  let p;
  try { p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(body)).getDataAsString('UTF-8')); } catch (e) { return null; }
  if (!p || !p.n || Number(p.e) < Date.now()) return null;
  const a = accounts_().find(x => x.name === p.n && x.kind === p.k);
  if (!a || !a.hash) return null;
  if (hex_(secret_() + '|' + body + '|' + a.hash).slice(0, 40) !== sig) return null;
  if (!!a.ro !== !!p.o) return null;
  return a.test && p.s ? testAs_(a, a.ro ? obsReal_(p.s) : p.s) : a;
}
function profile_(a) {
  const out = { ok: true, name: a.name, kind: a.kind, role: a.role };
  if (a.kind === 'learner') {
    const t = teamOf_(a.team) || {};
    out.team = a.team; out.client = t.client || ''; out.teamCode = t.code || '';
  }
  if (a.test) out.test = true;
  if (a.ro) { out.ro = true; out.teamCode = ''; }
  if (a.as) out.as = a.as;
  return out;
}
function validPw_(pw) {
  pw = String(pw || '');
  if (pw.length < 4 || pw.length > 40) return '비밀번호는 4~40자로 정해 주세요.';
  return '';
}

function login_(b) {
  const input = String(b.name || '').trim();
  if (!input) return { ok: false, error: '이름을 넣어 주세요.' };
  const all = accounts_();
  let hits = all.filter(a => a.name === input || (a.ro && a.name.toLowerCase() === input.toLowerCase()));
  if (!hits.length) hits = all.filter(a => baseName_(a.name) === baseName_(input));
  if (!hits.length) return { ok: false, error: '명단에 없는 이름입니다. 강사에게 알려 주세요.' };
  if (hits.length > 1) return { ok: false, choose: hits.map(a => ({ name: a.name, label: a.name + ' (' + (a.team || a.role) + ')' })),
    error: '같은 이름이 있어요. 아래에서 골라 주세요.' };
  const a = hits[0];

  const cache = CacheService.getScriptCache(), ck = 'fail:' + a.name, fails = Number(cache.get(ck) || 0);
  if (fails >= 8) return { ok: false, error: '비밀번호를 여러 번 틀렸어요. 10분 뒤에 다시 하거나 강사에게 초기화를 부탁하세요.' };

  if (!a.hash) {
    if (b.newPw === undefined) return { ok: false, needSet: true, name: a.name, staff: a.kind !== 'learner' };
    if (a.kind !== 'learner') {
      if (!a.first) return { ok: false, error: '운영진 탭에 이 계정의 처음 코드가 없습니다. 강사에게 알려 주세요.' };
      if (String(b.first || '').trim() !== a.first) { cache.put(ck, String(fails + 1), 600); return { ok: false, needSet: true, name: a.name, staff: true, error: '처음 코드가 맞지 않습니다.' }; }
    }
    const why = validPw_(b.newPw);
    if (why) return { ok: false, needSet: true, name: a.name, staff: a.kind !== 'learner', error: why };
    a.hash = pwHash_(a.name, String(b.newPw));
    setHash_(a, a.hash);
    if (a.kind !== 'learner') sheet_(SH.STAFF).getRange(a.row, 4).setValue('');
  } else if (pwHash_(a.name, String(b.pw || '')) !== a.hash) {
    cache.put(ck, String(fails + 1), 600);
    return { ok: false, error: '비밀번호가 맞지 않습니다. 잊었으면 강사에게 초기화를 부탁하세요.' };
  }
  cache.remove(ck);
  if (a.kind === 'learner' && a.sheet) sheet_(SH.ROSTER).getRange(a.row, 4).setValue(new Date());
  if (a.ro) return obsOut_(Object.assign(profile_(obsStart_(a)), { token: token_(a) }));
  return Object.assign(profile_(a), { token: token_(a), firstTime: b.newPw !== undefined });
}

function me_(b) {
  const a = who_(b.token);
  return a ? profile_(a) : { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
}

function changePw_(b) {
  const a = who_(b.token);
  if (!a) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
  if (a.test) return { ok: false, error: '이 계정의 비밀번호는 시트 설정 탭의 ' + (a.ro ? 'OBS_PW' : 'TEST_PW') + '에서 바꿉니다.' };
  if (pwHash_(a.name, String(b.pw || '')) !== a.hash) return { ok: false, error: '지금 비밀번호가 맞지 않습니다.' };
  const why = validPw_(b.newPw);
  if (why) return { ok: false, error: why };
  a.hash = pwHash_(a.name, String(b.newPw));
  setHash_(a, a.hash);
  return Object.assign(profile_(a), { token: token_(a) });
}

/** 강사 확인: 강사 계정 토큰, 또는 설정의 ADMIN_CODE(예비용) */
function isAdmin_(b) {
  const a = who_(b.token);
  if (a && a.kind === 'admin') return true;
  const c = config_(), code = String(b.admin || '').trim();
  return !!code && c.ADMIN_CODE && c.ADMIN_CODE !== 'change-me' && code === c.ADMIN_CODE;
}
/** 운영진·강사 → 이름. ADMIN_CODE로 열면 '강사'. */
function staffOf_(b) {
  const a = who_(b.token);
  if (a && a.kind !== 'learner') return { name: a.name, role: a.role, admin: a.kind === 'admin' };
  if (isAdmin_({ admin: b.admin })) return { name: '강사', role: '강사', admin: true };
  return null;
}
function learner_(b) {
  const a = who_(b.token);
  if (!a) return { error: '다시 로그인해 주세요.', relogin: true };
  if (a.kind !== 'learner') return { error: '학습자 계정으로 들어와야 쓸 수 있습니다.' };
  const t = teamOf_(a.team);
  if (!t) return { error: '팀 정보가 없습니다. 강사에게 알려 주세요.' };
  return { me: a, team: t };
}

/* ---------- 읽기 ---------- */

function entries_(team) {
  return rows_(SH.ENTRIES).filter(r => r[0] && (!team || String(r[3]) === team)).map(r => ({
    date: ymd_(r[1]), slot: String(r[2]), team: String(r[3]), name: String(r[4]), data: parse_(r[5]), savedAt: iso_(r[6]), key: String(r[0])
  }));
}
function teamDays_(team) {
  return rows_(SH.TEAMDAY).filter(r => r[0] && (!team || String(r[2]) === team)).map(r => ({
    date: ymd_(r[1]), team: String(r[2]), data: parse_(r[3]), by: String(r[4] || ''), savedAt: iso_(r[5]), firstBy: String(r[6] || r[4] || '')
  }));
}
function decisions_(team) {
  return rows_(SH.DECISIONS).filter(r => r[0] && (!team || String(r[2]) === team)).map(r => ({
    id: String(r[0]), date: ymd_(r[1]), team: String(r[2]), what: String(r[3] || ''), why: String(r[4] || ''),
    owner: String(r[5] || ''), status: String(r[6] || ''), by: String(r[7] || ''), savedAt: iso_(r[8]), editedBy: String(r[9] || '')
  }));
}
/** name을 주면 그 팀의 '팀 전체' 코멘트와 그 사람의 코멘트만 */
function comments_(team, name) {
  return rows_(SH.COMMENTS).filter(r => r[0] && (!team || String(r[2]) === team) &&
    (name === undefined || String(r[3]) === TEAM_ALL || String(r[3]) === name)).map(r => ({
    id: String(r[0]), date: ymd_(r[1]), team: String(r[2]), target: String(r[3]), by: String(r[4]), text: String(r[5] || ''),
    at: iso_(r[6]), role: String(r[7] || '운영진'), editedAt: iso_(r[8])
  }));
}

function teamData_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const team = L.team.team;
  /* 둘러보기 계정은 고른 학습자의 기록을 '내 기록' 자리에서 봅니다. 개인에게 온 코멘트는 보이지 않습니다 */
  return Object.assign({ ok: true, me: L.me.ro && L.me.as ? L.me.as : L.me.name, team: team, client: L.team.client, teamCode: L.team.code, members: members_(team),
    entries: entries_(team), teamDays: teamDays_(team), decisions: decisions_(team),
    comments: comments_(team, L.me.name) }, publicInfo_(testDay_(L.me, b)));
}

/** 과정 홈: 테스트 계정이면 고른 날짜 기준으로 자료를 열어 보여 줍니다. 다른 사람은 config와 같습니다. */
function hubData_(b) {
  const a = who_(b.token);
  return Object.assign({ ok: true, loggedIn: !!a }, publicInfo_(testDay_(a, b), !a));
}

/* ---------- 테스트 계정 ---------- */

function testOnly_(b) {
  const a = who_(b.token);
  return a && a.test ? a : null;
}
/** 테스트 계정이 고른 학습자. 고른 사람은 토큰에 들어 있어 브라우저마다 다르게 볼 수 있습니다. 이름은 '테스트' 그대로이고 메일함만 그 사람으로 봅니다. */
function testAs_(a, name) {
  const m = accounts_().find(x => x.kind === 'learner' && !x.test && x.name === String(name || '').trim());
  if (m) { a.as = m.name; a.team = m.team; }
  return a;
}
/** 노란 띠의 학습자 목록. 이름이 들어 있어 테스트 계정에만 줍니다. */
function testPeople_(b) {
  if (!testOnly_(b)) return { ok: false, error: '테스트 계정만 쓸 수 있습니다.' };
  const rs = roles_();
  return { ok: true, people: accounts_().filter(x => x.kind === 'learner' && !x.test).map(x => {
    const r = rs.find(y => sameName_(y.holder, x.name));
    return { name: x.name, team: x.team, role: r ? r.person + ' ' + r.title : '' };
  }).sort((x, y) => x.team < y.team ? -1 : x.team > y.team ? 1 : 0) };
}
/** 테스트 계정의 학습자(name) 또는 팀(team)을 바꿉니다. 바뀐 팀코드로 Gate · 모의 신고도 그 팀으로 열립니다. */
function testSet_(b) {
  const a = testOnly_(b);
  if (!a) return { ok: false, error: '테스트 계정만 쓸 수 있습니다.' };
  delete a.as;
  if (b.name) {
    testAs_(a, b.name);
    if (!a.as) return { ok: false, error: '명단에 없는 학습자입니다.' };
    return Object.assign(profile_(a), { token: token_(a) });
  }
  const t = teamOf_(String(b.team || ''));
  if (!t) return { ok: false, error: '팀을 찾지 못했습니다.' };
  PropertiesService.getScriptProperties().setProperty('TEST_TEAM', t.team);
  a.team = t.team;
  return Object.assign(profile_(a), { token: token_(a) });
}
/** 테스트 계정이 남긴 것(개인 기록 · 팀 합의 · 결정 · 코멘트 · 과제 제출)을 지웁니다. Gate · 모의 신고 기록은 그쪽 시트에 남습니다. */
function testClear_(b) {
  const a = testOnly_(b);
  if (!a) return { ok: false, error: '테스트 계정만 쓸 수 있습니다.' };
  let n = 0;
  rows_(SH.SUBMIT).filter(r => String(r[3]).trim() === a.name && r[11]).forEach(r => { try { DriveApp.getFileById(String(r[11])).setTrashed(true); } catch (e) { } });
  [[SH.ENTRIES, 4], [SH.TEAMDAY, 6], [SH.DECISIONS, 7], [SH.COMMENTS, 4], [SH.SUBMIT, 3], [SH.GROWTH, 3], [SH.PEER, 3], [SH.PEERG, 3]].forEach(([name, col]) => {
    const s = sheet_(name);
    if (s.getLastRow() < 2) return;
    const v = s.getRange(2, 1, s.getLastRow() - 1, Math.max(s.getLastColumn(), col + 1)).getValues();
    for (let i = v.length - 1; i >= 0; i--) {
      const hit = String(v[i][col]).trim() === a.name && (name !== SH.TEAMDAY || String(v[i][4]).trim() === a.name);
      if (hit) { s.deleteRow(i + 2); n++; }
    }
  });
  /* 시험 메일(시험 = Y)과 테스트 계정의 읽음 표시 */
  [[SH.MAILX, v => String(v[15]) === 'Y'], [SH.MAILREAD, v => String(v[2]) === a.name || String(v[2]).indexOf(a.name + '>') === 0]].forEach(([name, hit]) => {
    const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
    if (!s || s.getLastRow() < 2) return;
    const v = s.getDataRange().getValues();
    for (let i = v.length - 1; i >= 1; i--) if (hit(v[i])) { if (name === SH.MAILX) mailImgTrash_(v[i][9]); s.deleteRow(i + 1); if (name === SH.MAILX) n++; }
  });
  return { ok: true, removed: n };
}

/* ---------- 둘러보기 계정 (observer) ---------- */
/* 다른 강사·이해관계자에게 사이트를 보여 주는 계정. 테스트 계정처럼 날짜와 학습자를 바꿔 보지만, 아래 OBS_ACTIONS 밖의 요청은 모두 거절합니다.
 * 새 기능을 만들면 여기에 넣기 전까지 둘러보기 계정에는 막혀 있습니다. 시트에 쓰는 기능은 넣지 마세요.
 * 응답은 obsOut_을 거쳐 나갑니다: 학습자·운영진 이름을 가리고(OBS_REAL_NAMES), 파일 링크를 뺍니다(OBS_LINKS). 팀코드는 Gate·모의 신고에 쓸 수 있어 늘 뺍니다. */
const OBS_ACTIONS = ['me', 'hub', 'team', 'subs', 'growth', 'peer', 'mail', 'mailImg', 'testPeople', 'testSet'];
const OBS_NO = '둘러보기 계정이라 보기만 할 수 있어요. 저장되지 않았습니다.';

function obsAcct_() {
  const c = config_(), pw = String(c.OBS_PW || '');
  if (pw.length < 4) return null;
  const name = String(c.OBS_NAME || 'observer').trim() || 'observer';
  return { sheet: '', row: 0, name: name, kind: 'learner', role: '둘러보기', test: true, ro: true, team: (teams_()[0] || {}).team || '1팀', hash: pwHash_(name, pw), last: '' };
}
/** 토큰에 둘러보기 표시(o)가 있는지. 서명은 who_가 확인하므로 표시를 지운 토큰은 쓸 수 없습니다. */
function obsToken_(token) {
  try { return !!JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(String(token || '').split('.')[0])).getDataAsString('UTF-8')).o; } catch (e) { return false; }
}
function observe_(b) {
  const a = who_(b.token);
  if (!a || !a.ro) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
  if (b.action === 'mailRead') return { ok: true, id: String(b.id || '') };   // 메일을 열어도 읽음 표시를 남기지 않습니다
  if (OBS_ACTIONS.indexOf(b.action) < 0) return { ok: false, readonly: true, error: OBS_NO };
  READ_MEMO = {};
  const q = { action: b.action, token: b.token, asDate: b.asDate };
  if (b.action === 'mailImg') {   // 캡처 속 이름은 가릴 수 없어서 파일 링크와 같은 설정을 따릅니다
    if (config_().OBS_LINKS !== 'Y') return { ok: false, readonly: true, error: '🖼 이미지 (둘러보기 계정에서는 보이지 않아요)' };
    q.ids = b.ids;
  }
  if (b.action === 'testSet') {
    if (!b.name) return { ok: false, readonly: true, error: OBS_NO };   // 팀만 바꾸기는 테스트 계정 설정을 고치므로 막습니다
    q.name = obsReal_(b.name);
  }
  return obsOut_(action_(b.action)(q));
}
function obsLearners_() { return rows_(SH.ROSTER).map(r => String(r[0] || '').trim()).filter(n => n && n.charAt(0) !== '('); }
/** 처음 들어오면 명단의 첫 학습자로 봅니다 */
function obsStart_(a) { return testAs_(a, obsLearners_()[0]); }
function obsShowNames_() { return config_().OBS_REAL_NAMES === 'Y'; }
function obsAlias_(name) { const i = obsLearners_().indexOf(name); return obsShowNames_() || i < 0 ? name : '학습자' + (i + 1); }
function obsReal_(name) { const m = String(name || '').match(/^학습자(\d+)$/); return (m && obsLearners_()[Number(m[1]) - 1]) || String(name || ''); }

/** 둘러보기 계정에 나가는 응답 전체에서 이름 · 연락처 · 링크를 가립니다. */
function obsOut_(out) {
  const names = !obsShowNames_(), links = config_().OBS_LINKS === 'Y', rep = [];
  const add = (from, to) => { if (from && !rep.some(x => x[0] === from)) rep.push([from, to]); };
  if (names) {
    const list = obsLearners_(), persons = roles_().map(r => r.person).join(' ');
    list.forEach((n, i) => add(n, '학습자' + (i + 1)));
    list.forEach((n, i) => { const x = baseName_(n), same = list.filter(y => baseName_(y) === x); add(x, same.length > 1 ? '학습자' : '학습자' + (i + 1)); });
    accounts_().filter(a => a.kind !== 'learner' && a.name.length > 1 && a.name !== a.role).forEach(a => add(a.name, a.role));
    /* 성을 뺀 이름(예: 길동님). 고객사 인물 이름과 겹치면 그대로 둡니다 */
    list.forEach((n, i) => { const x = baseName_(n), g = x.length === 3 ? x.slice(1) : ''; if (g && persons.indexOf(g) < 0) add(g, list.filter(y => baseName_(y).slice(1) === g).length > 1 ? '학습자' : '학습자' + (i + 1)); });
    rep.sort((x, y) => y[0].length - x[0].length);
  }
  /* 한 번에 바꿔서, 바꾼 글자가 다시 바뀌지 않게 합니다. 이름 사이 빈칸(홍 길동)도 같은 이름으로 봅니다 */
  const re = rep.length ? new RegExp(rep.map(x => x[0].split('').map(ch => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s?')).join('|'), 'g') : null;
  const map = {}; rep.forEach(x => { map[x[0]] = x[1]; });
  const text = s => {
    if (re) s = s.replace(re, m => map[m.replace(/\s/g, '')] || '학습자')
      .replace(/01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}/g, '(전화번호)').replace(/[\w.+-]+@(gmail|naver|daum|hanmail|kakao|nate|outlook|hotmail|icloud)\.[a-z.]+/gi, '(이메일)');
    return links ? s : s.replace(/https?:\/\/[^\s)<>"'\]]+/g, u => u.indexOf(SITE) === 0 ? u : '(링크 가림)');
  };
  const walk = (v, k) => {
    if (typeof v === 'string') return k === 'token' || k === 'img' ? v : k === 'teamCode' ? '' : k === 'url' && !links ? '' : text(v);
    if (Array.isArray(v)) return v.map(x => walk(x, ''));
    if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(x => { o[x] = walk(v[x], x); }); return o; }
    return v;
  };
  return walk(out, '');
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
function rowByKey_(sheetName, col, key) {
  const s = sheet_(sheetName);
  if (s.getLastRow() < 2) return 0;
  const i = s.getRange(2, col, s.getLastRow() - 1, 1).getValues().map(r => String(r[0])).indexOf(String(key));
  return i < 0 ? 0 : i + 2;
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
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const name = L.me.name, team = L.team.team;
  const date = String(b.date || ''), slot = b.slot === '저녁' ? '저녁' : '아침';
  const why = canWrite_(date, L.me);
  if (why) return { ok: false, error: why };
  const key = [date, slot, team, name].join('|');
  const data = clean_(b.data);
  const old = upsert_(SH.ENTRIES, key, [key, date, slot, team, name, JSON.stringify(data), new Date(), undefined, undefined]);
  if (slot === '아침' && data.sos === true && !L.me.test && !(old && parse_(old[5]).sos === true)) {
    slack_(config_().SLACK_WEBHOOK, `:sos: ${team} ${name} — ${data.block || data.today || '도움 요청'}`);
  }
  return { ok: true, savedAt: new Date().toISOString() };
}

function saveTeamDay_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const date = String(b.date || '');
  const why = canWrite_(date, L.me);
  if (why) return { ok: false, error: why };
  const key = [date, L.team.team].join('|');
  const had = teamDays_(L.team.team).find(x => x.date === date);
  upsert_(SH.TEAMDAY, key, [key, date, L.team.team, JSON.stringify(clean_(b.data)), L.me.name, new Date(), had ? undefined : L.me.name]);
  return { ok: true, by: L.me.name, firstBy: had ? had.firstBy : L.me.name };
}

function saveDecision_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const d = b.decision || {};
  const date = String(d.date || '');
  const why = canWrite_(date, L.me);
  if (why) return { ok: false, error: why };
  if (!String(d.what || '').trim()) return { ok: false, error: '결정 내용을 적어 주세요.' };
  let id = String(d.id || ''), by = L.me.name;
  if (id) {
    const old = decisions_(L.team.team).find(x => x.id === id);
    if (!old) return { ok: false, error: '우리 팀 결정이 아닙니다.' };
    by = old.by || by;
  } else id = newId_('D');
  const status = ['합의', '보류', '재논의'].indexOf(d.status) >= 0 ? d.status : '합의';
  upsert_(SH.DECISIONS, id, [id, date, L.team.team, String(d.what).slice(0, 1000), String(d.why || '').slice(0, 1000),
    String(d.owner || '').slice(0, 100), status, by, new Date(), by === L.me.name && !d.id ? '' : L.me.name]);
  return { ok: true, id: id, by: by, editedBy: by === L.me.name && !d.id ? '' : L.me.name };
}

/* ---------- 운영진 · 코멘트 ---------- */

function staffData_(b) {
  const s = staffOf_(b);
  if (!s) return { ok: false, error: '운영진 · 강사 계정으로 들어와야 합니다.' };
  const roster = {};
  teams_().forEach(t => { roster[t.team] = members_(t.team); });
  return Object.assign({ ok: true, who: s.name, role: s.admin ? 'admin' : 'staff', roster: roster,
    entries: entries_(null), teamDays: teamDays_(null), decisions: decisions_(null), comments: comments_(null) }, publicInfo_());
}

/** 운영진·강사는 아무 팀에, 학습자는 우리 팀 전체 또는 나에게 온 코멘트 자리에 답글을 씁니다. */
function commenter_(b) {
  const s = staffOf_(b);
  if (s) return { name: s.name, role: s.role, admin: s.admin };
  const L = learner_(b);
  if (L.error) return null;
  return { name: L.me.name, role: '학습자', team: L.team.team, test: !!L.me.test };
}

function commentAdd_(b) {
  const w = commenter_(b);
  if (!w) return { ok: false, error: '다시 로그인해 주세요.', relogin: true };
  const t = teamOf_(String(w.team || b.team));
  if (!t) return { ok: false, error: '팀을 찾지 못했습니다.' };
  const target = String(b.target || TEAM_ALL);
  if (w.role === '학습자' && target !== TEAM_ALL && target !== w.name) return { ok: false, error: '내 기록이나 우리 팀에만 남길 수 있습니다.' };
  if (target !== TEAM_ALL && target !== w.name && members_(t.team).indexOf(target) < 0) return { ok: false, error: '팀 명단에 없는 이름입니다.' };
  const text = String(b.text || '').trim().slice(0, 1500);
  if (!text) return { ok: false, error: '코멘트를 적어 주세요.' };
  const id = newId_('C'), date = String(b.date || today_());
  sheet_(SH.COMMENTS).appendRow([id, date, t.team, target, w.name, text, new Date(), w.role, '']);
  const dest = target === TEAM_ALL ? t.team + ' 전체' : target + '님';
  if (w.test) { /* 테스트 계정은 슬랙 알림을 보내지 않습니다 */ }
  else if (w.role === '학습자') slack_(config_().SLACK_WEBHOOK, `:speech_balloon: ${t.team} ${w.name}님이 ${date} 랩업 코멘트를 남겼어요(${dest}) → ${SITE}/wrapup/#admin`);
  else slack_(t.webhook, `:speech_balloon: ${w.name}님이 ${dest}에게 ${date} 랩업 코멘트를 남겼어요 → ${SITE}/wrapup/`);
  return { ok: true, id: id, by: w.name, role: w.role, at: new Date().toISOString() };
}

function commentEdit_(b) {
  const w = commenter_(b);
  if (!w) return { ok: false, error: '다시 로그인해 주세요.', relogin: true };
  const c = comments_(null).find(x => x.id === String(b.id));
  if (!c) return { ok: false, error: '코멘트를 찾지 못했습니다.' };
  if (c.by !== w.name) return { ok: false, error: '내가 쓴 코멘트만 고칠 수 있습니다.' };
  const text = String(b.text || '').trim().slice(0, 1500);
  if (!text) return { ok: false, error: '코멘트를 적어 주세요.' };
  const row = rowByKey_(SH.COMMENTS, 1, c.id);
  sheet_(SH.COMMENTS).getRange(row, 6).setValue(text);
  sheet_(SH.COMMENTS).getRange(row, 9).setValue(new Date());
  return { ok: true, editedAt: new Date().toISOString() };
}

function commentDelete_(b) {
  const w = commenter_(b);
  if (!w) return { ok: false, error: '다시 로그인해 주세요.', relogin: true };
  const c = comments_(null).find(x => x.id === String(b.id));
  if (!c) return { ok: false, error: '코멘트를 찾지 못했습니다.' };
  if (c.by !== w.name && !w.admin) return { ok: false, error: '내가 쓴 코멘트만 지울 수 있습니다.' };
  deleteByKey_(SH.COMMENTS, 1, c.id);
  return { ok: true };
}

/* ---------- 과정 홈 Admin (자료 · 계정) ---------- */

function hubAdmin_(b) {
  if (!isAdmin_(b)) return { ok: false, error: '강사 계정으로 들어와야 합니다.' };
  return Object.assign(publicInfo_(), { ok: true, materials: materials_(true),
    accounts: accounts_().map(a => ({ name: a.name, role: a.role, team: a.team || '', hasPw: !!a.hash, last: a.last || '', needFirst: a.kind !== 'learner' && !a.hash && !a.first })),
    slack: { all: !!config_().SLACK_WEBHOOK, teams: teams_().filter(t => t.webhook).map(t => t.team) },
    picker: pickerCfg_() });
}
/** 구글 드라이브 고르기 창(Google Picker) 설정. 셋 다 있어야 켜집니다. 비밀 값이 아니라 브라우저에 보내도 됩니다(사이트 주소로 제한). */
function pickerCfg_() {
  const c = config_();
  if (!c.PICKER_CLIENT_ID || !c.PICKER_API_KEY || !c.PICKER_APP_ID) return null;
  return { clientId: c.PICKER_CLIENT_ID, apiKey: c.PICKER_API_KEY, appId: c.PICKER_APP_ID, folder: idFromUrl_(c.MATERIALS_FOLDER_ID) };
}

function resetPw_(b) {
  if (!isAdmin_(b)) return { ok: false, error: '강사 계정으로 들어와야 합니다.' };
  const a = accounts_().find(x => x.name === String(b.name || ''));
  if (!a) return { ok: false, error: '계정을 찾지 못했습니다.' };
  if (a.test) return { ok: false, error: '이 계정의 비밀번호는 시트 설정 탭의 ' + (a.ro ? 'OBS_PW' : 'TEST_PW') + '에서 바꿉니다.' };
  setHash_(a, '');
  if (a.kind !== 'learner') {
    const first = String(b.first || '').trim();
    if (!first) return { ok: false, error: '운영진·강사는 처음 코드를 함께 넣어 주세요.' };
    sheet_(SH.STAFF).getRange(a.row, 4).setValue(first);
  }
  return { ok: true };
}

function materialSave_(b) {
  if (!isAdmin_(b)) return { ok: false, error: '강사 계정으로 들어와야 합니다.' };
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
  if (!isAdmin_(b)) return { ok: false, error: '강사 계정으로 들어와야 합니다.' };
  return deleteByKey_(SH.MATERIALS, 6, b.id) ? { ok: true } : { ok: false, error: '자료를 찾지 못했습니다.' };
}

/* ---------- 과정 홈 Admin: 드라이브 둘러보기 ---------- */
/* 자료 넣기 창에서 학습자 자료 폴더(설정 MATERIALS_FOLDER_ID)를 둘러보고 파일을 고릅니다.
 * 이 기능을 처음 쓰면 Apps Script가 드라이브 권한을 한 번 더 물어봅니다(setup을 실행해 허용). */

function typeOf_(name, mime) {
  if (mime === MimeType.FOLDER) return '폴더';
  if (mime === MimeType.GOOGLE_DOCS) return 'docx';
  if (mime === MimeType.GOOGLE_SHEETS) return 'xlsx';
  if (mime === MimeType.GOOGLE_SLIDES) return 'pptx';
  const ext = String(name || '').split('.').pop().toLowerCase();
  if (ext === 'docx' || ext === 'doc') return 'docx';
  if (['xlsx', 'xls', 'csv'].indexOf(ext) >= 0) return 'xlsx';
  if (['pptx', 'ppt'].indexOf(ext) >= 0) return 'pptx';
  if (ext === 'pdf') return 'pdf';
  return '기타';
}
const titleOf_ = name => String(name || '').replace(/\.(docx?|xlsx?|pptx?|pdf|hwpx?|csv|txt|zip|png|jpe?g)$/i, '');
function shared_(f) {
  try { const a = f.getSharingAccess(); return a === DriveApp.Access.ANYONE_WITH_LINK || a === DriveApp.Access.ANYONE; } catch (e) { return false; }
}
function item_(f, folder) {
  const mime = folder ? MimeType.FOLDER : f.getMimeType(), name = f.getName();
  return { id: f.getId(), name: name, title: titleOf_(name), type: typeOf_(name, mime), url: f.getUrl(), folder: !!folder,
    shared: shared_(f), updated: iso_(f.getLastUpdated()) };
}
function idFromUrl_(u) {
  const m = String(u || '').match(/(?:\/d\/|folders\/|[?&]id=)([-\w]{20,})/);
  return m ? m[1] : (/^[-\w]{20,}$/.test(String(u || '').trim()) ? String(u).trim() : '');
}

function driveList_(b) {
  if (!isAdmin_(b)) return { ok: false, error: '강사 계정으로 들어와야 합니다.' };
  const root = idFromUrl_(config_().MATERIALS_FOLDER_ID);
  if (!root) return { ok: false, error: "설정 탭의 MATERIALS_FOLDER_ID에 학습자 자료 폴더 주소(또는 ID)를 넣어 주세요." };
  const id = idFromUrl_(b.folder) || root;
  let folder;
  try { folder = DriveApp.getFolderById(id); } catch (e) { return { ok: false, error: '폴더를 열지 못했습니다: ' + e }; }
  const folders = [], files = [];
  const fi = folder.getFolders(); while (fi.hasNext() && folders.length < 200) folders.push(item_(fi.next(), true));
  const fl = folder.getFiles(); while (fl.hasNext() && files.length < 300) files.push(item_(fl.next(), false));
  folders.sort((a, c) => a.name.localeCompare(c.name)); files.sort((a, c) => a.name.localeCompare(c.name));
  let parent = '';
  if (id !== root) { const ps = folder.getParents(); if (ps.hasNext()) parent = ps.next().getId(); }
  return { ok: true, folder: { id: id, name: folder.getName(), root: id === root, parent: parent }, folders: folders, files: files };
}

function driveInfo_(b) {
  if (!isAdmin_(b)) return { ok: false, error: '강사 계정으로 들어와야 합니다.' };
  const id = idFromUrl_(b.url);
  if (!id) return { ok: false, error: '드라이브 링크가 아닙니다.' };
  try { return Object.assign({ ok: true }, item_(DriveApp.getFileById(id), false)); }
  catch (e) {
    try { return Object.assign({ ok: true }, item_(DriveApp.getFolderById(id), true)); }
    catch (e2) { return { ok: false, error: '파일을 찾지 못했습니다.' }; }
  }
}

/** 강사가 누른 파일만 '링크가 있는 모든 사용자 · 보기'로 바꿉니다. */
function driveShare_(b) {
  if (!isAdmin_(b)) return { ok: false, error: '강사 계정으로 들어와야 합니다.' };
  const id = idFromUrl_(b.id);
  let f;
  try { f = DriveApp.getFileById(id); } catch (e) { try { f = DriveApp.getFolderById(id); } catch (e2) { return { ok: false, error: '파일을 찾지 못했습니다.' }; } }
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { ok: true, shared: true };
}

/** setup 때 드라이브 권한도 한 번에 받아 두려고 부릅니다. */
function touchDrive_() { try { DriveApp.getRootFolder().getName(); } catch (e) { } }


/* ---------- 과제 제출 (/submit/) ---------- */
/* 학습자가 로그인한 채로 파일(또는 링크)을 올리면 SUBMIT_FOLDER_ID 폴더 › '1팀_홍길동' 폴더에 저장하고 '제출' 탭에 1행을 남깁니다.
 * 파일 이름은 '1221_워크북_홍길동_원래이름.docx'. 파일은 '링크가 있는 사용자 · 보기'로 열어 두지만, 링크는 본인과 운영진·강사에게만 보입니다. */

function submitRoot_() {
  const c = config_();
  let id = idFromUrl_(c.SUBMIT_FOLDER_ID);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { throw new Error('설정 SUBMIT_FOLDER_ID 폴더를 열지 못했습니다: ' + e); } }
  const f = DriveApp.createFolder('배움결 과제 제출');
  const cfg = sheet_(SH.CFG), keys = cfg.getRange(1, 1, cfg.getLastRow(), 1).getValues().map(r => String(r[0]).trim());
  const i = keys.indexOf('SUBMIT_FOLDER_ID');
  if (i >= 0) cfg.getRange(i + 1, 2).setValue(f.getUrl()); else cfg.appendRow(['SUBMIT_FOLDER_ID', f.getUrl(), '과제 제출 폴더']);
  return f;
}
function personFolder_(team, name) {
  const root = submitRoot_(), label = (team ? team + '_' : '') + name;
  const it = root.getFoldersByName(label);
  return it.hasNext() ? it.next() : root.createFolder(label);
}
function subs_(filter) {
  return rows_(SH.SUBMIT).filter(r => r[0] && String(r[9]) !== '지움' && (!filter || filter(r))).map(r => ({
    id: String(r[0]), date: ymd_(r[1]), team: String(r[2]), name: String(r[3]), kind: String(r[4]), file: String(r[5] || ''),
    url: String(r[6] || ''), kb: Number(r[7] || 0), at: iso_(r[8]), note: String(r[10] || '')
  }));
}
const safeName_ = s => String(s || '').replace(/[\\/:*?"<>|#%\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

/** 학습자: 내 제출(링크 포함) + 우리 팀 제출 현황(링크 없이) */
function subsData_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const team = L.team.team, me = L.me.name;
  const all = subs_(r => String(r[2]) === team);
  return Object.assign({ ok: true, me: me, team: team, client: L.team.client, members: members_(team), kinds: SUBMIT_KINDS,
    maxMb: maxMb_(), mine: all.filter(x => x.name === me),
    teamSubs: all.filter(x => x.name !== me).map(x => ({ id: x.id, date: x.date, name: x.name, kind: x.kind, at: x.at })) },
    publicInfo_(testDay_(L.me, b)));
}
function maxMb_() { return Math.min(25, Math.max(1, Number(config_().SUBMIT_MAX_MB) || 20)); }

function submit_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const date = String(b.date || ''), why = canWrite_(date, L.me);
  if (why) return { ok: false, error: why };
  const kind = SUBMIT_KINDS.indexOf(String(b.kind)) >= 0 ? String(b.kind) : '';
  if (!kind) return { ok: false, error: '제출 종류를 골라 주세요.' };
  const team = L.team.team, me = L.me.name, note = String(b.note || '').slice(0, 300);
  let fileName = '', url = '', kb = 0, fid = '';
  if (b.file && b.file.data) {
    const raw = String(b.file.data), bytes = Math.floor(raw.length * 3 / 4);
    if (bytes > maxMb_() * 1048576) return { ok: false, error: `파일이 ${maxMb_()}MB보다 큽니다. 드라이브에 올리고 링크로 내 주세요.` };
    const orig = safeName_(b.file.name) || 'file';
    const name = [date.slice(5).replace('-', ''), safeName_(kind.replace(/\(.*\)/, '')), me, orig].join('_');
    const blob = Utilities.newBlob(Utilities.base64Decode(raw), String(b.file.type || 'application/octet-stream'), name);
    /* 폴더 만들기만 줄을 서고(같은 이름 폴더가 둘 생기지 않게), 파일 올리기는 동시에 합니다 */
    const f = withLock_(() => personFolder_(team, me)).createFile(blob);
    try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
    fileName = name; url = f.getUrl(); kb = Math.round(bytes / 1024); fid = f.getId();
  } else {
    url = String(b.url || '').trim();
    if (!/^https:\/\//.test(url)) return { ok: false, error: '파일을 고르거나 https:// 로 시작하는 링크를 넣어 주세요.' };
    fileName = '(링크)';
  }
  const id = newId_('S') + Utilities.getUuid().slice(0, 4);   // 동시에 여러 명이 내도 번호가 겹치지 않게
  sheet_(SH.SUBMIT).appendRow([id, date, team, me, kind, fileName, url, kb, new Date(), '제출', note, fid]);
  return { ok: true, sub: { id: id, date: date, team: team, name: me, kind: kind, file: fileName, url: url, kb: kb, at: new Date().toISOString(), note: note } };
}

/** 내 제출 지우기(그날 쓸 수 있는 동안만). 파일은 휴지통으로, 행은 '지움'으로 남깁니다. */
function subDelete_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const row = rowByKey_(SH.SUBMIT, 1, b.id);
  if (!row) return { ok: false, error: '제출을 찾지 못했습니다.' };
  const v = sheet_(SH.SUBMIT).getRange(row, 1, 1, 12).getValues()[0];
  if (String(v[3]).trim() !== L.me.name) return { ok: false, error: '내가 낸 것만 지울 수 있습니다.' };
  const why = canWrite_(ymd_(v[1]), L.me) || (!L.me.test && ymd_(v[1]) !== today_() ? 'old' : '');
  if (why) return { ok: false, error: '지난 날짜의 제출은 지울 수 없습니다. 새로 내면 최신 것이 맨 위에 옵니다.' };
  if (v[11]) { try { DriveApp.getFileById(String(v[11])).setTrashed(true); } catch (e) { } }
  sheet_(SH.SUBMIT).getRange(row, 10).setValue('지움');
  return { ok: true };
}

/** 운영진·강사: 전체 제출 현황(링크 포함) */
function subsAll_(b) {
  const s = staffOf_(b);
  if (!s) return { ok: false, error: '운영진 · 강사 계정으로 들어와야 합니다.' };
  const roster = {};
  teams_().forEach(t => { roster[t.team] = members_(t.team); });
  let folder = '';
  try { folder = submitRoot_().getUrl(); } catch (e) { }
  return Object.assign({ ok: true, who: s.name, roster: roster, kinds: SUBMIT_KINDS, subs: subs_(), folder: folder }, publicInfo_());
}


/* ---------- 22일 성장 자기진단 (/growth/) ---------- */

function growthRows_() {
  return rows_(SH.GROWTH).filter(r => r[0]).map(r => {
    let sc = []; try { sc = JSON.parse(r[4] || '[]'); } catch (e) { sc = []; }
    return { round: String(r[1]), team: String(r[2]), name: String(r[3]), scores: sc, best: String(r[5] || ''), evidence: String(r[6] || ''),
      note: String(r[7] || ''), savedAt: iso_(r[8]) };
  });
}
/** 회차 상태: open(지금 쓸 수 있음) · locked(다음 회차가 열려 잠김) · future(아직) */
function growthState_(day) {
  return GROWTH_ROUNDS.map((g, i) => {
    const next = GROWTH_ROUNDS[i + 1];
    const st = day < g.date ? 'future' : (next && day >= next.date ? 'locked' : 'open');
    return Object.assign({}, g, { state: st });
  });
}
function growthDay_(a, b) { return testDay_(a, b) || today_(); }
function avg_(list) {
  const out = [];
  for (let i = 0; i < GROWTH_N; i++) {
    const v = list.map(x => Number(x.scores[i])).filter(n => n >= 1 && n <= 5);
    out.push(v.length ? Math.round(v.reduce((s, n) => s + n, 0) / v.length * 100) / 100 : null);
  }
  return out;
}
function growth_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const day = growthDay_(L.me, b), all = growthRows_();
  const mine = all.filter(x => x.name === L.me.name);
  const avg = {};
  GROWTH_ROUNDS.forEach(g => {
    const r = all.filter(x => x.round === g.id);
    avg[g.id] = { team: avg_(r.filter(x => x.team === L.team.team)), all: avg_(r), n: r.length, teamN: r.filter(x => x.team === L.team.team).length };
  });
  return { ok: true, me: L.me.name, team: L.team.team, today: day, rounds: growthState_(day), mine: mine, avg: avg };
}
function growthSave_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  if (config_().OPEN === 'N' && !L.me.test) return { ok: false, error: '지금은 저장을 받지 않습니다.' };
  const g = growthState_(growthDay_(L.me, b)).find(x => x.id === b.round);
  if (!g) return { ok: false, error: '없는 회차입니다.' };
  if (g.state === 'future') return { ok: false, error: g.label + ' 진단은 아직 열리지 않았습니다.' };
  if (g.state === 'locked' && !L.me.test) return { ok: false, error: g.label + ' 진단은 다음 회차가 열려 잠겼습니다.' };
  const sc = (Array.isArray(b.scores) ? b.scores : []).slice(0, GROWTH_N).map(n => { n = Number(n); return n >= 1 && n <= 5 ? Math.round(n) : null; });
  while (sc.length < GROWTH_N) sc.push(null);
  if (sc.some(n => n === null)) return { ok: false, error: '12문항을 모두 골라 주세요.' };
  const sh = sheet_(SH.GROWTH);
  if (sh.getLastRow() === 0) { sh.appendRow(H.GROWTH); sh.getRange(1, 1, 1, H.GROWTH.length).setFontWeight('bold'); sh.setFrozenRows(1); }
  const key = L.me.name + '|' + g.id, now = new Date();
  const old = upsert_(SH.GROWTH, key, [key, g.id, L.team.team, L.me.name, JSON.stringify(sc),
    String(b.best || '').slice(0, 10), String(b.evidence || '').slice(0, 500), String(b.note || '').slice(0, 500), now, undefined]);
  if (!old) { const r = rowByKey_(SH.GROWTH, 1, key); if (r) sheet_(SH.GROWTH).getRange(r, 10).setValue(now); }
  return { ok: true, round: g.id, savedAt: now.toISOString() };
}
function growthAll_(b) {
  const s = staffOf_(b);
  if (!s) return { ok: false, error: '운영진 · 강사 계정으로 들어와야 합니다.' };
  const roster = {};
  teams_().forEach(t => { roster[t.team] = members_(t.team); });
  return { ok: true, who: s.name, roster: roster, rounds: growthState_(today_()), rows: growthRows_() };
}

/* ---------- 주차별 상호평가 (/peer/) ---------- */
/* 학습자: 자기 설문만 보고 씁니다. 팀원 점수는 합 100. 운영진이 공개한 '강점'만 받은 사람에게 이름 없이 보입니다.
 * 운영진·강사: 전체 원자료 + 강점 검토(고쳐 쓰기 · 공개). 계산(지수 · 편차 · 이상 신호)은 화면에서 합니다. */

const kst_ = (d, t) => new Date(d + 'T' + t + ':00+09:00').getTime();
const md_ = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
function peerRounds_() {
  const c = config_();
  let list = String(c.PEER_DATES || '').split(/[,\s]+/).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (!list.length) list = PEER_DEFAULT.slice();
  list.sort();
  const tm = /^\d{1,2}:\d{2}$/.test(c.PEER_OPEN_TIME || '') ? ('0' + c.PEER_OPEN_TIME).slice(-5) : '17:50';
  const days = days_().map(d => d.date).sort(), lastDay = days[days.length - 1] || list[list.length - 1];
  return list.map((d, i) => {
    const prev = list[i - 1], from = days.find(x => (!prev || x > prev) && x <= d) || d, next = days.find(x => x > d), nx = list[i + 1];
    return { id: 'W' + (i + 1), date: d, from: from, label: (i + 1) + '주차 · ' + (from === d ? md_(d) : md_(from) + '~' + md_(d)),
      open: kst_(d, tm), due: next ? kst_(next, '09:00') : kst_(d, '23:59'), lock: nx ? kst_(nx, tm) : kst_(lastDay > d ? lastDay : d, '23:59') };
  });
}
/** 테스트 계정이 날짜를 고르면 그날 23:00으로 봅니다 */
function peerNow_(a, b) { const td = testDay_(a, b); return td ? kst_(td, '23:00') : Date.now(); }
function peerState_(now) {
  return peerRounds_().map(g => Object.assign({}, g, { state: now < g.open ? 'future' : now < g.lock ? (now > g.due ? 'late' : 'open') : 'locked',
    open: new Date(g.open).toISOString(), due: new Date(g.due).toISOString(), lock: new Date(g.lock).toISOString() }));
}
function peerSubs_() {
  return rows_(SH.PEER).filter(r => r[0]).map(r => ({ key: String(r[0]), round: String(r[1]), team: String(r[2]), name: String(r[3]),
    team5: Number(r[4]) || null, good: String(r[5] || ''), bad: String(r[6] || ''), toStaff: String(r[7] || ''), hard: String(r[8] || ''),
    meet: String(r[9]) === 'Y', savedAt: iso_(r[10]), firstAt: iso_(r[11]), late: String(r[12]) === 'Y' }));
}
function peerGives_() {
  return rows_(SH.PEERG).filter(r => r[0]).map(r => ({ key: String(r[0]), round: String(r[1]), team: String(r[2]), from: String(r[3]), to: String(r[4]),
    score: Number(r[5]) || 0, good: String(r[6] || ''), wish: String(r[7] || ''), pubText: String(r[8] || ''), pub: String(r[9]) === 'Y',
    by: String(r[10] || ''), at: iso_(r[11]) }));
}
function peerHead_(name, h) {
  const sh = sheet_(name);
  if (sh.getLastRow() === 0) { sh.getRange('A:C').setNumberFormat('@'); sh.appendRow(h); sh.getRange(1, 1, 1, h.length).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function peer_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const me = L.me.name, team = L.team.team;
  const gives = peerGives_();
  /* 받은 강점: 운영진이 공개한 것만, 준 사람 없이 */
  const received = gives.filter(x => x.to === me && x.pub).map(x => ({ round: x.round, text: x.pubText || x.good }))
    .sort((a, b) => a.round < b.round ? -1 : a.round > b.round ? 1 : Math.random() - 0.5);
  return { ok: true, me: me, team: team, mates: members_(team).filter(n => n !== me), rounds: peerState_(peerNow_(L.me, b)),
    mine: peerSubs_().filter(x => x.name === me).map(x => { delete x.key; return x; }),
    given: gives.filter(x => x.from === me).map(x => ({ round: x.round, to: x.to, score: x.score, good: x.good, wish: x.wish })),
    received: received };
}
function peerSave_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  if (config_().OPEN === 'N' && !L.me.test) return { ok: false, error: '지금은 저장을 받지 않습니다.' };
  const now = peerNow_(L.me, b), g = peerState_(now).find(x => x.id === b.round);
  if (!g) return { ok: false, error: '없는 주차입니다.' };
  if (g.state === 'future') return { ok: false, error: g.label + ' 상호평가는 ' + md_(g.date) + ' 저녁 랩업이 끝나면 열립니다.' };
  if (g.state === 'locked' && !L.me.test) return { ok: false, error: g.label + ' 상호평가는 다음 주차가 열려 닫혔습니다.' };
  const me = L.me.name, team = L.team.team, cut = (v, n) => String(v || '').trim().slice(0, n);
  const t5 = Math.round(Number(b.team5));
  if (!(t5 >= 1 && t5 <= 5)) return { ok: false, error: '1번(팀 진행)을 1~5 중에서 골라 주세요.' };
  const good = cut(b.good, 600), bad = cut(b.bad, 600);
  if (!good || !bad) return { ok: false, error: '2번 · 3번을 써 주세요. 한 문장이면 됩니다.' };
  const mates = members_(team).filter(n => n !== me), list = Array.isArray(b.gives) ? b.gives : [];
  const gv = mates.map(n => { const x = list.find(y => y && y.name === n) || {}; return { name: n, score: Number(x.score), good: cut(x.good, 600), wish: cut(x.wish, 600) }; });
  if (gv.some(x => !(x.score >= 0 && x.score <= 100 && Math.round(x.score) === x.score))) return { ok: false, error: '팀원 점수는 0~100 사이 정수로 써 주세요.' };
  if (mates.length && gv.reduce((s, x) => s + x.score, 0) !== 100) return { ok: false, error: '팀원 점수의 합이 100이 되어야 합니다.' };
  const empty = gv.filter(x => !x.good).map(x => x.name);
  if (empty.length) return { ok: false, error: empty.join(', ') + ' 님의 고마웠던 점·강점을 써 주세요.' };
  const hard = cut(b.hard, 1000), meet = b.meet ? 'Y' : '', nowD = new Date();
  peerHead_(SH.PEER, H.PEER); peerHead_(SH.PEERG, H.PEERG);
  const key = me + '|' + g.id, before = peerSubs_().find(x => x.key === key);
  upsert_(SH.PEER, key, [key, g.id, team, me, t5, good, bad, cut(b.toStaff, 1000), hard, meet, nowD,
    before ? undefined : nowD, before ? undefined : (g.state === 'late' ? 'Y' : '')]);
  const old = {}; peerGives_().forEach(x => { old[x.key] = x; });
  gv.forEach(x => {
    const k = g.id + '|' + me + '|' + x.name, o = old[k], changed = !o || o.good !== x.good;
    upsert_(SH.PEERG, k, [k, g.id, team, me, x.name, x.score, x.good, x.wish,
      changed ? '' : undefined, changed ? '' : undefined, changed ? '' : undefined, changed ? '' : undefined]);
  });
  /* 운영진만 볼 내용이 새로 들어오면 운영 슬랙에 알립니다(내용 · 이름은 보내지 않음) */
  if (!L.me.test && ((hard && (!before || before.hard !== hard)) || (meet && !(before && before.meet))))
    slack_(config_().SLACK_WEBHOOK, ':lock: ' + team + ' 상호평가(' + g.label + ')에 운영진만 볼 내용' + (meet ? ' · 면담 요청' : '') + '이 들어왔어요 → ' + SITE + '/peer/');
  return { ok: true, round: g.id, savedAt: nowD.toISOString() };
}
function peerAll_(b) {
  const s = staffOf_(b);
  if (!s) return { ok: false, error: '운영진 · 강사 계정으로 들어와야 합니다.' };
  const roster = {};
  teams_().forEach(t => { roster[t.team] = members_(t.team); });
  return { ok: true, who: s.name, roster: roster, rounds: peerState_(Date.now()), subs: peerSubs_(), gives: peerGives_() };
}
/** 강점 검토: items = [{ key, text, pub }] → 공개본 · 공개 · 검토한 사람 */
function peerReview_(b) {
  const s = staffOf_(b);
  if (!s) return { ok: false, error: '운영진 · 강사 계정으로 들어와야 합니다.' };
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 300);
  const sh = sheet_(SH.PEERG);
  if (sh.getLastRow() < 2 || !items.length) return { ok: true, n: 0 };
  const keys = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
  const now = new Date();
  let n = 0;
  items.forEach(it => {
    const i = keys.indexOf(String(it.key || ''));
    if (i < 0) return;
    sh.getRange(i + 2, 9, 1, 4).setValues([[String(it.text || '').trim().slice(0, 600), it.pub ? 'Y' : '', s.name, now]]);
    n++;
  });
  return { ok: true, n: n, at: now.toISOString() };
}

/* ---------- 배움결 메일함 (/mail/) ---------- */
/* 메일 1통 = '메일' 탭 1행. 받는 사람 = 전체 · 1팀 · 이름(쉼표로 여러 개). 날짜 + 시각이 되기 전에는 학습자에게 안 보입니다.
 * 학습자가 메일을 열면 '메일읽음' 탭에 처음 연 시각이 남습니다. 메일을 쓰고 고치는 것은 강사, 열람 현황은 운영진·강사. */

function mailHead_() {
  [[SH.MAIL, H.MAIL], [SH.MAILREAD, H.MAILREAD]].forEach(([n, h]) => {
    const s = sheet_(n);
    if (s.getLastRow() === 0) { s.getRange('A:C').setNumberFormat('@'); s.appendRow(h); s.getRange(1, 1, 1, h.length).setFontWeight('bold'); s.setFrozenRows(1); }
    else s.getRange(1, 1, 1, h.length).setValues([h]);
  });
  const s = sheet_(SH.MAIL);
  if (s.getLastRow() === 1 && DEFAULT_MAILS.length) {
    const now = new Date();
    s.getRange(2, 1, DEFAULT_MAILS.length, H.MAIL.length).setValues(DEFAULT_MAILS.map(r => r.concat([now])));
    s.setColumnWidth(9, 420); s.getRange('I:I').setWrap(true);
  }
}
function hm_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'HH:mm');
  const m = String(v || '').trim().match(/^(\d{1,2}):(\d{2})/);
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '08:40';
}
function mails_() {
  return rows_(SH.MAIL).filter(r => r[0] && r[7]).map(r => ({
    id: String(r[0]).trim(), date: ymd_(r[1]), time: hm_(r[2]), to: String(r[3] || '').trim(), from: String(r[4] || ''), fromAddr: String(r[5] || ''),
    cc: String(r[6] || ''), subject: String(r[7] || ''), body: String(r[8] || ''), files: mailFiles_(r[9]), note: String(r[10] || ''), at: kst_(ymd_(r[1]), hm_(r[2]))
  }));
}
/** 첨부 칸: 줄마다 "제목 | https://..." (제목 없이 링크만 써도 됩니다) */
function mailFiles_(v) {
  return String(v || '').split(/\n/).map(x => x.trim()).filter(Boolean).map(x => {
    const i = x.lastIndexOf('|'), title = i > 0 ? x.slice(0, i).trim() : '', url = (i > 0 ? x.slice(i + 1) : x).trim();
    return /^https:\/\//.test(url) ? { title: title || '첨부 파일', url: url } : null;
  }).filter(Boolean);
}
/** 이 사람에게 가는 메일인가: 받는 사람 칸의 '전체' · 팀 이름 · 이름(동명이인 표기 무시) 중 하나 */
function mailFor_(m, name, team) {
  return m.to.split(/[,，;\n]/).map(x => x.trim()).filter(Boolean).some(x => x === '전체' || x === team || x.replace(/\s+/g, '') === name.replace(/\s+/g, ''));
}
function mailReads_() {
  return rows_(SH.MAILREAD).filter(r => r[0]).map(r => ({ key: String(r[0]), id: String(r[1]), name: String(r[2]), team: String(r[3]), at: iso_(r[4]) }));
}
function mailNow_(a, b) { const td = testDay_(a, b); return td ? kst_(td, '23:59') : Date.now(); }

/** 메일함에서 쓰는 이름. 테스트 계정이 학습자를 골랐으면 그 사람으로 보되, 읽음 표시는 '테스트>이름'으로 따로 남깁니다. */
function mailMe_(a) { return a.test && a.as ? { name: a.as, reader: a.name + '>' + a.as, test: !a.ro } : { name: a.name, reader: a.name, test: !!a.test && !a.ro }; }
function mail_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const w = mailMe_(L.me), now = mailNow_(L.me, b), me = w.name, team = L.team.team;
  const read = {}; mailReads_().filter(x => x.name === w.reader).forEach(x => { read[x.id] = x.at; });
  const list = mails_().filter(m => m.at <= now && mailFor_(m, me, team)).sort((x, y) => y.at - x.at)
    .map(m => ({ id: m.id, date: m.date, time: m.time, to: m.to, from: m.from, fromAddr: m.fromAddr, cc: m.cc, subject: m.subject, body: m.body, files: m.files, read: read[m.id] || '' }));
  const next = mails_().filter(m => m.at > now && mailFor_(m, me, team)).sort((x, y) => x.at - y.at)[0];
  return Object.assign({ ok: true, me: me, team: team, client: L.team.client, mails: list, next: next ? next.date + ' ' + next.time : '' }, mailxForLearner_(me, team, read, w.test));
}
function mailRead_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const id = String(b.id || ''), w = mailMe_(L.me);
  if (/^X/.test(id)) {
    const x = mailxForLearner_(w.name, L.team.team, null, w.test);
    if (!x.inboxX.concat(x.roleBox).some(m => m.id === id)) return { ok: false, error: '없는 메일입니다.' };
  } else {
    const m = mails_().find(x => x.id === id);
    if (!m || !mailFor_(m, w.name, L.team.team) || m.at > mailNow_(L.me, b)) return { ok: false, error: '없는 메일입니다.' };
  }
  const key = id + '|' + w.reader;
  if (rowByKey_(SH.MAILREAD, 1, key)) return { ok: true, id: id };
  mailHead_();
  sheet_(SH.MAILREAD).appendRow([key, id, w.reader, L.team.team, new Date()]);
  return { ok: true, id: id, first: true };
}
function mailAll_(b) {
  const s = staffOf_(b);
  if (!s) return { ok: false, error: '운영진 · 강사 계정으로 들어와야 합니다.' };
  const roster = {};
  teams_().forEach(t => { roster[t.team] = members_(t.team); });
  const days = days_().map(d => ({ date: d.date, title: d.title }));
  return { ok: true, who: s.name, admin: s.admin, roster: roster, days: days, now: Date.now(),
    mails: mails_().sort((x, y) => x.at - y.at), reads: mailReads_().map(x => ({ id: x.id, name: x.name, at: x.at })),
    roles: roles_(), mailx: (function () { const map = {}; roles_().forEach(r => { map[r.code] = r; }); return mailxRows_().map(x => Object.assign(mailxView_(x, map, null), { writer: x.fromName }, x.kind === '보냄' && x.toRole && !x.fromRole ? { ccOpts: replyCc_(roles_(), x) } : {})); })() };
}
function mailSave_(b) {
  const s = staffOf_(b);
  if (!s || !s.admin) return { ok: false, error: '메일은 강사 계정으로 씁니다.' };
  const m = b.mail || {}, date = ymd_(m.date), time = hm_(m.time);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: '날짜를 골라 주세요.' };
  if (!String(m.to || '').trim()) return { ok: false, error: '받는 사람을 골라 주세요.' };
  if (!String(m.subject || '').trim()) return { ok: false, error: '제목을 넣어 주세요.' };
  mailHead_();
  const id = String(m.id || '').trim() || newId_('M');
  const row = [id, date, time, String(m.to).trim().slice(0, 500), String(m.from || '').slice(0, 60), String(m.fromAddr || '').slice(0, 120),
    String(m.cc || '').slice(0, 300), String(m.subject).trim().slice(0, 200), String(m.body || '').slice(0, 20000), String(m.files || '').slice(0, 3000),
    String(m.note || '').slice(0, 500), new Date()];
  const r = rowByKey_(SH.MAIL, 1, id);
  if (r) sheet_(SH.MAIL).getRange(r, 1, 1, row.length).setValues([row]); else sheet_(SH.MAIL).appendRow(row);
  return { ok: true, id: id };
}
function mailDelete_(b) {
  const s = staffOf_(b);
  if (!s || !s.admin) return { ok: false, error: '메일은 강사 계정으로 지웁니다.' };
  const r = rowByKey_(SH.MAIL, 1, String(b.id || ''));
  if (!r) return { ok: false, error: '없는 메일입니다.' };
  sheet_(SH.MAIL).deleteRow(r);
  return { ok: true };
}

/* ---------- 메일 보내기 · 고객사 역할 답장 (일반용: D3 안내문 고객 검토, 고객사 질문·보고 등 언제든) ---------- */
/* 학습자는 자기 팀 고객사 인물(역할) 4명에게 메일을 보냅니다. 그 역할 카드를 가진 학습자('역할' 탭 H열)의 '역할 메일함'에 도착하고,
 * 그 학습자가 그 인물로 답장합니다. 검토 요청이면 판정 · 이유 · 바꾸고 싶은 문장을 붙이고, 아니면 일반 답장만 씁니다.
 * 다른 과정·차수에서 쓸 때는 '역할' 탭의 인물·위탁 팀·카드 가진 학습자만 바꾸면 됩니다. 맡은 학습자가 비었거나 결석이면 강사 화면에서 대신 답합니다.
 * 거꾸로 역할 카드를 가진 학습자는 그 인물로 위탁 팀 전체나 담당자 한 사람에게 먼저 메일을 보낼 수 있고, 위탁 팀 안에서 팀원끼리도 보냅니다.
 *   이런 메일은 종류 '보냄', 받는 역할은 빈칸, 받는 학습자 칸에 팀 이름(팀 전체) 또는 학습자 이름이 들어갑니다. 고객사가 보냈으면 보낸 역할도 있습니다.
 * 고객사 인물끼리(예: 선정위원회 품의서)도 보냅니다. 보낸 역할이 있고, 받는 역할이 있거나 받는 학습자 칸이 고객사 이름(전체)입니다. 위탁 팀에는 안 보입니다.
 * 받을 인물 추천 = 자리 하나 밀기: 내가 가진 역할 카드 번호가 k면 내 고객사의 k+1번 인물(4번 다음은 1번). */

function rolesHead_() {
  [[SH.ROLES, H.ROLES], [SH.MAILX, H.MAILX]].forEach(([n, h]) => {
    const s = sheet_(n);
    if (s.getLastRow() === 0) { s.getRange('A:C').setNumberFormat('@'); s.appendRow(h); s.getRange(1, 1, 1, h.length).setFontWeight('bold'); s.setFrozenRows(1); }
    else s.getRange(1, 1, 1, h.length).setValues([h]);
  });
  const s = sheet_(SH.ROLES);
  if (s.getLastRow() === 1) s.getRange(2, 1, DEFAULT_ROLES.length, 7).setValues(DEFAULT_ROLES);
}
function roles_() {
  return rows_(SH.ROLES).filter(r => r[0] && r[1]).map(r => ({ code: String(r[0]).trim(), person: String(r[1]).trim(), title: String(r[2] || '').trim(),
    client: String(r[3] || '').trim(), team: String(r[4] || '').trim(), holdTeam: String(r[5] || '').trim(), addr: String(r[6] || '').trim(), holder: String(r[7] || '').trim() }));
}
const sameName_ = (a, b) => String(a || '').replace(/\s+/g, '') === String(b || '').replace(/\s+/g, '') && !!String(a || '').trim();
const roleNo_ = code => Number(String(code).split('-')[1]) || 0;
/** 내 팀 고객사 인물들과 추천 받는 사람(자리 하나 밀기) */
function clientRoles_(all, me, team) {
  const mine = all.filter(r => r.team === team).sort((x, y) => roleNo_(x.code) - roleNo_(y.code));
  const held = all.find(r => sameName_(r.holder, me));
  const k = held ? roleNo_(held.code) : 1, n = mine.length || 4;
  const want = (k % n) + 1, sug = mine.find(r => roleNo_(r.code) === want) || mine[0];
  return { list: mine.map(r => ({ code: r.code, person: r.person, title: r.title, client: r.client, addr: r.addr })), suggest: sug ? sug.code : '', toMates: true,
    mates: members_(team).filter(n => !sameName_(n, me)) };
}
/** 고객사 인물이 먼저 보낼 때: 받을 위탁 팀과 그 팀 학습자, 참조로 고를 같은 고객사 인물 */
function agency_(all, role) {
  return { team: role.team, inner: role.client, mates: role.team ? members_(role.team) : [],
    roles: all.filter(r => r.team === role.team && r.code !== role.code).sort((p, q) => roleNo_(p.code) - roleNo_(q.code)).map(r => ({ code: r.code, person: r.person, title: r.title })) };
}
/** 위탁사 학습자에게 온 메일인가: 팀 전체 앞이면 쓴 사람만 빼고 그 팀 모두 */
function toAgency_(x, me, team) {
  return x.kind === '보냄' && !x.toRole && (sameName_(x.toName, me) || (!!x.toName && x.toName === x.team && x.team === team && !sameName_(x.fromName, me)));
}
/** 같은 고객사 전체에게 온 메일인가(쓴 인물은 뺌) */
function toInner_(x, role, map) {
  const fr = map[x.fromRole];
  return x.kind === '보냄' && !!fr && !x.toRole && fr.code !== role.code && fr.team === role.team && !!x.toName && x.toName === fr.client;
}
/** 답장에서 고를 수 있는 참조: 그 고객사의 다른 인물과, 메일을 보낸 위탁 팀 학습자(보낸 사람은 받는 사람이라 뺌) */
function replyCc_(all, x) {
  return { roles: all.filter(r => r.team === x.team && r.code !== x.toRole).sort((p, q) => roleNo_(p.code) - roleNo_(q.code)).map(r => ({ code: r.code, person: r.person, title: r.title })),
    mates: members_(x.team).filter(n => !sameName_(n, x.fromName)) };
}
function mailxRows_() {
  return rows_(SH.MAILX).filter(r => r[0]).map(r => ({ id: String(r[0]), thread: String(r[1] || r[0]), at: iso_(r[2]), kind: String(r[3]),
    fromName: String(r[4] || ''), fromRole: String(r[5] || ''), toName: String(r[6] || ''), toRole: String(r[7] || ''), subject: String(r[8] || ''),
    body: String(r[9] || ''), verdict: String(r[10] || ''), reason: String(r[11] || ''), change: String(r[12] || ''), files: mailFiles_(r[13]), team: String(r[14] || ''), test: String(r[15] || '') === 'Y',
    cc: String(r[16] || '').split(',').map(x => x.trim()).filter(Boolean) }));
}
/** 화면에 보낼 모양: 역할이 보낸 것이면 인물 이름·주소, 학습자가 보낸 것이면 학습자 이름 */
function mailxView_(x, roleMap, read) {
  const fr = roleMap[x.fromRole], tr = roleMap[x.toRole];
  const ts = Utilities.formatDate(new Date(x.at), TZ, 'yyyy-MM-dd HH:mm');
  return { id: x.id, thread: x.thread, kind: x.kind, x: true, date: ts.slice(0, 10), time: ts.slice(11), at: x.at,
    from: fr ? fr.person + ' ' + fr.title : x.fromName, fromAddr: fr ? fr.addr : '㈜배움결 과정개발팀', fromRole: x.fromRole, fromClient: fr ? fr.client : '',
    to: tr ? tr.person + ' ' + tr.title + ' <' + tr.addr + '>' : x.toName, toName: x.toName, toRole: x.toRole, toClient: tr ? tr.client : '',
    subject: x.subject, body: x.body, verdict: x.verdict, reason: x.reason, change: x.change, files: x.files, team: x.team, test: x.test, ccList: x.cc,
    cc: x.cc.map(c => roleMap[c] ? roleMap[c].person + ' ' + roleMap[c].title + '(' + roleMap[c].client + ')' : c).join(', '), read: read ? (read[x.id] || '') : '' };
}
const VERDICTS = ['보낼 수 있다', '고쳐서 보내자', '못 보낸다'];

/** 시험 메일은 테스트 계정(test)에게만 보입니다. 진짜 학습자의 메일함에는 나오지 않습니다. */
function mailxForLearner_(me, team, read, test) {
  const all = roles_(), map = {}; all.forEach(r => { map[r.code] = r; });
  const rows = mailxRows_().filter(x => test || !x.test);
  const myRoles = all.filter(r => sameName_(r.holder, me)).map(r => r.code);
  const v = x => mailxView_(x, map, read);
  const replied = {}; rows.filter(x => x.kind === '답장').forEach(x => { replied[x.thread] = (replied[x.thread] || []).concat([v(x)]); });
  /* 참조로 받은 메일은 cced: true. 역할 메일함은 box = 어느 인물의 메일함인지 */
  const ccMe = x => x.cc.some(c => !map[c] && sameName_(c, me)) && !toAgency_(x, me, team) && !sameName_(x.toName, me) && !sameName_(x.fromName, me);
  return {
    inboxX: rows.filter(x => (x.kind === '답장' && sameName_(x.toName, me)) || toAgency_(x, me, team) || ccMe(x)).map(x => Object.assign(v(x), { cced: ccMe(x) })),
    sent: rows.filter(x => sameName_(x.fromName, me)).map(v),
    roleBox: [].concat.apply([], myRoles.map(c => rows.filter(x => (x.kind === '보냄' && x.toRole === c) || toInner_(x, map[c], map) || (x.cc.indexOf(c) >= 0 && x.fromRole !== c))
      .map(x => x.kind === '보냄' && x.fromRole && (x.toRole === c || toInner_(x, map[c], map)) ? Object.assign(v(x), { box: c, replies: [] })
        : x.kind === '보냄' && x.toRole === c ? Object.assign(v(x), { box: c, replies: (replied[x.thread] || []).filter(y => sameName_(y.toName, x.fromName)), ccOpts: replyCc_(all, x) }) : Object.assign(v(x), { box: c, cced: true, replies: [] })))),
    myRoles: myRoles.map(c => ({ code: c, person: map[c].person, title: map[c].title, client: map[c].client, addr: map[c].addr, agency: agency_(all, map[c]) })),
    clientRoles: clientRoles_(all, me, team)
  };
}
/* ---------- 메일 본문 이미지 ---------- */
/* 본문에는 [[이미지:파일ID]]만 남고, 그림은 제출 폴더 안 '메일 이미지' 폴더에 비공개로 둡니다(링크 공유 안 함).
 * 보여 줄 때는 이 폴더에 있는 파일만, 로그인한 사람에게만 보냅니다. */
const IMG_MAX_BYTES = 3 * 1048576;
function mailImgFolder_(make) {
  const p = PropertiesService.getScriptProperties(), get = () => {
    const id = p.getProperty('MAIL_IMG_FOLDER');
    if (!id) return null;
    try { const f = DriveApp.getFolderById(id); return f.isTrashed() ? null : f; } catch (e) { return null; }
  };
  return get() || (make ? withLock_(() => {
    const f = get() || submitRoot_().createFolder('메일 이미지');
    p.setProperty('MAIL_IMG_FOLDER', f.getId());
    return f;
  }) : null);
}
/** 메일 이미지 폴더에 있는 파일만 돌려줍니다. 다른 드라이브 파일의 ID가 와도 열지 않습니다. */
function mailImgFile_(id, folder) {
  if (!folder || !/^[\w-]{10,80}$/.test(String(id))) return null;
  try {
    const f = DriveApp.getFileById(String(id)), ps = f.getParents();
    while (ps.hasNext()) if (ps.next().getId() === folder.getId()) return f.isTrashed() ? null : f;
  } catch (e) { }
  return null;
}
function mailImgAdd_(b) {
  const a = who_(b.token);
  if (!a) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
  const m = String(b.data || '').match(/^data:image\/(png|jpeg);base64,([\w+\/=]+)$/);
  if (!m) return { ok: false, error: 'PNG나 JPG 이미지만 넣을 수 있습니다.' };
  if (m[2].length * 3 / 4 > IMG_MAX_BYTES) return { ok: false, error: '이미지가 3MB보다 큽니다. 잘라서 넣어 주세요.' };
  const name = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd_HHmmss') + '_' + safeName_(a.name) + (m[1] === 'png' ? '.png' : '.jpg');
  const f = mailImgFolder_(true).createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), 'image/' + m[1], name));
  return { ok: true, id: f.getId() };
}
function mailImg_(b) {
  if (!who_(b.token)) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
  const folder = mailImgFolder_(false), imgs = {};
  (Array.isArray(b.ids) ? b.ids : []).slice(0, 20).forEach(id => {
    const f = mailImgFile_(id, folder);
    if (f) { const x = f.getBlob(); imgs[id] = { img: 'data:' + x.getContentType() + ';base64,' + Utilities.base64Encode(x.getBytes()) }; }
  });
  return { ok: true, imgs: imgs };
}
/** 시험 메일을 지울 때 그 안의 그림도 휴지통으로 */
function mailImgTrash_(body) {
  const ids = String(body || '').match(/\[\[이미지:[\w-]+\]\]/g);
  if (!ids) return;
  const folder = mailImgFolder_(false);
  ids.forEach(x => { const f = mailImgFile_(x.slice(6, -2), folder); if (f) f.setTrashed(true); });
}
function mailSend_(b) {
  const L = learner_(b);
  if (L.error) return { ok: false, error: L.error, relogin: L.relogin };
  const m = b.mail || {}, w = mailMe_(L.me), me = w.name, team = L.team.team;
  const all = roles_(), cr = clientRoles_(all, me, team);
  /* 보내는 사람: 비면 나(위탁사 학습자), 역할번호면 내가 카드를 가진 고객사 인물 */
  const from = m.fromRole ? all.find(r => r.code === String(m.fromRole)) : null, toName = String(m.toName || '').trim();
  if (m.fromRole && !(from && sameName_(from.holder, me))) return { ok: false, error: '이 인물의 역할 카드를 가진 사람만 그 인물로 보낼 수 있습니다.' };
  if (from && (m.toRole || toName === from.client)) return mailSendInner_(m, w, all, from, toName);
  if (from || toName) return mailSendAgency_(m, w, all, from, toName, team);
  if (!cr.list.some(r => r.code === m.toRole)) return { ok: false, error: '받는 사람을 우리 고객사 인물 중에서 골라 주세요.' };
  if (!String(m.subject || '').trim()) return { ok: false, error: '제목을 넣어 주세요.' };
  if (String(m.body || '').trim().length < 10) return { ok: false, error: '본문(안내문)을 붙여 넣어 주세요.' };
  /* 참조: 우리 고객사 인물(역할번호)과 우리 팀 학습자(이름)만. 받는 사람과 나는 뺍니다 */
  const can = cr.list.map(r => r.code).concat(cr.mates);
  const cc = (Array.isArray(m.cc) ? m.cc : []).map(String).filter((c, i, arr) => c !== m.toRole && can.indexOf(c) >= 0 && arr.indexOf(c) === i);
  rolesHead_();
  const id = newId_('X'), thread = String(m.thread || '') || id;
  sheet_(SH.MAILX).appendRow([id, thread, new Date(), '보냄', me, '', '', m.toRole, String(m.subject).trim().slice(0, 200), String(m.body).slice(0, 20000),
    '', '', '', String(m.files || '').slice(0, 2000), team, w.test ? 'Y' : '', cc.join(', ')]);
  const to = all.find(r => r.code === m.toRole);
  if (!w.test) MAIL_ALERT = ':envelope_with_arrow: ' + (to.holdTeam ? to.holdTeam + ' · ' : '') + to.person + ' ' + to.title + '(' + to.client + ') 앞으로 새 메일이 왔어요. 보낸 팀: ' + team + ' → ' + SITE + '/mail/';
  return { ok: true, id: id };
}
/** 고객사 안에서 보내기: 인물(from) → 같은 고객사 전체 또는 한 인물. 참조도 같은 고객사 인물만이라 위탁 팀에는 가지 않습니다 */
function mailSendInner_(m, w, all, from, toName) {
  const peers = agency_(all, from).roles.map(r => r.code), to = String(m.toRole || '');
  if (to && peers.indexOf(to) < 0) return { ok: false, error: '받는 사람을 같은 고객사 인물 중에서 골라 주세요.' };
  if (!String(m.subject || '').trim()) return { ok: false, error: '제목을 넣어 주세요.' };
  if (String(m.body || '').trim().length < 10) return { ok: false, error: '본문을 10글자 넘게 써 주세요.' };
  const cc = to ? (Array.isArray(m.cc) ? m.cc : []).map(String).filter((c, i, arr) => c !== to && peers.indexOf(c) >= 0 && arr.indexOf(c) === i) : [];
  rolesHead_();
  const id = newId_('X');
  sheet_(SH.MAILX).appendRow([id, String(m.thread || '') || id, new Date(), '보냄', w.name, from.code, to ? '' : from.client, to, String(m.subject).trim().slice(0, 200), String(m.body).slice(0, 20000),
    '', '', '', String(m.files || '').slice(0, 2000), from.team, w.test ? 'Y' : '', cc.join(', ')]);
  return { ok: true, id: id };
}
/** 위탁사 앞으로 보내기: 고객사 인물(from) → 그 위탁 팀 전체·담당자, 또는 학습자 → 우리 팀 전체·팀원 */
function mailSendAgency_(m, w, all, from, toName, myTeam) {
  const me = w.name, team = from ? from.team : myTeam, mates = members_(team).filter(n => from || !sameName_(n, me));
  if (!team || !(toName === team || mates.indexOf(toName) >= 0)) return { ok: false, error: from ? '받는 사람을 위탁 팀이나 그 팀 담당자 중에서 골라 주세요.' : '받는 사람을 우리 팀에서 골라 주세요.' };
  if (!String(m.subject || '').trim()) return { ok: false, error: '제목을 넣어 주세요.' };
  if (String(m.body || '').trim().length < 10) return { ok: false, error: '본문을 10글자 넘게 써 주세요.' };
  /* 참조: 고객사가 보내면 같은 고객사 인물과 위탁 팀 학습자, 팀 안 메일이면 팀원만. 팀 전체에게 보내면 팀원 참조는 뺍니다 */
  const can = (from ? agency_(all, from).roles.map(r => r.code) : []).concat(toName === team ? [] : mates);
  const cc = (Array.isArray(m.cc) ? m.cc : []).map(String).filter((c, i, arr) => c !== toName && can.indexOf(c) >= 0 && arr.indexOf(c) === i);
  rolesHead_();
  const id = newId_('X');
  sheet_(SH.MAILX).appendRow([id, String(m.thread || '') || id, new Date(), '보냄', me, from ? from.code : '', toName, '', String(m.subject).trim().slice(0, 200), String(m.body).slice(0, 20000),
    '', '', '', String(m.files || '').slice(0, 2000), team, w.test ? 'Y' : '', cc.join(', ')]);
  if (!w.test && from) MAIL_ALERT = ':mailbox_with_mail: ' + team + ' 앞으로 ' + from.person + ' ' + from.title + '(' + from.client + ') 메일이 왔어요 → ' + SITE + '/mail/';
  return { ok: true, id: id };
}
function mailReply_(b) {
  const a = who_(b.token);
  if (!a) return { ok: false, relogin: true, error: '다시 로그인해 주세요.' };
  const s = a.kind !== 'learner' ? staffOf_(b) : null, w = mailMe_(a);
  const rows = mailxRows_().filter(x => s || w.test || !x.test), orig = rows.find(x => x.id === String(b.id || '') && x.kind === '보냄');
  if (!orig || !orig.toRole || orig.fromRole) return { ok: false, error: '없는 메일입니다.' };
  const all = roles_(), role = all.find(r => r.code === orig.toRole);
  if (!s && !(role && sameName_(role.holder, w.name))) return { ok: false, error: '이 인물의 역할 카드를 가진 사람만 답장할 수 있습니다.' };
  const r = b.reply || {};
  r.verdict = String(r.verdict || '');
  if (r.verdict && VERDICTS.indexOf(r.verdict) < 0) return { ok: false, error: '판정을 다시 골라 주세요.' };
  if (r.verdict && !String(r.reason || '').trim()) return { ok: false, error: '판정을 고르면 이유도 써 주세요.' };
  if (!r.verdict && !String(r.body || '').trim()) return { ok: false, error: '답장 내용을 써 주세요.' };
  /* 참조: 답장하는 사람이 고른 목록. true는 옛 화면(온 메일의 참조 그대로) */
  const opts = replyCc_(all, orig), can = opts.roles.map(x => x.code).concat(opts.mates);
  const cc = r.cc === true ? orig.cc : (Array.isArray(r.cc) ? r.cc : []).map(String).filter((c, i, arr) => can.indexOf(c) >= 0 && arr.indexOf(c) === i);
  rolesHead_();
  const id = newId_('X'), subj = /^RE:/i.test(orig.subject) ? orig.subject : 'RE: ' + orig.subject;
  sheet_(SH.MAILX).appendRow([id, orig.thread, new Date(), '답장', s ? '(강사) ' + s.name : w.name, orig.toRole, orig.fromName, '', subj.slice(0, 200),
    String(r.body || '').slice(0, 10000), r.verdict, String(r.reason || '').slice(0, 2000), String(r.change || '').slice(0, 2000), '', orig.team, orig.test || w.test ? 'Y' : '', cc.join(', ')]);
  if (!(orig.test || w.test)) MAIL_ALERT = ':mailbox_with_mail: ' + orig.team + '이 보낸 메일에 ' + (role ? role.person + ' ' + role.title + '(' + role.client + ')' : '고객사') + ' 답장이 왔어요 → ' + SITE + '/mail/';
  return { ok: true, id: id };
}
