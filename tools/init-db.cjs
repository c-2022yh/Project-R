require('dotenv').config({ quiet: true });
const fs = require('node:fs/promises');
const path = require('node:path');
const { createPool } = require('../server/db.cjs');
async function main() {
  const pool = createPool();
  try {
    await pool.query(await fs.readFile(path.join(__dirname, '../server/schema.sql'), 'utf8'));
    console.log('RankMaster 테이블 준비 완료');
  } finally { await pool.end(); }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
