require('dotenv').config({ quiet: true });
const { createPool } = require('../server/db.cjs');
async function main() {
  const pool = createPool();
  try {
    // 조회만 수행한다. 운영 기록이나 참가자를 생성·삭제하지 않는다.
    await pool.query('SELECT 1 FROM players LIMIT 1');
    console.log('PostgreSQL 연결 및 players 테이블 확인 완료');
  } finally { await pool.end(); }
}
main().catch((error) => {
  console.error('DB 확인 실패:', error.code || 'CONFIG_OR_CONNECTION_ERROR');
  console.error('DATABASE_URL 설정과 DB 상태를 확인하고 npm run db:init을 실행해주세요.');
  process.exitCode = 1;
});
