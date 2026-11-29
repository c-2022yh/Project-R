# Project-R · RankMaster

소프트웨어융합개론 웹 게임 프로젝트. 무작위 5×5 숫자판에서 1~25를 순서대로 선택하고, 여러 기기의 참가자별 최고 기록을 공통 랭킹에서 확인합니다.

HTML·CSS·JavaScript 화면과 API를 하나의 Node.js·Express 서버가 제공합니다. 기록은 PostgreSQL에 저장됩니다. 로그인·비밀번호와 부정행위 방지는 구현 범위에 포함하지 않습니다.

## 빠른 로컬 실행 (DB 계정 없이)

Node.js 22 이상과 npm이 필요합니다. Windows PowerShell 예시는 실행 정책에 막히지 않도록 `npm.cmd`를 사용합니다. 다른 셸에서는 `npm`을 사용해도 됩니다.

```powershell
npm.cmd ci
npm.cmd run dev
```

`http://localhost:4173`에 접속합니다. `dev`는 개발용 PostgreSQL 바이너리를 실행하고 DB·테이블을 준비한 다음 Express를 실행합니다. Docker나 별도 DB 계정은 필요하지 않습니다. 최초 설치는 플랫폼별 PostgreSQL 다운로드가 포함됩니다.

- 실제 PostgreSQL, 기본 DB 포트 55432, 웹 포트 4173.
- 데이터는 `tmp/development-db`에 보관되며 종료·재실행해도 유지됩니다. 이 폴더를 삭제하면 개발 기록이 사라집니다.
- 종료는 터미널에서 Ctrl+C. Windows에서 npm이 먼저 종료되어 DB가 남아 있으면 `npm.cmd run dev:db:stop`으로 정상 종료하세요. 다음 `dev` 실행은 남아 있는 같은 개발 DB를 재사용합니다.
- 포트 충돌 시 `$env:LOCAL_DB_PORT='55433'`, `$env:PORT='4174'`로 변경할 수 있습니다.
- 개발 DB는 로컬 접속만 허용하며 개발용 고정 계정을 사용합니다. 배포 서버는 아래의 일반 PostgreSQL 설정을 사용합니다.
- macOS/Linux는 플랫폼 바이너리가 필요하고 Linux root 계정에서는 실행이 거부될 수 있습니다. 이 경우 일반 PostgreSQL 설정을 사용하세요.

## 일반 PostgreSQL 설정 및 실행

PostgreSQL을 설치하거나 호스팅 DB를 생성한 후, DB 관리자 계정으로 아래 SQL을 실행합니다. 비밀번호는 직접 정하고 `.env`에만 기록하세요.

```sql
CREATE USER rankmaster WITH PASSWORD '직접_정한_비밀번호';
CREATE DATABASE rankmaster OWNER rankmaster;
CREATE DATABASE rankmaster_test OWNER rankmaster;
```

```powershell
Copy-Item .env.example .env
# .env의 DATABASE_URL과 TEST_DATABASE_URL을 본인 DB 주소로 수정
npm.cmd run db:init
npm.cmd start
```

`.env`는 Git에 포함되지 않습니다. `DATABASE_URL`이 없으면 `npm start`가 설정 오류로 종료됩니다. `db:init`는 기존 기록을 삭제하지 않고 테이블과 인덱스를 생성합니다. 배포 환경에서는 제공자가 요구하는 SSL 옵션/인증서를 사용하며 인증서 검증을 임의로 끄지 않습니다. URL의 비밀번호에 특수문자가 있으면 URL 인코딩해야 합니다.

| 환경변수 | 용도 |
| --- | --- |
| `DATABASE_URL` | 서비스용 PostgreSQL 접속 URL |
| `TEST_DATABASE_URL` | 통합 테스트 전용 DB URL. 테스트가 이 DB의 players 데이터를 삭제함 |
| `PORT` | HTTP 포트, 기본 4173 |
| `HOST` | HTTP 바인딩 주소, 기본 0.0.0.0 |
| `LOCAL_DB_PORT` | `dev` 전용 PostgreSQL 포트, 기본 55432 |

동일 Wi-Fi의 기기에서는 PC의 사설 IP를 확인하고 `http://PC_IP:4173`으로 접속할 수 있습니다. Windows 방화벽에서 개발 서버의 접근 허용이 필요할 수 있습니다. 각 기기의 `localhost`는 서로 다른 기기를 가리킵니다. 외부 접속용 공통 HTTPS 주소는 이후 공개 배포 단계에서 만듭니다.

## 테스트

```powershell
# 기존 게임 로직과 HTTP 입력/오류 처리. DB 미설정 시 DB 테스트 1개는 SKIP
npm.cmd test

# 최초 한 번: 브라우저 테스트용 Chromium 설치
npx.cmd playwright install chromium

# 계정 없이 별도 임시 PostgreSQL을 생성하여 전체 검증
npm.cmd run test:local

# 직접 준비한 별도 TEST_DATABASE_URL 사용 (.env 자동 읽기)
npm.cmd run test:db
# 브라우저 테스트는 환경변수를 직접 설정한 후 실행
$env:TEST_DATABASE_URL='postgresql://사용자:비밀번호@localhost:5432/rankmaster_test'
npm.cmd run test:browser
```

`test:local`은 게임/HTTP/실제 DB 테스트, Chromium 화면 테스트, PostgreSQL 프로세스 재시작 후 데이터 비교를 실행합니다. 테스트 DB 경로를 출력하고 정상 종료합니다. 기존 개발 DB와는 별도 폴더·포트를 사용합니다. `test:browser` 단독 실행 전에는 `test:db`로 테스트 DB의 테이블을 준비하세요. `test:db`에서 TEST_DATABASE_URL이 없으면 SKIP이므로 실제 DB 검증 통과로 해석하면 안 됩니다.

스크린샷은 `test-results/`, 임시 테스트 DB는 `tmp/pg-*`에 저장됩니다. 둘 다 Git 제외 대상입니다. 검증 결과와 한계는 [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md)에 정리했습니다.

## API

모든 시간 입력·저장 단위는 **정수 밀리초**입니다. 화면은 초 단위 소수 셋째 자리로 표시합니다. JSON 오류 형식은 `{ "error": { "code": "...", "message": "..." } }`입니다.

| 요청 | 본문 / 응답 |
| --- | --- |
| `POST /api/players` | `{ "nickname": "참가자" }` → 201 `{ "player": { "id", "nickname", "best_time_ms", "achieved_at" } }` |
| `POST /api/players` (재사용) | `{ "nickname": "참가자", "playerId": "UUID" }` → 200 기존 참가자. 없는 ID 404, 닉네임 불일치 409 |
| `POST /api/records` | `{ "playerId": "UUID", "timeMs": 12345 }` → 200 `{ "player": ... }` (저장된 최고 기록) |
| `GET /api/rankings` | 200 `{ "rankings": [{ "rank": 1, "id", "nickname", "best_time_ms", "achieved_at" }] }` |

닉네임은 한글 완성형·영문·숫자 2~10자, 시간은 1~86,400,000ms(24시간)입니다. 잘못된 입력/JSON은 400, 2KB 초과 본문은 413, 없는 참가자는 404, DB 장애는 내부 접속 정보를 제외한 503입니다.

참가자 UUID가 식별 기준이며 닉네임은 중복 가능합니다. 브라우저는 닉네임별 ID와 미전송 기록을 `localStorage`의 `rankmaster.v1`에 보관합니다. 같은 브라우저에서 같은 닉네임으로 돌아오면 기존 ID를 재사용합니다. 다른 브라우저/기기, 시크릿 창, 저장소 초기화 후에는 별도 참가자입니다. 닉네임을 변경하면 새 참가자로 등록하고 기존 기록은 원래 참가자에게 남습니다.

완료 후 미전송 기록을 먼저 저장하고 서버로 보냅니다. 실패하면 모든 화면 위의 **기록 다시 전송** 버튼으로 재전송할 수 있습니다. 새로고침 시에도 자동 재시도합니다. 저장소를 차단한 경우 경고를 표시하며 해당 세션에서만 대기 기록이 유지됩니다. 서버 응답을 잃어 같은 기록을 다시 보내도 최고 기록과 달성 시각이 바뀌지 않습니다.

랭킹은 기록이 있는 참가자만 표시하고 `최고 시간 → 달성 시각 → UUID`로 정렬합니다. 화면 진입 시 조회하며 응답 완료 후 2초마다 재조회합니다. 화면 이탈 시 타이머와 진행 중 요청을 취소합니다.

## 파일 안내와 다음 단계

| 경로 | 담당 |
| --- | --- |
| `js/game.js` | 기존 순서 판정·셔플·시간 측정 (유지) |
| `js/app.js` | 참가자 등록·화면 상태·미전송 기록·랭킹 갱신 |
| `server/app.cjs` | Express API와 공개 파일 제공 |
| `server/db.cjs`, `server/schema.sql` | PostgreSQL 연결·테이블·인덱스 |
| `tools/serve.cjs`, `tools/init-db.cjs` | 서비스 실행·스키마 초기화 |
| `tools/dev.cjs`, `tools/local-postgres.cjs` | 계정 없는 로컬 개발 실행 |
| `tools/verify-local.cjs`, `tests/` | 실제 DB/브라우저를 포함한 검증 |
| `AI_USAGE.md` | AI 요청 요약과 작성·수정 위치 |

공개 배포는 아직 진행하지 않았습니다. 다음 단계에서는 **무료 Node.js 호스팅과 무료 PostgreSQL**을 선택하고, 당시의 무료 조건·휴면 정책·저장 기간을 확인한 뒤 계정 생성, DATABASE_URL 설정, DB 초기화, 공통 HTTPS 주소에서 실제 PC·노트북·스마트폰 검증을 진행합니다. 이때 호스팅 계정과 운영 DB 연결이 필요합니다. 현재는 사용자가 외부 DB를 준비하지 않아도 로컬 구현과 검증이 가능합니다.
