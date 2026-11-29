const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { createPool } = require('../server/db.cjs');
const execute = promisify(execFile);

// 개발/검증용 실제 PostgreSQL 바이너리. 운영 서버에서는 DATABASE_URL만 사용한다.
async function localPostgres(directory, port) {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const platform = { win32: 'windows', darwin: 'darwin', linux: 'linux' }[process.platform];
  if (!platform) throw new Error('지원하지 않는 로컬 DB 운영체제입니다. 일반 PostgreSQL을 사용해주세요.');
  const { pg_ctl } = await import(`@embedded-postgres/${platform}-${process.arch}`);
  await fs.mkdir(directory, { recursive: true });
  try { await fs.access(path.join(directory, 'PG_VERSION')); }
  catch {
    const pg = new EmbeddedPostgres({ databaseDir: directory, user: 'rankmaster', password: 'local_test_only', port,
      persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog() {} });
    await pg.initialise();
  }
  let running = false;
  async function isRunning() {
    try { await execute(pg_ctl, ['-D', directory, 'status'], { windowsHide: true }); return true; }
    catch (error) { if (error.code === 3) return false; throw error; }
  }
  async function start() {
    // Windows에서 npm이 부모 프로세스를 먼저 종료한 경우에도 같은 개발 DB를 재사용한다.
    if (await isRunning()) { running = true; return; }
    await execute(pg_ctl, ['-D', directory, '-l', path.join(directory, 'server.log'), '-w', '-t', '15', 'start', '-o', `-h 127.0.0.1 -p ${port}`], { windowsHide: true, timeout: 20000 });
    running = true;
  }
  async function stop() {
    if (!running && !(await isRunning())) return;
    await execute(pg_ctl, ['-D', directory, '-m', 'fast', '-w', '-t', '15', 'stop'], { windowsHide: true, timeout: 20000 });
    running = false;
  }
  function url(database) { return `postgresql://rankmaster:local_test_only@127.0.0.1:${port}/${database}`; }
  async function ensureDatabase(database) {
    if (!/^[a-z_]+$/.test(database)) throw new Error('잘못된 로컬 DB 이름');
    const pool = createPool(url('postgres'));
    try {
      const found = await pool.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
      if (!found.rowCount) await pool.query(`CREATE DATABASE "${database}"`);
    } finally { await pool.end(); }
  }
  return { start, stop, url, ensureDatabase };
}
module.exports = { localPostgres };
