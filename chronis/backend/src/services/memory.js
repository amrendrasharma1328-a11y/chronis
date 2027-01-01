import { config } from '../config/index.js';
import { dayOf } from '../utils/index.js';

const sentences = (s) => s.split(/[.!?\n]+/).map((x) => x.trim()).filter(Boolean);
export const normalize = (s) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

// Pure and deterministic: the same set of events always gives the same memories.
export function generate(events, tz = config.tz) {
  const out = [], phrases = new Map();
  for (const e of events) {
    sentences(e.payload).forEach((s, i) => {
      const rule = /^i\s+(decided|will)\b/i.exec(s);
      if (rule) out.push({ key: `${e.id}:${i}`, type: rule[1].toLowerCase() === 'will' ? 'intention' : 'decision', content: s, sources: [e.id] });
      const p = normalize(s);
      if (p.split(' ').length < 2) return;
      if (!phrases.has(p)) phrases.set(p, []);
      phrases.get(p).push({ id: e.id, day: dayOf(e.captured_at, tz) });
    });
  }
  for (const [phrase, hits] of phrases) {
    const days = [...new Set(hits.map((h) => h.day))].sort((a, b) => a - b);
    const good = new Set();
    // three distinct days inside a 30-day window (first and third at most 29 days apart)
    for (let i = 0; i + 2 < days.length; i++) if (days[i + 2] - days[i] <= 29) [0, 1, 2].forEach((k) => good.add(days[i + k]));
    if (good.size) out.push({ key: `repeat:${phrase}`, type: 'repeated', content: `Repeated on ${good.size} days: "${phrase}"`,
      sources: [...new Set(hits.filter((h) => good.has(h.day)).map((h) => h.id))] });
  }
  return out;
}

export const ORDER = 'captured_at, device_id, sequence_number, external_event_id, id';

// Recompute from all events, so late arrivals and deletions need no special cases.
export async function rebuild(c, userId) {
  const { rows: events } = await c.query(`SELECT id, payload, captured_at FROM events WHERE user_id=$1 ORDER BY ${ORDER}`, [userId]);
  const wanted = generate(events);
  await c.query('DELETE FROM memories WHERE user_id=$1 AND NOT (memory_key = ANY($2))', [userId, wanted.map((m) => m.key)]);
  for (const m of wanted) {
    const { rows: [row] } = await c.query(
      `INSERT INTO memories (user_id, memory_key, content, memory_type) VALUES ($1,$2,$3,$4)
       ON CONFLICT (user_id, memory_key) DO UPDATE SET content=EXCLUDED.content,
         updated_at=CASE WHEN memories.content=EXCLUDED.content THEN memories.updated_at ELSE now() END
       RETURNING id`, [userId, m.key, m.content, m.type]);
    const gone = await c.query('DELETE FROM memory_sources WHERE memory_id=$1 AND NOT (event_id = ANY($2::uuid[]))', [row.id, m.sources]);
    const added = await c.query('INSERT INTO memory_sources SELECT $1, unnest($2::uuid[]) ON CONFLICT DO NOTHING', [row.id, m.sources]);
    if (gone.rowCount || added.rowCount) await c.query('UPDATE memories SET updated_at=now() WHERE id=$1', [row.id]);
  }
}
