# 배움결 P4 Gate Agent — 설정 방법

화면은 `gate/index.html`(이 사이트의 `/gate/`)이고, 판정은 Google Sheets에 붙인 Apps Script 웹 앱이 **Gemini API(기본, 무료 등급)** 또는 Claude API를 불러서 합니다. 설정 시트의 `PROVIDER` 한 칸으로 바꿉니다.
API 키는 Apps Script의 **스크립트 속성**에만 두므로 학습자 화면·시트·저장소 어디에도 나오지 않습니다.
학습자는 Claude 계정이 필요 없습니다.

## 처음 한 번 (약 15분)

1. Google AI Studio(aistudio.google.com) → **Get API key**로 Gemini 키를 만듭니다. 결제 등록 없이 무료 등급으로 씁니다.
   (예비용) Claude Console(platform.claude.com)에서 Claude 키도 만들어 두면 무료 한도에 걸렸을 때 바로 바꿀 수 있습니다. 이때는 월 사용 한도를 걸어 두세요.
2. Google Drive에서 새 스프레드시트를 만듭니다. 이름 예: `P4 Gate Agent 기록`. (모의 신고 시트와 따로 둡니다.)
3. **확장 프로그램 → Apps Script**를 열고, `Code.gs` 내용을 모두 지운 뒤 이 폴더의 `Code.gs`를 붙여 넣고 저장합니다.
4. 왼쪽 **⚙ 프로젝트 설정 → 스크립트 속성 → 속성 추가**
   - 속성 `GEMINI_API_KEY`, 값: Gemini 키
   - (예비용) 속성 `ANTHROPIC_API_KEY`, 값: Claude 키
5. 함수 목록에서 `setup`을 고르고 **실행**합니다(처음엔 권한 승인). `설정`, `기록` 시트가 생깁니다.
6. 함수 목록에서 `testApiKey`를 실행해 실행 로그에 판정 JSON이 찍히는지 봅니다. Claude도 시험하려면 `PROVIDER`를 `claude`로 바꿔 한 번 더 실행합니다.
7. `설정` 시트에서 `CLASS_CODE`를 바꿉니다(수업 날 슬랙에 올릴 입장 코드). `change-me`면 막혀 있습니다.
8. **배포 → 새 배포 → 유형: 웹 앱**, 실행 사용자 **나**, 액세스 권한 **모든 사용자** → 배포.
9. 나온 웹 앱 URL(`https://script.google.com/macros/s/…/exec`)을 `gate/index.html`의 `const API = '';` 따옴표 안에 넣고 올립니다.

`API`가 비어 있으면 화면은 **연습 모드**(가짜 판정)로 돕니다. 화면 미리 보기용입니다.

## 공통 팀코드 연결 (랩업 · 모의 신고와 같은 코드)

1. 팀 랩업 시트 주소에서 `/d/`와 `/edit` 사이의 긴 글자(시트 ID)를 복사합니다.
2. 이 시트의 `설정`에 `TEAM_SHEET_ID` 줄이 없으면 Code.gs를 새로 붙여 넣고 `setup`을 한 번 더 실행합니다(기존 값은 그대로 둡니다).
3. `TEAM_SHEET_ID` 값에 시트 ID를 넣고 **배포 → 배포 관리 → 수정 → 새 버전**으로 다시 배포합니다(처음엔 권한 승인 창이 다시 뜹니다).

이후 학습자는 랩업과 같은 **이름 + 비밀번호로 로그인**하면 그 팀 · 이름으로 판정을 받습니다. 화면은 로그인 정보에 든 내부 팀코드를 보냅니다(학습자는 코드를 몰라도 됨). `CLASS_CODE`도 계속 쓸 수 있습니다(비상용).

## 설정 시트

| key | 뜻 |
| --- | --- |
| `CLASS_CODE` | 학습자 입장 코드(비상용. 공통 팀코드를 연결하면 팀코드로도 들어옴) |
| `TEAM_SHEET_ID` | 공통 팀코드를 담은 팀 랩업 시트 ID |
| `ADMIN_CODE` | Admin 모드 코드(강사만). `change-me`면 Admin이 막혀 있음 |
| `OPEN_GATES` | 열어 둘 Gate. 예: 12/21엔 `G1`, 12/22엔 `G1,G2` |
| `MAX_PER_PERSON_PER_DAY` | 한 사람이 한 Gate에 하루 몇 번까지(기본 5) |
| `PROVIDER` | `gemini`(기본, 무료) 또는 `claude` |
| `GEMINI_MODEL` | 기본 `gemini-4-hydrogen` |
| `CLAUDE_MODEL` | 기본 `claude-opus-5-5` |
| `EFFORT` | 기본 `low`. `medium`·`high`는 더 꼼꼼하지만 느려집니다(Gemini는 thinkingLevel, Claude는 effort로 들어감) |
| `OPEN` | `N`이면 판정을 받지 않음 |

## Admin 모드

화면 오른쪽 위 **Admin**(`/gate/#admin`)에서 `ADMIN_CODE`를 넣으면 볼 수 있습니다.

- **현황**: 학습자 × G①~③ 표(가장 최근 판정, 시도 횟수), Gate별 통과/시도 인원
- **자주 걸린 항목**: Gate별 ✕ 횟수 순위(브리핑·코칭 주제)
- **History**: 판정 한 건씩 시간순, Gate·팀·이름으로 거르기, 누르면 판정표 펼침
- **CSV 내려받기**: 엑셀에서 바로 열림

## 기록 시트(History)

판정 1건이 한 줄로 남습니다(Gate, 팀, 이름, 통과/보류, ✕ 개수, 판정표, 고칠 순서, 토큰 수, 오류).
샘플 확인, 자주 걸린 항목 집계, 브리핑 자료로 그대로 씁니다. 학습자가 올린 원문은 남기지 않습니다(글자 수와 파일 이름만).

## Code.gs를 고친 뒤

**배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포**. 새 배포를 만들면 URL이 바뀌어 화면의 `API`도 바꿔야 합니다.

## 알아 둘 점

- Gate 지침은 `Code.gs`의 `GATES`에 있습니다(P4_GateAgent_G1~G3_지침 v0.2). 지침을 고치면 여기도 같이 고칩니다.
- ✕ 개수와 통과/보류는 판정표를 보고 코드가 다시 셉니다.
- **Gemini 무료 등급**: 구글이 모델별 한도를 공개하지 않습니다. 프로젝트 단위로 분당·하루 횟수가 걸리고, 지금 값은 AI Studio의 Rate limit 화면에서 봅니다. 16명이 한꺼번에 누르면 "무료 사용량이 잠시 찼습니다"가 뜰 수 있습니다. 그때 `PROVIDER`를 `claude`로 바꾸면 바로 넘어갑니다(재배포 불필요).
- **Gemini 붐빔(503 "high demand")**: 내 사용량과 상관없이 구글 쪽 모델이 붐빌 때 나옵니다. 스크립트가 3초·8초 쉬고 두 번 더 해 보고, 그래도 막히면 `ANTHROPIC_API_KEY`가 있을 때 Claude로 판정합니다(`FALLBACK_TO_CLAUDE`, 기본 Y). 기록 시트의 '모델' 칸에서 어느 쪽이 판정했는지 보입니다.
- 무료 등급은 보낸 내용이 구글 제품 개선에 쓰일 수 있습니다. 산출물은 가상 회사 자료이고, 이름·팀은 모델에 보내지 않습니다.
- Claude 비용은 판정 1건에 대략 150~250원(Opus 5.5 기준)입니다. 16명 × 3 Gate × 2~3회면 2만~4만 원 정도입니다.
- Apps Script의 외부 요청은 오래 걸리면 끊길 수 있습니다. 판정이 자주 끊기면 `EFFORT`를 `low`로 두고 산출물을 나눠 올리게 합니다.
