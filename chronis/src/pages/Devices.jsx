import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Head, Card, Field, Status, Empty, ErrorState, Success } from '../components/ui';
import { useAction } from '../hooks/useData';
import { api } from '../services/api';
import { fmt } from '../utils';

export default function Devices() {
  const { data: { devices, events }, reload } = useOutletContext();
  const [form, setForm] = useState({ name: '', id: '' });
  const [errs, setErrs] = useState({});
  const [secret, setSecret] = useState('');
  const [sel, setSel] = useState(null);
  const [copied, setCopied] = useState(false);
  const { busy, error, done, run } = useAction();
  const picked = devices.find((d) => d.id === sel);

  const submit = (e) => {
    e.preventDefault();
    const next = {
      name: form.name.trim() ? '' : 'Name the device.',
      id: /^[a-zA-Z0-9_-]{4,40}$/.test(form.id) ? '' : '4–40 letters, numbers, - or _.',
    };
    setErrs(next);
    if (next.name || next.id) return;
    run(async () => {
      const r = await api.addDevice({ name: form.name.trim(), id: form.id });
      setSecret(r.secret); setCopied(false); setForm({ name: '', id: '' }); await reload();
    }, 'Device registered. It starts off.');
  };
  const input = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });

  return (<>
    <Head title="Devices" sub="Only devices that are on can capture events." />
    {error && <ErrorState message={error} />}
    <Success message={done} />
    <div className="cols">
      <Card title="Your devices">
        {devices.length ? devices.map((d) => (
          <div key={d.id} className="item">
            <button className="link" onClick={() => setSel(d.id)}>{d.name}</button>
            <code>{d.id}</code><Status on={d.on} /><time>since {fmt(d.changedAt)}</time>
            <button disabled={busy} onClick={() => run(async () => { await api.toggleDevice(d.id); await reload(); }, `${d.name} is now ${d.on ? 'off' : 'on'}.`)}>Turn {d.on ? 'off' : 'on'}</button>
          </div>
        )) : <Empty>No devices yet. Register your first one.</Empty>}
      </Card>
      <div>
        <Card title="Register a device">
          <form onSubmit={submit} noValidate>
            <Field label="Device name" error={errs.name}><input {...input('name')} /></Field>
            <Field label="Unique identifier" error={errs.id}><input className="mono" {...input('id')} /></Field>
            <button className="primary" disabled={busy}>Register device</button>
          </form>
          {secret && <div className="notice">
            <p>Device secret. Copy it now; it is shown only once.</p><code>{secret}</code>
            <div className="row"><button onClick={() => navigator.clipboard?.writeText(secret).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button><button onClick={() => setSecret('')}>Done</button></div>
          </div>}
        </Card>
        {picked && <Card title={picked.name}>
          <dl><dt>Identifier</dt><dd><code>{picked.id}</code></dd><dt>Status</dt><dd><Status on={picked.on} /></dd>
            <dt>Last state change</dt><dd><time>{fmt(picked.changedAt)}</time></dd><dt>Events captured</dt><dd>{events.filter((e) => e.deviceId === picked.id).length}</dd></dl>
          <button onClick={() => setSel(null)}>Close details</button>
        </Card>}
      </div>
    </div>
  </>);
}
