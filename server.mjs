// 空氣狗的小後端：送出網頁檔案，並把固定的幾種工作交給 Claude。
// 金鑰只留在這裡。瀏覽器只能送 core.js 裡列出的欄位，不能自己帶提示詞。
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import './core.js';
import './try/try-core.js';

const { RULES } = globalThis.AirCore, JOBS = { ...globalThis.AirCore.JOBS, ...globalThis.AirTry.JOBS };
const PORT = Number(process.env.PORT || 5180), HOST = process.env.HOST || '127.0.0.1';
const MODEL = process.env.AIRDOG_MODEL || 'claude-opus-5-6';
const PER_HOUR = Number(process.env.AIRDOG_PER_HOUR || 40);   // 每個來源每小時幾次
const PER_DAY = Number(process.env.AIRDOG_PER_DAY || 800);    // 全站每天幾次，避免帳單失控

let client = null;
try { client = new Anthropic({ timeout: 45_000, maxRetries: 1 }); } catch { /* 沒有登入也沒有金鑰：網頁照常開，用固定劇本 */ }
let ready = null; // null 還不知道、true 可以用、false 登入有問題

const FILES = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/core.js': ['core.js', 'text/javascript'],
  '/try/': ['try/index.html', 'text/html'], '/try/try-core.js': ['try/try-core.js', 'text/javascript'], '/try/nights.js': ['try/nights.js', 'text/javascript'], '/try/room.js': ['try/room.js', 'text/javascript'] };
const dir = fileURLToPath(new URL('.', import.meta.url));
const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };

const hits = new Map(); let day = '', total = 0;
function allowed(ip) {
  const now = Date.now(), today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; total = 0; hits.clear(); }
  const h = (hits.get(ip) || []).filter(t => now - t < 36e5);
  if (h.length >= PER_HOUR || total >= PER_DAY) return false;
  h.push(now); hits.set(ip, h); total++; return true;
}
async function readBody(req, cap = 16_384) {
  let size = 0; const parts = [];
  for await (const c of req) { size += c.length; if (size <= cap) parts.push(c); else if (size > cap * 4) break; } // 稍微超過就讀完再拒絕，連線才能繼續用
  if (size > cap) throw new RangeError('too big');
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

async function run(kind, input) {
  const job = JOBS[kind];
  const r = await client.beta.messages.create({
    model: MODEL,
    max_tokens: job.max,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: job.rules || RULES, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: input.image ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: input.image } }, { type: 'text', text: job.prompt(input) }] : job.prompt(input) }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: job.schema } },
  });
  if (r.stop_reason !== 'end_turn') return { why: r.stop_reason };
  const text = r.content.filter(b => b.type === 'text').at(-1)?.text;
  let out; try { out = JSON.parse(text); } catch { return { why: 'json' }; }
  const data = job.check(out, input);
  return data ? { data, usage: r.usage } : { why: 'check' };
}

http.createServer(async (req, res) => {
  if (!URL.canParse(req.url, 'http://x')) return send(res, 400, { error: 'bad_request' });
  const url = new URL(req.url, 'http://x');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'no-referrer');
  if (req.method === 'GET' && FILES[url.pathname]) {
    const [f, type] = FILES[url.pathname];
    res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-cache' });
    return res.end(await readFile(dir + f));
  }
  if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, { ai: !!client && ready !== false });
  const kind = url.pathname.match(/^\/api\/(dog|act|end|look|play|guess)$/)?.[1];
  if (!kind || req.method !== 'POST') return send(res, 404, { error: 'not_found' });
  // 只收同一個網站送來的 JSON，別的網頁不能借用這個後端
  const origin = req.headers.origin, same = !origin || (URL.canParse(origin) && new URL(origin).host === req.headers.host);
  if (!/^application\/json\b/.test(req.headers['content-type'] || '') || !same) return send(res, 403, { error: 'forbidden' });
  if (!client || ready === false) return send(res, 503, { error: 'no_ai' });
  let input;
  try { input = JOBS[kind].clean(await readBody(req, JOBS[kind].cap)); } catch (e) { return send(res, e instanceof RangeError ? 413 : 400, { error: 'bad_request' }); }
  if (!input) return send(res, 400, { error: 'bad_request' });
  const ip = (process.env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim()) || req.socket.remoteAddress;
  if (!allowed(ip)) return send(res, 429, { error: 'busy' });
  const t0 = Date.now();
  try {
    const { data, why, usage } = await run(kind, input);
    // 紀錄只留種類、時間和用量，不留使用者寫的話
    console.log(`${kind} ${data ? 'ok' : why} ${Date.now() - t0}ms${usage ? ` in=${usage.input_tokens} out=${usage.output_tokens}` : ''}`);
    if (data) ready = true;
    return data ? send(res, 200, data) : send(res, 502, { error: 'unusable' });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { ready = false; console.error('Claude 登入或金鑰有問題，先改用固定劇本。修好後重新啟動。'); }
    else if (e instanceof Anthropic.RateLimitError) console.error(`${kind} 太多次，稍後再試`);
    else if (e instanceof Anthropic.APIConnectionError) console.error(`${kind} 連不到 Claude`);
    else if (e instanceof Anthropic.APIError) console.error(`${kind} API ${e.status}: ${e.message}`);
    else { ready = false; console.error(`${kind} 沒有可用的 Claude 登入，改用固定劇本：${e?.message}`); }
    return send(res, 502, { error: 'ai_failed' });
  }
}).listen(PORT, HOST, () => console.log(`空氣狗在 http://${HOST}:${PORT}${client ? '' : '（沒有 Claude 登入，使用固定劇本）'}`));
