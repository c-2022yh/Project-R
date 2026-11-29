const express = require('express');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const root = path.resolve(__dirname, '..');
function createApp(pool, logger = console) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use(express.json({ limit: '2kb' }));
  // Render 배포 상태 확인: DB 연결과 테이블 준비가 모두 되어야 200을 반환한다.
  app.get('/api/health', async (req, res) => {
    await pool.query('SELECT 1 FROM players LIMIT 1');
    res.json({ status: 'ok' });
  });
  const invalid = (res, message) => res.status(400).json({ error: { code: 'INVALID_INPUT', message } });
  app.post('/api/players', async (req, res) => {
    const { nickname, playerId } = req.body || {};
    if (typeof nickname !== 'string' || !/^[가-힣a-zA-Z0-9]{2,10}$/.test(nickname) ||
        (playerId !== undefined && (typeof playerId !== 'string' || !uuid.test(playerId)))) {
      return invalid(res, '닉네임은 한글·영문·숫자 2~10자, 참가자 ID는 UUID여야 합니다.');
    }
    // 닉네임은 고유키가 아니다. ID와 닉네임이 일치할 때 기존 참가자를 재사용한다.
    if (playerId) {
      const result = await pool.query('SELECT id, nickname, best_time_ms, achieved_at FROM players WHERE id = $1', [playerId]);
      if (!result.rowCount) return res.status(404).json({ error: { code: 'PLAYER_NOT_FOUND', message: '저장된 참가자가 없습니다. 새 참가자로 시작해주세요.' } });
      if (result.rows[0].nickname !== nickname) return res.status(409).json({ error: { code: 'NICKNAME_MISMATCH', message: '참가자 닉네임이 일치하지 않습니다.' } });
      return res.json({ player: result.rows[0] });
    }
    const result = await pool.query('INSERT INTO players (id, nickname) VALUES ($1, $2) RETURNING id, nickname, best_time_ms, achieved_at', [randomUUID(), nickname]);
    res.status(201).json({ player: result.rows[0] });
  });
  app.post('/api/records', async (req, res) => {
    const { playerId, timeMs } = req.body || {};
    if (typeof playerId !== 'string' || !uuid.test(playerId) || !Number.isInteger(timeMs) || timeMs < 1 || timeMs > 86400000) {
      return invalid(res, '참가자 ID와 1~86400000 범위의 정수 밀리초 기록을 보내주세요.');
    }
    // UPDATE의 행 잠금 안에서 최신 기록과 비교한다. 동시 요청도 최솟값만 남는다.
    // 동률과 재전송은 달성 시각을 유지한다. 시각은 서버 DB에서 생성한다.
    const result = await pool.query(`UPDATE players SET
      achieved_at = CASE WHEN best_time_ms IS NULL OR $2 < best_time_ms THEN clock_timestamp() ELSE achieved_at END,
      best_time_ms = CASE WHEN best_time_ms IS NULL OR $2 < best_time_ms THEN $2 ELSE best_time_ms END
      WHERE id = $1 RETURNING id, nickname, best_time_ms, achieved_at`, [playerId, timeMs]);
    if (!result.rowCount) return res.status(404).json({ error: { code: 'PLAYER_NOT_FOUND', message: '참가자를 찾을 수 없습니다.' } });
    res.json({ player: result.rows[0] });
  });
  app.get('/api/rankings', async (req, res) => {
    const result = await pool.query(`SELECT id, nickname, best_time_ms, achieved_at FROM players
      WHERE best_time_ms IS NOT NULL ORDER BY best_time_ms, achieved_at, id`);
    res.json({ rankings: result.rows.map((player, index) => ({ rank: index + 1, ...player })) });
  });
  app.use('/api', (req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: '없는 API입니다.' } }));
  // .env와 서버 소스가 노출되지 않도록 공개 파일만 허용한다.
  for (const file of ['index.html', 'css/style.css', 'js/game.js', 'js/app.js']) {
    app.get(file === 'index.html' ? ['/', '/index.html'] : `/${file}`, (req, res) => res.sendFile(path.join(root, file)));
  }
  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      return res.status(error.status).json({ error: { code: 'INVALID_JSON', message: 'JSON 형식과 요청 크기(2KB)를 확인해주세요.' } });
    }
    logger.error('API database error:', error.code || error.name);
    res.status(503).json({ error: { code: 'SERVICE_UNAVAILABLE', message: '서버 또는 DB에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.' } });
  });
  return app;
}
module.exports = { createApp };
