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

배포 구성은 **Render Web Service + Neon PostgreSQL**입니다. Neon 프로젝트 Project-R과 기본 DB `neondb`는 사용자가 생성했습니다. 실제 접속 정보는 사용자가 환경변수에 설정하며 코드나 GitHub에 넣지 않습니다. 공개 배포와 Neon 실제 연결 검증은 아직 완료하지 않았습니다.

## Neon 연결

Neon 콘솔의 Connect에서 `neondb`와 연결할 역할을 선택하고 **Connection pooling**을 켠 상태로 연결 문자열을 복사합니다. 호스트명에는 `-pooler`가 포함됩니다. 콘솔이 제공하는 SSL 옵션(`sslmode=require` 등)을 유지합니다. 앱은 URL을 그대로 pg Pool에 전달하며 최대 연결 수는 5개입니다. 서버가 제공할 경우 SCRAM 채널 바인딩을 사용합니다. 연결은 서버에서만 수행하며 브라우저에는 URL을 전달하지 않습니다.

실제 연결 문자열은 로컬 `.env`의 `DATABASE_URL` 또는 실행 환경의 `DATABASE_URL`에 설정합니다. 기존 환경변수가 `.env`보다 우선하므로 기존 로컬 주소가 환경변수에 있으면 수정하거나 해제하세요. `neondb`를 `rankmaster`로 바꾸거나 DB를 다시 만들 필요는 없습니다.

```powershell
# 본인이 DATABASE_URL을 설정한 뒤 실행
npm.cmd run db:init
npm.cmd run db:check
npm.cmd start
```

`db:init`는 테이블과 인덱스만 생성하며 기존 기록을 삭제하지 않습니다. `db:check`는 조회만 수행하고 접속 정보는 출력하지 않습니다. `npm run dev`는 별도의 로컬 개발 DB를 사용하므로 **Neon 연결 확인은 npm start**로 진행하세요. `test:db`/`test:browser`에는 운영 `neondb` 주소를 넣지 마세요. 데이터 삭제 테스트는 별도의 테스트 DB/Neon 브랜치에서만 수행합니다.

## Render 배포 설정

설정 파일 `render.yaml`을 GitHub에 포함할 수 있도록 추가했습니다. 아직 저장소 push나 공개 배포는 수행하지 않았습니다.

Render에서 New → Web Service로 저장소와 배포할 브랜치를 연결하고 아래 값을 입력합니다. Static Site 대신 Node Web Service를 선택하세요. 또는 New → Blueprint로 저장소의 `render.yaml`을 적용해 같은 설정을 만들 수 있습니다.

| 설정 | 값 |
| --- | --- |
| Runtime | Node |
| Root Directory | 비워 둠 (저장소 루트) |
| Instance Type | Free |
| Build Command | `npm ci --omit=dev` |
| Start Command | `npm run db:init && npm start` |
| Health Check Path | `/api/health` |
| Environment: `DATABASE_URL` | 사용자가 Neon의 실제 pooled 연결 문자열 입력 |
| Environment: `NODE_ENV` | `production` |
| Environment: `HOST` | `0.0.0.0` |

`.node-version`으로 Node.js 24를 선택합니다. `PORT`는 Render가 제공하는 값을 사용하므로 직접 지정하지 않아도 됩니다. 시작 명령에서 DB 초기화가 실패하면 웹 서버도 시작하지 않습니다. 재배포 시에도 기존 기록은 유지됩니다. Render에서 별도의 PostgreSQL을 생성하거나 `TEST_DATABASE_URL`을 설정할 필요는 없습니다. 개발용 PostgreSQL과 Playwright는 production 설치에서 제외됩니다.

배포 후 `https://발급주소/api/health`가 `{ "status": "ok" }`인지 확인합니다. 이 API는 실제 DB와 players 테이블을 조회하며 연결/테이블 오류 시 503을 반환합니다. 이어서 실제 PC·노트북·스마트폰으로 같은 기본 HTTPS 주소에 접속해 다른 닉네임으로 플레이하고 공통 랭킹에 반영되는지 확인합니다.

Render Free는 15분 동안 요청이 없으면 휴면 상태가 될 수 있고 다시 켜지는 데 약 1분이 걸릴 수 있습니다. 촬영 전에 주소를 열고 상태 확인이 완료된 뒤 게임을 시작하세요. 현재 브라우저 API 제한 시간은 12초이므로 서버가 준비되기 전에 실패하면 준비 후 다시 시작/기록 재전송하면 됩니다.

공식 참고: [Neon pooled 연결](https://neon.com/docs/connect/connection-pooling), [node-postgres SSL/채널 바인딩](https://node-postgres.com/features/ssl), [Render Express 배포](https://render.com/docs/deploy-node-express-app), [Render Blueprint](https://render.com/docs/blueprint-spec), [Render 무료 요금제 제한](https://render.com/docs/free).
