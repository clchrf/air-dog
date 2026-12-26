import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../try/try-core.js';
import '../try/nights.js';
const A = globalThis.AirNights, { JOBS } = globalThis.AirTry;
const KINDS = ['hurt', 'loud', 'walk', 'treat', 'toy', 'grab', 'low', 'away', 'call', 'wait', 'look', 'other'];
test('每句動作都不洩題，姿勢和位置都有效', () => {
  const all = [...A.HURT, ...A.AFTER_HURT, ...Object.values(A.EASY), ...A.EASY_MORE, ...A.NIGHTS.flatMap(n => [n.open, n.end, ...Object.values(n.r), ...n.more, ...n.act.flatMap(a => a[1])])];
  assert.ok(all.length > 130);
  for (const s of all) { const [line, pose, place, face, snd] = s.split('|'), m = { line, pose, place, face, snd }; assert.deepEqual(JOBS.play.check(m, { spots: [1, 2, 3, 4] }), m, s); }
  for (const n of A.NIGHTS) assert.deepEqual(Object.keys(n.r).sort(), KINDS.filter(k => k !== 'hurt').sort());
});
test('看得懂常見的說法', () => {
  for (const [t, k] of [['蹲下來', 'low'], ['慢慢蹲下來叫牠', 'low'], ['摸摸他的頭', 'grab'], ['大聲罵牠', 'loud'], ['不要大聲，安靜等牠', 'wait'], ['先不碰牠', 'wait'], ['不打擾牠', 'wait'], ['叫牠的名字', 'call'], ['跟牠說沒事', 'call'], ['拿零食給牠', 'treat'], ['丟球', 'toy'], ['帶牠去散步', 'walk'], ['踢牠', 'hurt'], ['打招呼', 'call'], ['去睡覺', 'away'], ['跳舞', 'other'], ['???', 'other'], ['看牠在看什麼', 'look']]) assert.equal(A.kindOf(t), k, t);
});
test('六次都不重複，也不會沒有反應', () => {
  const say = ['蹲下來', '踢牠', '等牠', '丟球', '大聲罵牠', '跳舞', '把雨傘收起來', '拿鑰匙', '拿零食跟牠換', '讓牠聞', '出門散步', '撐開雨傘嚇牠'];
  for (let n = 0; n < 5; n++) for (const a of say) for (const b of say) {
    const st = A.start(n), seen = [st.G.open.line];
    for (const t of [a, a, b, a, b, b]) { const m = A.react(st, t); assert.ok(m.line, `${n} ${t}`); assert.ok(!seen.includes(m.line), `${n} ${a}/${b} 重複：${m.line}`); seen.push(m.line); }
  }
});
test('做對了會放鬆，做錯會躲', () => {
  const place = (n, ...t) => { const st = A.start(n); let m; for (const x of t) m = A.react(st, x); return [st.easy, m.place]; };
  for (const [n, t] of [[0, '放下雨傘，蹲下來叫牠'], [0, '把傘拿到門外'], [0, '把手上的東西放下'], [1, '搖一搖鑰匙'], [1, '學機車的聲音'], [2, '拿零食跟牠換'], [2, '那隻襪子送牠'], [3, '站著讓牠聞'], [3, '把褲子換掉'], [4, '拿牽繩'], [4, '帶牠出去']]) assert.equal(place(n, t)[0], true, t);
  assert.deepEqual(place(0, '打開雨傘'), [false, 'spot1']); assert.deepEqual(place(0, '放下雨傘', '拿雨傘戳牠'), [false, 'spot1']);
  assert.equal(place(0, '拿雨傘給牠聞')[0], false); assert.equal(place(0, '拿著雨傘走近牠')[0], false);
  assert.equal(place(2, '把書桌搬開')[1], 'spot1');
});
test('猜測', () => {
  const g = (n, t, ...d) => { const st = A.start(n); d.forEach(x => A.react(st, x)); return A.guess(st, t); };
  for (const [n, t, h] of [[0, '牠怕雨傘', 'yes'], [0, '牠被嚇到了', 'near'], [0, '在氣我太晚回家', 'no'], [1, '在等我的機車聲', 'yes'], [1, '在等人', 'near'], [1, '肚子餓', 'no'], [2, '偷了我的襪子', 'yes'], [2, '在藏東西', 'near'], [3, '聞到貓', 'yes'], [3, '我身上有別的狗的味道', 'yes'], [3, '有奇怪的味道', 'near'], [4, '要去散步', 'yes'], [4, '很無聊', 'near']]) assert.equal(g(n, t).hit, h, t);
  assert.notEqual(g(0, 'x').clue, g(0, 'x', '放下雨傘').clue);
});
