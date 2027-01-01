import { Link, useOutletContext } from 'react-router-dom';
import { Head, Card, Empty } from '../components/ui';
import { fmt, short } from '../utils';

export default function Dashboard() {
  const { data: { devices, events, memories } } = useOutletContext();
  const stats = [['Registered devices', devices.length, '/devices'], ['Active devices', devices.filter((d) => d.on).length, '/devices'], ['Events', events.length, '/events'], ['Memories', memories.length, '/memories']];
  const recent = [
    ...events.map((e) => ({ id: e.id, at: e.at, text: e.text, to: '/events?id=' + e.id })),
    ...memories.map((m) => ({ id: m.id, at: m.at, text: m.content, to: '/memories?id=' + m.id })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  return (<>
    <Head title="Welcome back" sub="What your devices captured, and what Chronis remembers from it.">
      <div className="row"><Link className="btn" to="/devices">Register device</Link><Link className="btn" to="/events">Add event</Link><Link className="btn primary" to="/ask">Ask Chronis</Link></div>
    </Head>
    <div className="stats">{stats.map(([l, n, to]) => <Link key={l} to={to}><strong>{n}</strong><span>{l}</span></Link>)}</div>
    <Card title="Recent activity">
      {recent.length ? recent.map((r) => <Link key={r.id} to={r.to} className="item"><code>{short(r.id)}</code><span>{r.text}</span><time>{fmt(r.at)}</time></Link>)
        : <Empty>No activity yet. Register a device to start.</Empty>}
    </Card>
  </>);
}
