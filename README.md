# Project-R · RankMaster

## 프로젝트 소개

"랭킹에 도전하세요"
자바스크립트 기반 숫자 순서 웹 게임입니다.

닉네임을 입력하고 3초 카운트다운이 끝나면, 무작위로 배치된 5×5 숫자판에서 1부터 25까지 순서대로 선택합니다. 완료 시간을 측정하고 참가자별 최고 기록을 공통 랭킹에 표시합니다. PC·노트북·스마트폰에서 플레이할 수 있습니다.

HTML·CSS·JavaScript로 화면을 만들고, Node.js·Express로 서버를 구성했습니다. 기록은 PostgreSQL에 저장하며 배포는 Render, 운영 DB는 Neon을 사용하도록 구성되어 있습니다.

## 접속 방법

- **게임 배포 주소:** https://project-r-0bov.onrender.com/
- **GitHub 저장소:** https://github.com/c-2022yh/Project-R

로컬에서 실행하려면 Node.js 22 이상을 설치하고 프로젝트 폴더에서 다음 명령을 실행합니다. Windows PowerShell에서는 `npm` 대신 `npm.cmd`를 사용할 수 있습니다.

```bash
npm ci
npm run dev
```

서버가 실행되면 브라우저에서 [http://localhost:4173](http://localhost:4173)에 접속합니다. 이 명령은 별도의 로컬 개발 DB를 준비하므로 Neon 접속 정보 없이 실행할 수 있습니다.

## 파일별 역할

| 파일 | 역할 |
| --- | --- |
| `index.html` | 시작·게임·결과·랭킹 화면 구성 |
| `css/style.css` | 화면 디자인과 모바일 대응 |
| `js/game.js` | 숫자 섞기, 순서 판정, 게임 상태와 시간 측정 |
| `js/app.js` | 화면 전환, 참가자 등록, 기록 전송·재전송, 랭킹 갱신 |
| `server/app.cjs` | 게임 파일 제공, 참가자·기록·랭킹 API와 서버 상태 확인 |
| `server/db.cjs` | `DATABASE_URL` 환경변수를 이용한 PostgreSQL 연결 |
| `server/schema.sql` | 참가자·최고 기록을 저장하는 테이블과 인덱스 정의 |
| `tools/serve.cjs` | 서비스용 서버 실행 (`npm start`) |
| `tools/init-db.cjs` | DB 테이블 생성 (`npm run db:init`) |
| `tools/check-db.cjs` | DB 연결·테이블 확인 (`npm run db:check`) |
| `tools/dev.cjs` | 로컬 개발 DB와 게임 서버 실행 (`npm run dev`) |
| `tools/local-postgres.cjs` | 로컬 PostgreSQL 준비·시작·종료 지원 |
| `tools/stop-local-db.cjs` | 로컬 개발 DB 종료 (`npm run dev:db:stop`) |
| `package.json` | 사용 패키지와 실행 명령 정의 |
| `package-lock.json` | 설치할 패키지 버전 고정 |
| `.env.example` | DB 접속 주소와 서버 환경변수 설정 예시 |
| `.node-version` | 배포 환경에서 사용할 Node.js 버전 지정 |
| `render.yaml` | Render 서버 배포 설정 |
| `.gitignore` | 비밀 설정·로컬 DB·생성 파일을 GitHub에서 제외 |
