// 測試用的假 Claude API。MODE: ok、bad（輸出不合規定）、down（500）、auth（401）、slow
import http from 'node:http';
import '../core.js';
const { EVENTS } = globalThis.AirCore;
export const state = { mode: 'ok', calls: [] };
const DOG = { intro: '一聽到鑰匙聲就衝到門口的狗', traits: ['黏人', '力氣大', '閒不下來'], fear: '打雷', habit: '會叼著你的襪子走來走去', want: '你想要下班時有狗撲上來迎接', real: '你每週二和週四很晚才到家，牠要自己等 13 小時', drive: { energy: 5, cling: 5, nerve: 3, voice: 4 } };
const LOOK = { ok: true, spots: [{ name: '書桌底下', kind: 'hide', x: 24, y: 57, w: 40, h: 34 }, { name: '那條電線', kind: 'chew', x: 72, y: 65, w: 46, h: 6 }, { name: '木頭椅子', kind: 'sniff', x: 7, y: 66, w: 16, h: 36 }], floor: { x: 64, y: 84, h: 30 }, away: { x: 82, y: 72 }, scene: '你剛到家，外面在下雨，手上有一把濕雨傘', secret: { what: '濕雨傘', truth: '牠怕你手上那把會突然打開的雨傘', calm: '把雨傘拿出去，或放到牠看不到的地方' }, open: { line: '停在桌子旁邊，眼睛一直看著你的手', pose: 'sit', place: 'floor', face: 'left', snd: 'jingle' } };
const PLAYS = [{ line: '往後退兩步，耳朵貼平', pose: 'walk', place: 'away', face: 'left', snd: 'none' }, { line: '鑽到桌子底下，只看著門邊', pose: 'lie', place: 'spot1', face: 'left', snd: 'whine' }, { line: '慢慢走過來，聞了聞你的手', pose: 'walk', place: 'near', face: 'left', snd: 'jingle' }];
let turn = 0;
function answer(c) {
  const p = typeof c === 'string' ? c : c.find(x => x.type === 'text').text;
  if (p.includes('- spots：')) return state.mode === 'bad' ? { ...LOOK, secret: { what: '', truth: '牠生病了', calm: '' } } : state.mode === 'noroom' ? { ...LOOK, ok: false } : LOOK;
  if (p.includes('<do>')) return state.mode === 'bad' ? { line: '牠很害怕，因為討厭雨傘', pose: 'sit', place: 'spot4', face: 'x', snd: 'none' } : PLAYS[turn++ % 3];
  if (p.includes('<guess>')) return { hit: 'no', clue: '你把雨傘放下的時候，牠才往前走了一步', card: '看到濕雨傘會往後退，收起來就會靠近', end: { line: '趴在你腳邊，呼吸變慢了', pose: 'lie', place: 'near', face: 'left', snd: 'sigh' } };
  if (p.includes('- drive：')) return state.mode === 'bad' ? { ...DOG, real: '牠可能有分離焦慮症，建議用藥 5 公克' } : DOG;
  if (p.includes('- react：')) {
    const seen = new Set();
    const days = [...p.matchAll(/第 (\d+) 天 星期.：.*\n  可以發生：(.+)/g)].map(([, d, c]) => {
      const can = c.split('、'), id = can.find(k => ['greet', 'chew', 'thunder', 'late', 'bark', 'dodge', 'hide', 'dusk'].includes(k) && !seen.has(k)) || can.at(-1); seen.add(id); const e = EVENTS[id];
      return e.fix ? { d: +d, id, line: '', see: '', why: '', react: [] } : { d: +d, id, line: state.mode === 'bad' ? '「我好餓」牠說' : `叼著你的襪子，${id === 'late' ? '坐在門口' : '看著你'}`, see: '你回來的腳步聲', why: '你想要迎接，牠先等了一整天', react: e.ch.map((_, i) => ['把襪子放在你腳上', '慢慢走回墊子'][i]) };
    });
    return { days };
  }
  return { gap: '你想像的是一開門就有狗撲上來。這兩個星期，第 4 天牠等了 13 小時，你到家時牠坐在門口，看著牽繩。', ask: '我一個人住，星期二和星期四很晚才到家。我想認識一隻可以自己休息、也喜歡有人陪的狗。' };
}
export const server = http.createServer(async (req, res) => {
  let b = ''; for await (const c of req) b += c;
  const body = JSON.parse(b || '{}'); state.calls.push({ url: req.url, headers: req.headers, body });
  const j = (c, o) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (state.mode === 'down') return j(500, { type: 'error', error: { type: 'api_error', message: 'x' } });
  if (state.mode === 'auth') return j(401, { type: 'error', error: { type: 'authentication_error', message: 'x' } });
  await new Promise(r => setTimeout(r, state.mode === 'slow' ? 15000 : Number(process.env.MOCK_MS || 0)));
  if (state.mode === 'refusal') return j(200, { id: 'm', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: 'refusal', usage: { input_tokens: 1, output_tokens: 1 } });
  j(200, { id: 'm', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text: JSON.stringify(answer(body.messages[0].content)) }], stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 300 } });
});
if (process.argv[1]?.endsWith('mock-claude.mjs')) { state.mode = process.env.MODE || 'ok'; server.listen(8799, '127.0.0.1'); }
