const fs = require('node:fs/promises');
const path = require('node:path');
const { localPostgres } = require('./local-postgres.cjs');
async function main() {
  const directory = path.resolve(__dirname, '../tmp/development-db');
  try { await fs.access(path.join(directory, 'PG_VERSION')); }
  catch { console.log('생성된 개발 DB가 없습니다.'); return; }
  const pg = await localPostgres(directory, Number(process.env.LOCAL_DB_PORT || 55432));
  await pg.stop();
  console.log('로컬 개발 DB 종료 완료 (데이터 유지)');
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
