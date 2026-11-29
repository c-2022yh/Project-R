const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const net = require('node:net');
const { createPool } = require('../server/db.cjs');
const { localPostgres } = require('./local-postgres.cjs');
async function run(args, env) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ...env } });
    child.on('error', reject);
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`검증 프로세스 종료: ${code}`)));
  });
}
async function main() {
  await fs.mkdir(path.resolve(__dirname, '../tmp'), { recursive: true });
  const directory = await fs.mkdtemp(path.resolve(__dirname, '../tmp/pg-'));
  // 테스트마다 빈 포트를 사용해 기존 개발 DB와 충돌하지 않는다.
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const pg = await localPostgres(directory, port);
  try {
    await pg.start();
    await pg.ensureDatabase('rankmaster_test');
    const connection = pg.url('rankmaster_test');
    console.log('실제 PostgreSQL 로컬 테스트 시작');
    await run(['--test', 'tests/game.test.cjs', 'tests/server.test.cjs', 'tests/db.test.cjs'], { TEST_DATABASE_URL: connection });
    await run(['tests/browser.e2e.cjs'], { TEST_DATABASE_URL: connection });
    let pool = createPool(connection);
    const before = (await pool.query('SELECT * FROM players ORDER BY id')).rows;
    await pool.end();
    await pg.stop();
    await pg.start();
    pool = createPool(connection);
    const after = (await pool.query('SELECT * FROM players ORDER BY id')).rows;
    await pool.end();
    require('node:assert/strict').deepEqual(after, before);
    console.log(`PASS PostgreSQL 프로세스 재시작 후 ${after.length}명 데이터 유지`);
  } finally {
    await pg.stop();
    console.log('테스트 DB 보관 경로: ' + directory);
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
