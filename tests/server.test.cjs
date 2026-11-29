const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server/app.cjs');
const { once } = require('node:events');
async function serve(pool, run) {
  const server = createApp(pool, { error() {} }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve) => server.close(resolve)); }
}
test('잘못된 입력과 JSON은 DB 호출 전에 거절한다', async () => {
  await serve({ query() { throw new Error('DB must not be called'); } }, async (base) => {
    for (const body of [{}, { nickname: 'a' }, { nickname: '공 백' }, { nickname: '<script>' }, { nickname: '가'.repeat(11) }, { nickname: 123 }, { nickname: '정상', playerId: null }]) {
      const response = await fetch(base + '/api/players', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, 'INVALID_INPUT');
    }
    for (const timeMs of [0, -1, 1.5, '1234', null, 86400001]) {
      const response = await fetch(base + '/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ playerId: '00000000-0000-4000-8000-000000000000', timeMs }) });
      assert.equal(response.status, 400);
    }
    for (const [body, status] of [['{', 400], [JSON.stringify({ x: 'a'.repeat(3000) }), 413]]) {
      const response = await fetch(base + '/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      assert.equal(response.status, status);
      assert.equal((await response.json()).error.code, 'INVALID_JSON');
    }
    assert.equal((await fetch(base + '/api/unknown')).status, 404);
    for (const file of ['/.env', '/server/schema.sql', '/package.json', '/tests/game.test.cjs']) assert.equal((await fetch(base + file)).status, 404);
    assert.match(await (await fetch(base)).text(), /RankMaster/);
  });
});
test('DB 장애는 내부 정보 없는 503 JSON으로 응답한다', async () => {
  await serve({ async query() { throw new Error('secret connection string'); } }, async (base) => {
    const response = await fetch(base + '/api/rankings');
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const text = await response.text();
    assert.ok(!text.includes('secret'));
    assert.equal(JSON.parse(text).error.code, 'SERVICE_UNAVAILABLE');
    const health = await fetch(base + '/api/health');
    assert.equal(health.status, 503);
  });
});
test('배포 상태 API는 DB 및 테이블 조회 후에만 정상 응답한다', async () => {
  let queried = false;
  await serve({ async query(sql) {
    assert.equal(sql, 'SELECT 1 FROM players LIMIT 1');
    queried = true;
    return { rows: [] };
  } }, async (base) => {
    const response = await fetch(base + '/api/health');
    assert.equal(response.status, 200);
    assert.equal(queried, true);
    assert.deepEqual(await response.json(), { status: 'ok' });
  });
});
