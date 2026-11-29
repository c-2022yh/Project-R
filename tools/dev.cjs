const fs = require('node:fs/promises');
const path = require('node:path');
const { localPostgres } = require('./local-postgres.cjs');
const { createPool } = require('../server/db.cjs');
const { createApp } = require('../server/app.cjs');
async function main() {
  const pg = await localPostgres(path.resolve(__dirname, '../tmp/development-db'), Number(process.env.LOCAL_DB_PORT || 55432));
  await pg.start();
  let pool;
  try {
    await pg.ensureDatabase('rankmaster');
    pool = createPool(pg.url('rankmaster'));
    await pool.query(await fs.readFile(path.resolve(__dirname, '../server/schema.sql'), 'utf8'));
    const server = createApp(pool).listen(Number(process.env.PORT || 4173), '0.0.0.0', () => {
      console.log(`RankMaster 개발 서버: http://localhost:${server.address().port}`);
      console.log('실제 PostgreSQL 사용 · 데이터: tmp/development-db · 종료: Ctrl+C');
    });
    let closing = false;
    async function shutdown() {
      if (closing) return;
      closing = true;
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
      await pg.stop();
    }
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => shutdown().catch(console.error));
    server.on('error', async (error) => { console.error(error.message); await shutdown(); process.exitCode = 1; });
  } catch (error) { await pool?.end(); await pg.stop(); throw error; }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
