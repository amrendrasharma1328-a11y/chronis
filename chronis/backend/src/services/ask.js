import { config } from '../config/index.js';
import { dayOf, dayText, check } from '../utils/index.js';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const D = '\\d{4}-\\d{2}-\\d{2}';
export function parseRange(q, today) {
  const num = (s) => Date.parse(s) / 864e5, dow = (n) => (n + 4) % 7; // 1970-01-01 was a Thursday
  let m;
  if ((m = q.match(new RegExp(`(?:between|from) (${D}) (?:and|to) (${D})`)))) return { text: m[0], from: num(m[1]), to: num(m[2]) };
  if ((m = q.match(new RegExp(`(?:on )?(${D})`)))) return { text: m[0], from: num(m[1]), to: num(m[1]) };
  if ((m = q.match(/\b(today|yesterday)\b/))) { const d = today - (m[1] === 'yesterday'); return { text: m[0], from: d, to: d }; }
  // "last Tuesday": the most recent Tuesday strictly before today (on a Tuesday, 7 days ago).
  if ((m = q.match(new RegExp(`\\blast (${DAYS.join('|')})\\b`)))) { const d = today - ((dow(today) - DAYS.indexOf(m[1]) + 7) % 7 || 7); return { text: m[0], from: d, to: d }; }
  if ((m = q.match(/\blast week\b/))) { const monday = today - ((dow(today) + 6) % 7); return { text: m[0], from: monday - 7, to: monday - 1 }; }
  if ((m = q.match(/\b(?:last|past) (\d{1,3}) days\b/))) return { text: m[0], from: today - Number(m[1]) + 1, to: today };
  return null;
}
const INTENT = [['decision', /\b(decide[ds]?|decisions?)\b/], ['intention', /\b(will|plan(s|ned|ning)?|intend(ed)?|intentions?|going to)\b/], ['repeated', /\b(repeat(ed|edly|ing)?|often|usually|frequent(ly)?|habits?|keep)\b/]];
const STOP = new Set(('a an the is are was were am be i me my we to of in on at and or for with about did do does done have has had what when where which who why how ' +
  'that this it anything something tell show list any all record recorded say said mention mentioned happen happened event events memory memories activity activities phrase phrases').split(' '));
const tokens = (s) => (s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
// "tomorrow" in an old event means the day after it was captured, not after today.
const resolve = (text, day) => text.replace(/\b(today|tomorrow|yesterday)\b/gi, (w) => `${w} [${dayText(day + { today: 0, tomorrow: 1, yesterday: -1 }[w.toLowerCase()])}]`);

const NONE = { answer: null, events: [], memories: [], reason: 'No supported answer in your recorded events or memories.' };
export function answer(question, events, memories, now = new Date(), tz = config.tz) {
  check(typeof question === 'string' && question.trim().length >= 3 && question.length <= 300, 'Ask a question of 3-300 characters');
  let q = question.toLowerCase();
  const range = parseRange(q, dayOf(now, tz));
  if (range) q = q.replace(range.text, ' ');
  const types = INTENT.filter(([, re]) => re.test(q)).map(([t]) => t);
  for (const [, re] of INTENT) q = q.replace(new RegExp(re.source, 'g'), ' ');
  const words = tokens(q).filter((w) => !STOP.has(w) && !STOP.has(w + 's'));
  if (!range && !types.length && !words.length) return NONE;

  const byId = new Map(events.map((e) => [e.id, { ...e, day: dayOf(e.captured_at, tz) }]));
  const inRange = (e) => e && (!range || (e.day >= range.from && e.day <= range.to));
  const hasWords = (s) => { const t = new Set(tokens(s)); return words.every((w) => t.has(w)); };
  const found = types.length
    ? memories.filter((m) => types.includes(m.memory_type) && hasWords(m.content))
      .map((m) => ({ text: m.content, sources: m.sources.filter((id) => inRange(byId.get(id))), memoryIds: [m.id] }))
      .filter((x) => x.sources.length)
    : [...byId.values()].filter((e) => inRange(e) && hasWords(e.payload))
      .map((e) => ({ text: e.payload, sources: [e.id], memoryIds: memories.filter((m) => m.sources.includes(e.id)).map((m) => m.id) }));
  if (!found.length) return NONE;
  const latest = (x) => Math.max(...x.sources.map((id) => +new Date(byId.get(id).captured_at)));
  const top = found.sort((a, b) => latest(b) - latest(a)).slice(0, 10);
  const lines = top.map((x) => { const day = dayOf(latest(x), tz); return `${dayText(day)}: ${resolve(x.text, day)}`; });
  if (found.length > top.length) lines.push(`(Showing the 10 newest of ${found.length}.)`);
  return { answer: lines.join(' | '), events: [...new Set(top.flatMap((x) => x.sources))], memories: [...new Set(top.flatMap((x) => x.memoryIds))] };
}
