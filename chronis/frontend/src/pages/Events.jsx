import { useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { Head, Card, Field, Empty, ErrorState, Success, Confirm } from '../components/ui';
import { useAction } from '../hooks/useData';
import { api } from '../services/api';
import { fmt, localNow, short } from '../utils';

export default function Events() {
  const { data: { devices, events, memories }, reload } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState({ deviceId: '', text: '', at: localNow() });
  const [errs, setErrs] = useState({});
  const [doomed, setDoomed] = useState(null);
  const [eventId, setEventId] = useState(() => crypto.randomUUID());
  const { busy, error, done, run } = useAction();
  const picked = events.find((e) => e.id === params.get('id'));
  const input = (k) => ({ value: form[k], onChange: (e) => { setForm({ ...form, [k]: e.target.value }); setEventId(crypto.randomUUID()); } });

  const submit = (e) => {
    e.preventDefault();
    const next = {
      deviceId: form.deviceId ? '' : 'Choose a device.',
      text: form.text.trim() ? '' : 'Enter the event text.',
      at: form.at && new Date(form.at) <= new Date() ? '' : 'Use a time that is not in the future.',
    };
    setErrs(next);
    if (Object.values(next).some(Boolean)) return;
    run(async () => {
      await api.addEvent({ deviceId: form.deviceId, text: form.text.trim(), at: new Date(form.at).toISOString(), eventId });
      setEventId(crypto.randomUUID());
      setForm({ ...form, text: '', at: localNow() }); await reload();
    }, 'Event added.');
  };
  return (<>
    <Head title="Events" sub="The raw record your memories are built from." />
    {error && <ErrorState message={error} />}
    <Success message={done} />
    <div className="cols">
      <Card title="History">
        {events.length ? [...events].reverse().map((e) => (
          <div key={e.id} className="item">
            <code>#{e.seq} {short(e.id)}</code>
            <button className="link" onClick={() => setParams({ id: e.id })}>{e.text}</button>
            <time>{fmt(e.at)}</time><button className="danger" onClick={() => setDoomed(e.id)}>Delete</button>
          </div>
        )) : <Empty>No events yet. Add one to create your first memory.</Empty>}
      </Card>
      <div>
        {params.get('id') && <Card title="Event detail">
          {picked ? <>
            <p>{picked.text}</p>
            <dl><dt>Identifier</dt><dd><code>{picked.id}</code></dd><dt>Device event ID</dt><dd><code>{picked.eventId}</code></dd><dt>Sequence</dt><dd><code>{picked.seq}</code></dd><dt>Device</dt><dd><code>{picked.deviceId}</code></dd><dt>Captured</dt><dd><time>{fmt(picked.at)}</time></dd>
              <dt>Memories</dt><dd>{memories.filter((m) => m.sources.includes(picked.id)).map((m) => <Link key={m.id} className="chip" to={'/memories?id=' + m.id}>{m.type} {short(m.id)}</Link>)}</dd></dl>
          </> : <Empty>This event has been erased.</Empty>}
          <button onClick={() => setParams({})}>Close</button>
        </Card>}
        <Card title="Add event">
          <form onSubmit={submit} noValidate>
            <Field label="Device" error={errs.deviceId}><select {...input('deviceId')} disabled={!devices.length}><option value="">{devices.length ? 'Select a device' : 'No devices registered'}</option>{devices.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.on ? 'on' : 'off'})</option>)}</select></Field>
            {!devices.length && <p className="device-empty-help">Register a device before adding an event. <Link to="/devices">Register a device</Link></p>}
            <Field label="Event text" error={errs.text}><textarea rows="3" maxLength="2000" {...input('text')} /></Field>
            <Field label="Captured at" error={errs.at}><input type="datetime-local" {...input('at')} /></Field>
            <button className="primary" disabled={busy || !devices.length}>{busy ? 'Saving…' : 'Add event'}</button>
          </form>
        </Card>
      </div>
    </div>
    {doomed && <Confirm title="Delete event" body={`Event ${short(doomed)} and the memories built on it will be permanently erased.`} onClose={() => setDoomed(null)}
      onConfirm={() => run(async () => { await api.deleteEvents([doomed]); await reload(); }, 'Event deleted and memories updated.')} />}
  </>);
}
