require('dotenv').config({ quiet: true });
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { once } = require('node:events');
const { createApp } = require('../server/app.cjs');
const { createPool } = require('../server/db.cjs');

test('실제 PostgreSQL: 참가자·최고기록·동시성·동률·재시작', { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL 없음: 실제 DB 검증 미실행' }, async (t) => {
  // 이 파일은 지정한 테스트 DB의 players 테이블을 비운다. 운영 DB 사용 금지.
  assert.notEqual(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL, '운영 DATABASE_URL과 다른 테스트 DB를 지정해주세요.');
  const pool = createPool(process.env.TEST_DATABASE_URL);
  let server;
  let base;
  async function start() {
    server = createApp(pool).listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;
  }
  async function stop() { await new Promise((resolve) => server.close(resolve)); }
  async function post(route, body, status = 200) {
    const response = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(response.status, status);
    return response.json();
  }
  const rankings = async () => (await (await fetch(base + '/api/rankings')).json()).rankings;
  let first, second;
  try {
    await pool.query(await fs.readFile(path.join(__dirname, '../server/schema.sql'), 'utf8'));
    await pool.query('TRUNCATE players');
    await start();
    assert.equal((await fetch(base + '/api/health')).status, 200);
    await t.test('같은 닉네임의 참가자 분리와 기존 ID 재사용', async () => {
      first = (await post('/api/players', { nickname: '테스터' }, 201)).player;
      second = (await post('/api/players', { nickname: '테스터' }, 201)).player;
      assert.notEqual(first.id, second.id);
      assert.equal((await post('/api/players', { nickname: '테스터', playerId: first.id })).player.id, first.id);
      await post('/api/players', { nickname: '다른이름', playerId: first.id }, 409);
      assert.deepEqual(await rankings(), []);
    });
    await t.test('빠른 기록 갱신, 느린/동일 기록과 달성 시각 유지', async () => {
      await post('/api/records', { playerId: first.id, timeMs: 20000 });
      const best = (await post('/api/records', { playerId: first.id, timeMs: 10000 })).player;
      for (const timeMs of [30000, 10000]) {
        const kept = (await post('/api/records', { playerId: first.id, timeMs })).player;
        assert.equal(kept.best_time_ms, 10000);
        assert.equal(kept.achieved_at, best.achieved_at);
      }
    });
    await t.test('동시 제출 30건 후 최솟값 유지', async () => {
      await Promise.all(Array.from({ length: 30 }, (_, i) => post('/api/records', { playerId: first.id, timeMs: 9000 - i * 100 })));
      assert.equal((await rankings())[0].best_time_ms, 6100);
    });
    await t.test('동률은 먼저 달성한 참가자 우선, 미완료 참가자는 제외', async () => {
      await post('/api/records', { playerId: second.id, timeMs: 6100 });
      await post('/api/players', { nickname: '미완료' }, 201);
      let rows = await rankings();
      assert.deepEqual(rows.map((r) => r.id), [first.id, second.id]);
      assert.deepEqual(rows.map((r) => r.rank), [1, 2]);
      await post('/api/records', { playerId: second.id, timeMs: 5000 });
      rows = await rankings();
      assert.deepEqual(rows.map((r) => r.id), [second.id, first.id]);
    });
    await t.test('존재하지 않는 참가자와 잘못된 입력', async () => {
      await post('/api/records', { playerId: '00000000-0000-4000-8000-000000000000', timeMs: 1000 }, 404);
      await post('/api/players', { playerId: '00000000-0000-4000-8000-000000000000', nickname: '없음' }, 404);
      await post('/api/records', { playerId: first.id, timeMs: 0 }, 400);
      await post('/api/records', { playerId: 'bad', timeMs: 1000 }, 400);
    });
    await t.test('Express 서버를 종료 후 다시 열어도 기록 유지', async () => {
      const before = await rankings();
      await stop();
      await start();
      assert.deepEqual(await rankings(), before);
    });
  } finally {
    if (server?.listening) await stop();
    await pool.end();
  }
});
