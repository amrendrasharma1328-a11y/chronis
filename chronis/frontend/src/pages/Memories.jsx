import { useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { Head, Card, Empty } from '../components/ui';
import { fmt, short } from '../utils';

export default function Memories() {
  const { data: { memories, events } } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const picked = memories.find((m) => m.id === params.get('id'));
  const list = memories.filter((m) => (m.content + m.type + m.id).toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.at.localeCompare(a.at));
  return (<>
    <Head title="Memories" sub="Each one cites the events it came from." />
    <input type="search" aria-label="Search memories" placeholder="Search memories" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="cols">
      <Card>
        {list.length ? list.map((m) => (
          <div key={m.id} className="item">
            <span className="tag">{m.type}</span><button className="link" onClick={() => setParams({ id: m.id })}>{m.content}</button><time>{fmt(m.at)}</time>
            <span>{m.sources.map((s) => <Link key={s} className="chip" to={'/events?id=' + s}>{short(s)}</Link>)}</span>
          </div>
        )) : <Empty>{q ? 'No memory matches that search.' : 'No memories yet. Add an event first.'}</Empty>}
      </Card>
      {params.get('id') && <Card title="Memory detail">
        {picked ? <>
          <p>{picked.content}</p><p>Type: {picked.type}</p><p><time>Created {fmt(picked.at)}</time></p>
          <h3>Citations</h3>
          {picked.sources.map((s) => { const e = events.find((x) => x.id === s); return <blockquote key={s}><Link className="chip" to={'/events?id=' + s}>{short(s)}</Link> {e?.text}</blockquote>; })}
        </> : <Empty>This memory has been erased.</Empty>}
        <button onClick={() => setParams({})}>Close</button>
      </Card>}
    </div>
  </>);
}
