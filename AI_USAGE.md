# AI 활용 기록

## 요청과 범위

2026-11-30, 소프트웨어융합개론 Project-R / RankMaster 개발에 OpenAI Codex를 사용했다.

사용자는 기존 저장소 코드를 먼저 확인하고 Node.js·Express·PostgreSQL로 공통 랭킹을 직접 구현·테스트하도록 요청했다. 요청에 포함된 사항은 참가자 ID 발급/브라우저 재사용, 참가자별 최고 기록 저장, 동률 시 먼저 달성한 순서, 동시 요청 처리, 저장 실패 재전송, 2초 주기 랭킹 조회, 발표 전용 화면 제거, 기존 디자인 유지, 실제 검증과 미검증 구분, README 및 최종보고서용 결과 정리였다.

추가 요청: 현재 호스팅과 PostgreSQL 계정은 없으며, 우선 로컬 구현·검증을 완료하고 추후 배포 단계에 무료 요금제 서비스와 설정 방법을 안내받기로 했다. 공개 배포·외부 계정 생성은 이번 작업에 포함하지 않았다.

## AI가 작성·수정한 주요 코드

| 파일 | AI 작업 |
| --- | --- |
| `server/app.cjs` | 신규: 세 API, 입력 검증, 원자적 최고 기록 UPDATE, 랭킹 정렬, 공개 파일 허용 목록, 오류 JSON |
| `server/db.cjs` | 신규: 환경변수 기반 pg Pool |
| `server/schema.sql` | 신규: 참가자 테이블, CHECK 제약, 랭킹 인덱스 |
| `tools/serve.cjs` | 기존 정적 서버를 Express 실행 진입점으로 교체 |
| `tools/init-db.cjs` | 신규: 테이블 초기화 |
| `js/app.js` | 기존 게임 UI에 참가자 등록, localStorage, 저장 상태, 재전송 큐, 랭킹 조회/취소 연결 |
| `index.html`, `css/style.css` | 발표 화면과 관련 스타일 제거, 랭킹/저장 상태·재전송 버튼 추가, 기존 디자인 유지 |
| `tools/local-postgres.cjs`, `tools/dev.cjs`, `tools/stop-local-db.cjs` | 신규: 실제 PostgreSQL 바이너리를 이용한 로컬 개발 환경과 정상 종료 |
| `tools/verify-local.cjs` | 신규: 격리된 실제 DB와 브라우저 검증, DB 프로세스 재시작 검증 |
| `tests/server.test.cjs`, `tests/db.test.cjs`, `tests/browser.e2e.cjs` | 신규: 입력·DB·동시성·화면·재전송 테스트 |
| `package.json`, `package-lock.json`, `.env.example` | 의존성, 실행 명령, 설정 예시 |
| `README.md`, `IMPLEMENTATION_REPORT.md`, `AI_USAGE.md` | 실행·구현·검증·AI 활용 문서 |

기존 핵심 게임 로직 `js/game.js`와 기존 게임 테스트 `tests/game.test.cjs`의 기능은 유지했다. AI는 위 코드 작성과 로컬 테스트 실행에 사용되었고, 실제 기기 간 공개 배포 검증과 최종 영상 촬영은 추후 사용자가 진행해야 한다. 구현 원리와 검증 근거는 `IMPLEMENTATION_REPORT.md`를 함께 참고한다.

## 추가 요청: Neon·Render (2026-11-30)

사용자는 Neon Project-R 프로젝트의 기본 DB neondb와 pooled URL을 사용하고 실제 URL은 DATABASE_URL 환경변수에 직접 설정하겠다고 요청했다. Render로 배포할 계획이다.

AI는 `server/db.cjs`의 연결 수 제한/채널 바인딩, `server/app.cjs`의 상태 확인 API, `tools/check-db.cjs`, `render.yaml`, `.node-version`, 관련 테스트와 `.env.example`·README를 작성/수정했다. 실제 Neon 연결 정보는 코드에 넣지 않았다. 실제 Neon 연결과 Render 배포 검증은 아직 하지 않았으며 이번 테스트는 실제 로컬 PostgreSQL로 수행했다.
