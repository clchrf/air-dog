import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import '../try/try-core.js';
import { server as mock, state } from './mock-claude.mjs';
const { JOBS } = globalThis.AirTry;
let proc, base, out = '';
before(async () => {
  await new Promise(r => mock.listen(0, '127.0.0.1', r));
  const port = 10000 + Math.floor(Math.random() * 9000); base = `http://127.0.0.1:${port}`;
  proc = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: port, ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${mock.address().port}` } });
  await new Promise(r => { proc.stdout.on('data', d => { out += d; r(); }); proc.stderr.on('data', d => out += d); });
});
after(() => { proc.kill(); mock.close(); mock.closeAllConnections(); });
const post = (k, b) => fetch(`${base}/api/${k}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
const photo = 'data:image/jpeg;base64,' + 'A'.repeat(200_000);
const ctx = { secret: { what: '濕雨傘', truth: '牠怕濕雨傘', calm: '收起來' }, scene: '你剛到家', spots: ['書桌底下', '椅子'], log: [{ text: '', line: '坐著', place: 'floor' }] };
test('照片送得出去，紀錄不留照片', async () => {
  state.mode = 'ok'; state.calls.length = 0;
  const g = await (await post('look', { photo })).json(); assert.equal(g.ok, true); assert.equal(g.spots.length, 3);
  const c = state.calls[0].body.messages[0].content; assert.equal(c[0].source.media_type, 'image/jpeg'); assert.equal(c[1].type, 'text'); assert.ok(!out.includes('AAAA'));
});
test('不是照片、太大的照片都不收', async () => {
  for (const p of ['', 'data:image/svg+xml;base64,AAAA', 'https://a.b/c.jpg', 'data:image/jpeg;base64,AA AA']) assert.equal((await post('look', { photo: p })).status, 400, p);
  assert.equal((await post('look', { photo: photo + 'A'.repeat(1_000_000) })).status, 413);
  assert.equal((await post('play', { ...ctx, text: 'x'.repeat(20_000) })).status, 413);
});
test('照片裡沒有地方可以站', async () => { state.mode = 'noroom'; assert.deepEqual(await (await post('look', { photo })).json(), { ok: false }); state.mode = 'ok'; });
test('反應說破原因時，換成普通的動作', async () => {
  state.mode = 'bad'; const r = await (await post('play', { ...ctx, text: '蹲下來' })).json(); state.mode = 'ok';
  assert.deepEqual(r, { line: '坐著，看著你', pose: 'sit', place: 'floor', face: 'left', snd: 'none' });
});
test('原因是生病就不用', async () => { state.mode = 'bad'; assert.equal((await post('look', { photo })).status, 502); state.mode = 'ok'; });
test('你寫的電話不會送出去，猜測有對照結果', async () => {
  state.calls.length = 0; await post('play', { ...ctx, text: '打給 0912-345-678' }); assert.ok(!JSON.stringify(state.calls[0].body).includes('0912'));
  const g = await (await post('guess', { ...ctx, guess: '在氣我' })).json(); assert.equal(g.hit, 'no'); assert.ok(g.clue && g.card);
  assert.equal((await post('guess', { ...ctx, guess: ' ' })).status, 400);
});
test('位置超出範圍會被拉回來', () => { const g = JOBS.look.check({ ok: true, spots: [{ name: '門', x: 400, y: -9, w: 0, h: 999 }, { name: '椅子' }], floor: { x: 0, y: 10, h: 90 }, scene: '你剛到家', secret: ctx.secret, open: {} }); assert.deepEqual(g.floor, { x: 12, y: 45, h: 46 }); assert.equal(g.spots[0].x, 97); });
test('試玩頁的檔案', async () => { for (const p of ['/try/', '/try/try-core.js', '/try/nights.js', '/try/room.js']) assert.equal((await fetch(base + p)).status, 200, p); });
