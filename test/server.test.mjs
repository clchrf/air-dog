import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { server as mock, state } from './mock-claude.mjs';
const { JOBS } = globalThis.AirCore;
let proc, base, out = '';
const start = async (env = {}) => {
  proc?.kill(); out = '';
  const port = 20000 + Math.floor(Math.random() * 20000); base = `http://127.0.0.1:${port}`;
  proc = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: port, ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${mock.address().port}`, ...env } });
  await new Promise(r => { proc.stdout.on('data', d => { out += d; r(); }); proc.stderr.on('data', d => out += d); });
};
before(async () => { await new Promise(r => mock.listen(0, '127.0.0.1', r)); await start(); });
after(() => { proc.kill(); mock.close(); mock.closeAllConnections(); });
const post = (k, b, h = {}) => fetch(`${base}/api/${k}`, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: typeof b === 'string' ? b : JSON.stringify(b) });
const days = Array.from({ length: 14 }, (_, i) => i % 7 > 4 ? {} : { out: 7.17, home: [1, 3].includes(i % 7) ? 20.75 : 18.25, alone: [1, 3].includes(i % 7) ? 13.58 : 11 });
const wish = '想養一隻會撲上來迎接我的黃金，電話 0912-345-678，信箱 a.b@c.com';

test('生出狗，送出的內容遮掉電話和信箱', async () => {
  state.mode = 'ok'; state.calls.length = 0;
  const r = await post('dog', { wish, days, rent: true, secret: '不該送出' }); assert.equal(r.status, 200);
  const g = await r.json(); assert.equal(g.traits.length, 3); assert.equal(g.fear, '打雷');
  const { body, headers } = state.calls[0], sent = JSON.stringify(body);
  assert.equal(body.model, 'claude-opus-5-6'); assert.equal(body.fallbacks, 'default'); assert.match(headers['anthropic-beta'], /server-side-fallback-2026-07-01/);
  assert.ok(!sent.includes('0912') && !sent.includes('a.b@c.com') && !sent.includes('不該送出')); assert.ok(sent.includes('13 小時'));
  assert.ok(!out.includes('黃金'), '紀錄不能留下使用者寫的話');
});
test('演出只會用當天可以發生的情節', async () => {
  const dog = await (await post('dog', { wish, days })).json();
  const plan = [{ d: 4, can: ['late', 'chew'] }, { d: 10, can: ['vet'] }, { d: 5, can: ['不存在'] }];
  const r = await (await post('act', { dog, days, plan, log: [] })).json();
  assert.deepEqual(Object.keys(r), ['4', '10']); assert.equal(r[4].id, 'late'); assert.deepEqual(r[10], { id: 'vet' });
});
test('第 14 天回顧', async () => {
  const dog = await (await post('dog', { wish, days })).json();
  const r = await (await post('end', { dog, log: [{ d: 4, line: '坐在門口', pick: '我們出門了' }], longest: 13, longestDay: 4, gaps: 5, late: ['星期二'] })).json();
  assert.ok(r.gap && r.ask);
});
test('檢查會擋下病名、藥、對話、亂編的數字', () => {
  const i = JOBS.act.clean({ dog: { intro: 'x', traits: ['a'] }, days, plan: [{ d: 4, can: ['late'] }] }), d = l => JOBS.act.check({ days: [{ d: 4, id: 'late', line: l, react: [] }] }, i);
  for (const l of ['「我好餓」', '得了皮膚感染，一直抓', '等了 99 小時', '<b>坐著</b><script>', '長'.repeat(29)]) assert.equal(d(l), null, l);
  assert.equal(d('（坐在門口，看著牽繩）')[4].line, '坐在門口，看著牽繩');
});
test('AI 輸出不合規定、拒答、當機都回錯誤，不會把內容送給使用者', async () => {
  for (const m of ['bad', 'refusal', 'down']) { state.mode = m; assert.equal((await post('dog', { wish, days })).status, 502, m); }
  state.mode = 'ok';
});
test('擋掉別的網站、壞資料、太大的資料、不存在的檔案', async () => {
  assert.equal((await post('dog', { wish }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('dog', { wish }, { origin: 'null' })).status, 403);
  assert.equal((await post('dog', { wish }, { 'content-type': 'text/plain' })).status, 403);
  assert.equal((await post('dog', '{')).status, 400); assert.equal((await post('dog', { wish: '' })).status, 400);
  assert.equal((await post('dog', { wish: 'x'.repeat(20000) })).status, 413);
  for (const p of ['/server.mjs', '/package.json', '/.env', '/../server.mjs']) assert.equal((await fetch(base + p)).status, 404, p);
  assert.equal((await fetch(base + '/')).status, 200);
});
test('有次數上限', async () => { await start({ AIRDOG_PER_HOUR: '1' }); assert.equal((await post('dog', { wish, days })).status, 200); assert.equal((await post('dog', { wish, days })).status, 429); });
test('金鑰錯了：網頁照常開，之後不再打 API', async () => {
  await start(); state.mode = 'auth'; assert.equal((await post('dog', { wish, days })).status, 502);
  assert.deepEqual(await (await fetch(base + '/api/health')).json(), { ai: false }); assert.equal((await post('dog', { wish, days })).status, 503); state.mode = 'ok';
});
