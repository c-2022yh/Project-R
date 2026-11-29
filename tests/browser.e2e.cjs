const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { once } = require('node:events');
const { createApp } = require('../server/app.cjs');
const { createPool } = require('../server/db.cjs');
async function main() {
  if (!process.env.TEST_DATABASE_URL) throw new Error('별도 TEST_DATABASE_URL이 필요합니다.');
  const pool = createPool(process.env.TEST_DATABASE_URL);
  const server = createApp(pool).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  const errors = [];
  try {
    browser = await chromium.launch({ headless: true });
    const desktop = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const notebook = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const pages = await Promise.all([desktop, mobile, notebook].map(async (context) => {
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(base);
      return page;
    }));
    const [pc, phone, laptop] = pages;
    await fs.mkdir('test-results', { recursive: true });
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      await page.locator('#nickname').fill(['컴퓨터', '스마트폰', '노트북'][i]);
      await page.locator('#start-button').click();
      await page.locator('#board').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#board button').count(), 25);
      if (i === 1) {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await page.screenshot({ path: 'test-results/mobile-game.png', fullPage: true });
      }
      for (let n = 1; n <= 25; n++) await page.locator(`[data-number="${n}"]`).click();
      await page.waitForFunction(() => document.getElementById('save-status').textContent === '저장 완료');
      assert.match(await page.locator('#personal-best').innerText(), /\d+\.\d{3}초/);
    }
    console.log('PASS 데스크톱·스마트폰·노트북 크기 독립 브라우저 3명 실제 게임 완료/공통 DB 저장');
    const idBefore = await pc.evaluate(() => JSON.parse(localStorage.getItem('rankmaster.v1')).players['컴퓨터']);
    await pc.reload();
    await pc.locator('#start-button').click();
    await pc.locator('#board').waitFor({ state: 'visible' });
    const idAfter = await pc.evaluate(() => JSON.parse(localStorage.getItem('rankmaster.v1')).players['컴퓨터']);
    assert.equal(idBefore, idAfter);
    await pc.locator('#exit-button').click();
    console.log('PASS 새로고침 후 참가자 ID 재사용');

    let calls = 0;
    pc.on('request', (req) => { if (req.url().endsWith('/api/rankings')) calls++; });
    await pc.locator('#nav-ranking-button').click();
    await pc.waitForFunction(() => document.getElementById('ranking-body').textContent.includes('스마트폰'));
    const added = (await (await laptop.request.post(base + '/api/players', { data: { nickname: '새참가자' } })).json()).player;
    await laptop.request.post(base + '/api/records', { data: { playerId: added.id, timeMs: 1234 } });
    await pc.waitForFunction(() => document.getElementById('ranking-body').textContent.includes('새참가자'));
    await pc.waitForTimeout(2300);
    assert.ok(calls >= 2);
    for (const nickname of ['컴퓨터', '스마트폰', '노트북']) assert.ok((await pc.locator('#ranking-body').innerText()).includes(nickname));
    await pc.screenshot({ path: 'test-results/desktop-ranking.png', fullPage: true });
    await pc.locator('#ranking-home-button').click();
    const stopped = calls;
    await pc.waitForTimeout(2300);
    assert.equal(calls, stopped);
    console.log('PASS 랭킹 공통 조회, 약 2초 갱신, 화면 이탈 후 중단');

    await phone.route('**/api/records', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { message: '테스트 저장 장애' } }) }));
    await phone.locator('#retry-button').click();
    await phone.locator('#board').waitFor({ state: 'visible' });
    for (let n = 1; n <= 25; n++) await phone.locator(`[data-number="${n}"]`).click();
    await phone.waitForFunction(() => document.getElementById('save-status').textContent.includes('저장 실패'));
    await phone.screenshot({ path: 'test-results/mobile-retry.png', fullPage: true });
    const pendingBefore = await phone.evaluate(() => JSON.parse(localStorage.getItem('rankmaster.v1')).pending);
    assert.equal(pendingBefore.length, 1);
    await phone.reload();
    await phone.waitForFunction(() => document.getElementById('pending-message').textContent.includes('저장 실패'));
    await phone.unroute('**/api/records');
    await phone.locator('#resend-button').click();
    await phone.locator('#pending-panel').waitFor({ state: 'hidden' });
    assert.equal(await phone.evaluate(() => JSON.parse(localStorage.getItem('rankmaster.v1')).pending.length), 0);
    console.log('PASS 저장 장애·새로고침 후 미전송 기록 유지·재플레이 없이 재전송');

    const extra = await browser.newContext();
    const same = await extra.newPage();
    await same.goto(base);
    await same.locator('#nickname').fill('컴퓨터');
    await same.locator('#start-button').click();
    await same.locator('#game-screen').waitFor({ state: 'visible' });
    assert.notEqual(await same.evaluate(() => JSON.parse(localStorage.getItem('rankmaster.v1')).players['컴퓨터']), idBefore);
    await same.locator('#exit-button').click();
    await same.route('**/api/players', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { message: '테스트 등록 장애' } }) }));
    await same.locator('#start-button').click();
    await same.waitForFunction(() => document.getElementById('nickname-error').textContent.includes('시작 실패'));
    assert.equal(await same.locator('#game-screen').isHidden(), true);
    console.log('PASS 동일 닉네임 별도 브라우저는 다른 ID, 등록 실패 시 게임 시작 방지');
    assert.deepEqual(errors, []);
    console.log('PASS 브라우저 JavaScript 오류 없음');
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
