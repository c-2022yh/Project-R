# RankMaster 구현 및 검증 보고

작성일: 2026-11-30 (한국 시간). 공개 배포 전 로컬 구현 단계의 보고서이다.

## 구현 결과

기존 1~25 게임을 유지하면서 게임 화면과 공통 랭킹 API를 한 Express 서버에서 제공하도록 변경했다. 참가자는 UUID로 구분하고 PostgreSQL에 닉네임, 개인 최고 기록(정수 밀리초), 최고 기록 달성 시각(timestamptz)을 저장한다. 닉네임은 중복을 허용한다. 발표 전용 화면·버튼·QR 자리표시자는 제거했다.

| 변경 파일 | 주요 변경 |
| --- | --- |
| `server/app.cjs` | 참가자 등록/재사용, 기록 제출, 랭킹 API, 검증·오류 응답, 공개 파일만 제공 |
| `server/db.cjs`, `server/schema.sql` | pg Pool, 테이블 CHECK 제약과 랭킹 인덱스 |
| `js/app.js` | 서버 등록 후 시작, 참가자 ID 재사용, 완료 시 저장, 영속 미전송 큐, 실패 재전송, 랭킹 조회·중단 |
| `index.html`, `css/style.css` | 결과·랭킹 실제 데이터 표시, 저장 상태/재전송 UI, 발표 화면 제거 |
| `tools/serve.cjs`, `tools/init-db.cjs` | Express 서비스 실행, 기존 데이터 유지 스키마 초기화 |
| `tools/dev.cjs`, `tools/local-postgres.cjs`, `tools/stop-local-db.cjs` | 계정 없는 실제 PostgreSQL 개발 실행과 종료 |
| `tests/server.test.cjs`, `tests/db.test.cjs`, `tests/browser.e2e.cjs`, `tools/verify-local.cjs` | HTTP/DB/브라우저/프로세스 재시작 검증 |
| `package.json`, `package-lock.json`, `.env.example`, `README.md`, `AI_USAGE.md` | 의존성 고정, 명령, 설정 예시, 실행·AI 활용 안내 |

기존 `js/game.js`와 게임 테스트의 기능은 변경하지 않았다. 3초 카운트다운, 무작위 숫자판, 오답 판정, 시간 측정, 재도전, 반응형 크기를 유지했다.

## 주요 구현 원리

1. `POST /api/players`는 닉네임으로 검색·병합하지 않고 새 UUID를 발급한다. 브라우저에서 기존 UUID를 보내면 ID와 닉네임을 확인한 후 재사용한다. 같은 닉네임이어도 다른 ID면 별도 참가자다. ID가 DB 초기화로 사라진 경우에만 프런트엔드에서 새 참가자를 등록한다.
2. `POST /api/records`는 SELECT 후 별도로 UPDATE하는 대신 단일 조건식 UPDATE를 실행한다. PostgreSQL 행 잠금 안에서 최신 최고 기록과 비교하므로 동시 요청 중 가장 빠른 기록을 보존한다. 더 빠를 때만 DB의 `clock_timestamp()`로 달성 시각을 바꾼다. 느리거나 같은 기록의 재전송은 시간과 달성 시각을 모두 유지한다.
3. `GET /api/rankings`는 기록이 있는 참가자만 조회한다. 시간 오름차순, 달성 시각 오름차순, 완전히 같을 때 UUID로 정렬한다. 개인별 한 행만 저장되므로 한 참가자가 여러 순위를 차지하지 않는다.
4. 완료 기록은 서버 전송 전에 localStorage 대기열에 넣는다. 저장 응답을 받아야 해당 대기 항목을 제거한다. 재도전·화면 이동과 별개로 대기열을 유지하며 새로고침 후 자동 재시도 또는 버튼 재전송을 지원한다. 서버는 같은 기록을 중복 제출해도 달성 시각을 유지한다.
5. 랭킹 진입 시 즉시 조회하고 요청 완료 후 2초 뒤 다시 조회한다. 화면 변경 시 타이머와 AbortController를 취소하고, 이전 화면의 늦은 응답도 세대 번호로 무시한다.
6. SQL은 매개변수를 사용하며 입력 타입·범위와 DB CHECK 제약을 함께 적용한다. 정적 파일은 허용 목록만 제공해 `.env`와 서버 코드를 노출하지 않는다. 접속 정보는 환경변수로 관리한다.

## 실제 실행한 검증

환경: Windows, Node.js v24.19.0, 실제 PostgreSQL 18.4 바이너리, Playwright Chromium (headless). 외부 DB 계정·Docker 없이 실행했다. 메모리 DB나 pg 모의 객체로 데이터 저장·동시성 검증을 대체하지 않았다.

`npm.cmd run test:local` 최종 전체 실행은 **Node 테스트 13 통과, 실패 0, SKIP 0**을 기록했고, 브라우저 시나리오와 PostgreSQL 프로세스 재시작 검증까지 종료 코드 0으로 완료했다. 13개는 상위 통합 테스트와 하위 테스트를 포함한 Node test runner의 집계다.

| 검증 | 실제 결과 |
| --- | --- |
| 기존 게임 테스트 4개 | 500개 숫자판, 시작 전 입력/오답/중복, 카운트다운 제외, 완료 후 시간 고정, 중복 start 방지 통과 |
| 입력·오류 HTTP 테스트 2개 | 잘못된 닉네임/ID/시간, 잘못된 JSON, 본문 크기 제한, 비공개 파일 404, DB 장애 시 503 통과. 장애 응답은 의도적으로 주입한 오류로 검증 |
| 참가자 구분 | 실제 DB에서 같은 닉네임 두 참가자 UUID 분리, 기존 ID 재사용, 닉네임 불일치 409 통과 |
| 최고 기록 갱신 | 20,000ms → 10,000ms로 갱신. 이후 30,000ms 및 10,000ms 제출에도 기록·달성 시각 유지 |
| 동시 제출 | 같은 참가자에게 30건 병렬 HTTP 제출 후 최솟값 6,100ms 보존 |
| 랭킹 정렬 | 6,100ms 동률에서 먼저 달성한 ID 우선, 이후 다른 참가자가 5,000ms 제출 시 순서 변경, 미완료 참가자 제외 |
| 없는 참가자와 잘못된 기록 | 실제 DB/API에서 404/400 확인 |
| Express 재시작 | HTTP 서버 종료 후 새 Express 서버를 시작하고 랭킹 전체 동일 확인 |
| 브라우저 플레이 | 독립 브라우저 컨텍스트 3개에서 서로 다른 닉네임으로 실제 DOM 클릭·게임 완료·DB 저장·개인 최고 표시 확인 |
| 참가자 재사용 | 새로고침 후 같은 UUID 재사용, 별도 컨텍스트의 동일 닉네임은 새 UUID 확인 |
| 랭킹 자동 갱신 | 다른 컨텍스트에서 새 참가자/기록을 API로 추가하고 열린 랭킹에 자동 반영됨을 확인. 약 2초 갱신 요청과 화면 이탈 후 추가 요청 없음 확인 |
| 저장 실패와 복구 | 기록 API에 테스트용 503 응답을 주입. 실패 표시·localStorage 유지·새로고침·버튼 재전송 후 대기열 비움 확인. 재플레이 없이 복구 |
| 등록 실패 | 테스트용 503 주입 후 오류 표시, 게임 화면 진입 방지 |
| 화면/오류 | 390×844 모바일 크기에서 가로 넘침 없음, 5×5 게임판과 재전송 화면 스크린샷 확인. 브라우저 JS 오류 0 |
| PostgreSQL 프로세스 재시작 | DB 정상 종료 후 같은 데이터 폴더로 다시 시작. 참가자 8명의 전체 DB 행을 전후 비교하여 일치 확인 |
| 개발 실행 명령 | `npm run dev` HTTP/API 저장 및 프로세스 재실행 후 동일 UUID/12,345ms 기록 유지 확인. `db:init` 재실행 성공, `dev:db:stop` 정상 종료 확인 |
| 의존성 | `npm audit --omit=dev`: 취약점 0. 설치 시 전체 audit도 취약점 0 |

검증 중 Windows 파일의 BOM 때문에 SQL 실행 오류가 발생해 스키마를 UTF-8 BOM 없는 형식으로 수정했다. 초기 테스트 패키지의 강제 종료로 PostgreSQL 하위 프로세스가 남는 문제도 발견해 최종 도구는 `pg_ctl` 정상 종료를 사용하도록 변경했다. Windows npm의 Ctrl+C가 DB를 남기는 경우를 위해 재접속 처리와 명시적 `dev:db:stop` 명령을 제공한다.

검증 증거(로컬 파일, Git 제외):

- `test-results/local-verification.txt`: 최종 전체 실행 로그.
- `test-results/mobile-game.png`: 모바일 크기 게임판.
- `test-results/mobile-retry.png`: 저장 실패와 재전송 UI.
- `test-results/desktop-ranking.png`: 공통 랭킹 화면.
- `tmp/pg-u1Bsmq`: 최종 전체 검증의 실제 DB 데이터와 `server.log` (테스트 종료 상태). 이 경로는 해당 실행에만 해당하며 다음 실행은 다른 폴더를 만든다.

스크린샷의 기록은 자동 클릭으로 생성한 테스트 데이터이며 사람의 실제 플레이 성능을 나타내지 않는다. 각 독립 브라우저 컨텍스트는 하나의 PC에서 실행했다.

## 남은 작업과 검증 한계

- 공개 배포와 운영 PostgreSQL은 아직 생성하지 않았다. 외부 URL/HTTPS, 외부 네트워크, 실제 PC·노트북·스마트폰 동시 접속은 미검증이다.
- 모바일 검증은 Chromium 화면 크기/터치 에뮬레이션이다. 실제 스마트폰 Safari·Chrome의 터치와 주소창·네트워크 동작은 배포 후 확인해야 한다.
- 로그인·비밀번호가 없고 브라우저 측정값을 신뢰하는 과제 범위다. UUID는 인증 수단이 아니다. 랭킹 전체를 반환하는 현재 구현은 수업 규모를 대상으로 하며 대규모 서비스의 페이지 처리/요청 제한은 추가하지 않았다.
- localStorage 삭제·시크릿 브라우저 종료 시 ID와 미전송 기록이 없어질 수 있다. 저장소를 차단하면 경고를 표시한다. 동일 브라우저의 여러 탭에서 동시에 localStorage를 수정하는 동기화는 범위에 포함하지 않았다.
- 운영 DB 초기화로 이미 완료한 미전송 참가자 ID가 사라진 경우 자동으로 다른 ID에 기록을 이관하지 않는다. 일반적인 서버 재시작은 DB를 초기화하지 않는다.
- 추후 무료 Node.js 호스팅/무료 PostgreSQL의 당시 조건(휴면·용량·보존 기간)을 확인한 뒤 계정 생성과 DATABASE_URL 설정을 안내한다. 운영 DB 연결이 필요한 시점은 이 공개 배포 단계다.
- 배포 후 실제 세 기기에 다른 닉네임을 입력해 플레이 → 공통 랭킹 반영 → 재도전 최고 기록 유지 흐름을 촬영하면 제출 영상의 핵심 근거가 된다.

AI 활용 표기는 [AI_USAGE.md](AI_USAGE.md), 설치·실행 절차는 [README.md](README.md)를 참고한다.

## Neon·Render 연결 준비 추가 (2026-11-30)

사용자가 Neon Project-R 프로젝트와 기본 DB neondb를 생성했고, pooled URL을 DATABASE_URL에 직접 설정하기로 했다. Render 배포를 선택했다. 이번 변경은 접속 정보 하드코딩 없이 기존 pg Pool을 유지하고 앱 측 최대 연결 5개와 선택적 SCRAM 채널 바인딩을 적용했다.

- `render.yaml`: Free Node Web Service, production 의존성만 설치, 시작 시 테이블 초기화, DATABASE_URL 사용자 입력, `/api/health` 상태 확인.
- `.node-version`: Node.js 24 선택 (로컬 검증 환경과 같은 주 버전).
- `server/app.cjs`: DB/players 테이블 조회가 성공해야 200을 반환하는 `/api/health` 추가.
- `tools/check-db.cjs`: 운영 데이터 변경 없이 연결·테이블을 확인하는 `npm run db:check` 추가.
- `.env.example`, `README.md`: Neon pooled URL 형식, neondb 유지, Render 설정과 실제 연결 절차 안내.
- `tests/server.test.cjs`, `tests/db.test.cjs`: 상태 API 성공/실패 및 실제 DB 연결 확인 추가.

이번 전체 로컬 검증: `npm run test:local` 종료 코드 0, Node 테스트 14 통과/실패 0/SKIP 0, 브라우저 시나리오 모두 통과, PostgreSQL 프로세스 재시작 후 8명 데이터 유지. 로그는 `test-results/neon-render-local.txt`, 해당 실행 DB는 `tmp/pg-0dLPTx`에 보관했다. 별도 폴더에서 `npm ci --omit=dev` 설치와 production 런타임 모듈 로딩도 성공했다.

**미검증:** 사용자의 실제 Neon pooled 연결(네트워크·TLS·채널 바인딩), Render 서비스 생성과 Blueprint 실제 적용, 공개 HTTPS 주소의 기기 간 시연. 접속 정보는 출력하거나 저장소에 추가하지 않았으며, 공개 배포나 GitHub push도 수행하지 않았다. 운영 주소를 설정한 뒤 README의 `db:init → db:check → npm start` 또는 Render 시작 명령으로 확인해야 한다.

기존 보고서의 “운영 PostgreSQL 미생성/서비스 미선정”은 당시 상태다. 현재 Neon 생성은 사용자가 완료했고 Render로 서비스가 결정되었으며, 실제 연결과 배포만 남아 있다.
