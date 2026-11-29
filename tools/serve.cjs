require('dotenv').config({ quiet: true });
const { createApp } = require('../server/app.cjs');
const { createPool } = require('../server/db.cjs');
try {
  const pool = createPool();
  pool.on('error', (error) => console.error('DB 연결 오류:', error.code));
  const server = createApp(pool).listen(Number(process.env.PORT || 4173), process.env.HOST || '0.0.0.0', () => {
    console.log(`RankMaster: http://localhost:${server.address().port}`);
  });
  server.on('error', async (error) => { console.error(error.message); await pool.end(); process.exitCode = 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
    server.close(async () => { await pool.end(); process.exit(0); });
  });
} catch (error) { console.error(error.message); process.exitCode = 1; }
