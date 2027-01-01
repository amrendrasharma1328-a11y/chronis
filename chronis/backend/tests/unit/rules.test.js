import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET ||= 'x'.repeat(32);
const { generate } = await import('../../src/services/memory.js');
const { answer, parseRange } = await import('../../src/services/ask.js');
const ev = (id, date, payload) => ({ id, payload, captured_at: new Date(date + 'T10:00:00+05:30') });
const gen = (...e) => generate(e, 'Asia/Kolkata');

test('rule A: only explicit leading statements', () => {
  const m = gen(ev('a', '2026-12-01', 'I decided to move. I will pack. Then I will rest'), ev('b', '2026-12-01', 'She said I will go'));
  assert.deepEqual(m.map((x) => x.type), ['decision', 'intention']);
});
test('rule B: three distinct days within 30', () => {
  const run = (d) => gen(...d.map((x, i) => ev(String(i), x, 'Gym session!'))).filter((m) => m.type === 'repeated').length;
  assert.equal(run(['2026-11-01', '2026-11-02', '2026-11-30']), 1);
  assert.equal(run(['2026-11-01', '2026-11-02', '2026-12-01']), 0);
  assert.equal(run(['2026-11-01', '2026-11-01', '2026-11-02']), 0);
});
test('last Tuesday is strictly before today', () => {
  const day = (s) => Date.parse(s) / 864e5;
  assert.equal(parseRange('last tuesday', day('2027-01-01')).from, day('2026-12-29'));
  assert.equal(parseRange('last tuesday', day('2026-12-29')).from, day('2026-12-22'));
});
test('ask cites support, filters by date, and refuses otherwise', () => {
  const events = [ev('a', '2026-12-29', 'I will call Priya tomorrow'), ev('b', '2026-12-20', 'Bought milk')];
  const memories = gen(...events).map((m, i) => ({ id: 'm' + i, memory_type: m.type, content: m.content, sources: m.sources }));
  const ask = (q) => answer(q, events, memories, new Date('2027-01-01T12:00:00+05:30'), 'Asia/Kolkata');
  assert.deepEqual(ask('What happened last Tuesday?').events, ['a']);
  assert.match(ask('What will I do?').answer, /tomorrow \[2026-12-30\]/);
  assert.equal(ask('Where is my passport?').answer, null);
  assert.equal(ask('What did I decide?').answer, null);
});
