const { Pool } = require('pg');
function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL을 설정해주세요.');
  // Neon pooled URL의 DB 이름(neondb)과 SSL 옵션을 그대로 사용한다.
  // 앱 측 연결 수도 제한하고, 서버가 지원하면 SCRAM 채널 바인딩을 사용한다.
  return new Pool({ connectionString, max: 5, enableChannelBinding: true,
    connectionTimeoutMillis: 5000, query_timeout: 10000 });
}
module.exports = { createPool };
