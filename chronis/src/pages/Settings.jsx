import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Head, Card, Confirm, Empty, ErrorState, Success, Status } from '../components/ui';
import { useAction } from '../hooks/useData';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { download, fmt, short } from '../utils';

export default function Settings() {
  const { data: { devices, events }, reload } = useOutletContext();
  const { end } = useAuth();
  const [job, setJob] = useState(null);
  const [sel, setSel] = useState([]);
  const [ask, setAsk] = useState(null);
  const { busy, error, done, setError, run } = useAction();
  const poll = () => api.getExport().then(setJob).catch((e) => setError(e.message));
  useEffect(() => { poll(); }, []);
  const working = job && (job.status === 'queued' || job.status === 'processing');
  useEffect(() => {
    if (!working) return;
    const t = setInterval(poll, 1000); // keeps retrying if one poll fails
    return () => clearInterval(t);
  }, [working]);
  const act = (fn, message) => run(async () => { await fn(); await reload(); await poll(); }, message);

  return (<>
    <Head title="Privacy & Settings" sub="Export or erase what Chronis holds about you." />
    {error && <ErrorState message={error} />}
    <Success message={done} />
    <div className="cols">
      <div>
        <Card title="Data export">
          {job ? <p role="status"><code>{short(job.id)}</code> <span className={'tag ' + job.status}>{job.status}</span>{job.status === 'failed' && ' This export is no longer available. Start a new one.'}</p> : <p>No export started.</p>}
          <div className="row">
            <button disabled={busy || working} onClick={() => run(async () => { await api.startExport(); await poll(); }, 'Export started.')}>Start export</button>
            <button className="primary" disabled={job?.status !== 'ready'} onClick={() => run(async () => download('chronis-export.json', await api.downloadExport()), 'Export downloaded.')}>Download export</button>
          </div>
        </Card>
        <Card title="Devices">
          {devices.length ? devices.map((d) => <div key={d.id} className="item"><span>{d.name}</span><Status on={d.on} />
            <button className="danger" onClick={() => setAsk({ title: 'Remove device', body: `${d.name} will be removed, along with its events and the memories built on them.`, go: () => act(() => api.removeDevice(d.id), 'Device and its data removed.') })}>Remove</button></div>)
            : <Empty>No devices registered.</Empty>}
          <Link className="btn" to="/devices">Manage devices</Link>
        </Card>
        <Card title="Erase account data" className="warn">
          <p>Removes your account, devices, events and memories. This cannot be undone.</p>
          <button className="danger" onClick={() => setAsk({ title: 'Erase account', body: 'All your Chronis data will be permanently erased.', word: 'ERASE', go: () => run(async () => { await api.eraseAccount(); end('Your account and data were erased.'); }) })}>Erase account</button>
        </Card>
      </div>
      <Card title="Erase selected events">
        {events.length ? events.map((e) => (
          <label key={e.id} className="check"><input type="checkbox" checked={sel.includes(e.id)} onChange={() => setSel(sel.includes(e.id) ? sel.filter((x) => x !== e.id) : [...sel, e.id])} />
            <span>{e.text}<br /><time>{short(e.id)}, {fmt(e.at)}</time></span></label>
        )) : <Empty>No events to erase.</Empty>}
        <button className="danger" disabled={!sel.length || busy} onClick={() => setAsk({ title: 'Erase events', body: `${sel.length} event(s) and the memories built on them will be erased.`, go: () => act(async () => { await api.deleteEvents(sel); setSel([]); }, 'Selected events erased.') })}>Erase selected ({sel.length})</button>
      </Card>
    </div>
    {ask && <Confirm title={ask.title} body={ask.body} word={ask.word} onConfirm={ask.go} onClose={() => setAsk(null)} />}
  </>);
}
