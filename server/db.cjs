const { Pool } = require('pg');
function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL을 설정해주세요.');
  return new Pool({ connectionString, connectionTimeoutMillis: 5000, query_timeout: 10000 });
}
module.exports = { createPool };
