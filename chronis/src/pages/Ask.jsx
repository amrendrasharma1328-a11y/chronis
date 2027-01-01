import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Head, ErrorState, Empty } from '../components/ui';
import { useAction } from '../hooks/useData';
import { api } from '../services/api';
import { short } from '../utils';

export default function Ask() {
  const { reload } = useOutletContext();
  const [q, setQ] = useState('');
  const [chat, setChat] = useState([]);
  const { busy, error, setError, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const question = q.trim();
    if (question.length < 3) return setError('Ask a question of at least 3 characters.');
    run(async () => { const r = await api.ask(question); await reload(); setChat((c) => [...c, { question, ...r }]); setQ(''); });
  };
  return (<div className="chat">
    <Head title="Ask Chronis" sub="Answers come only from your memories." />
    {!chat.length && <Empty>Try asking <button className="link" onClick={() => setQ('What did I decide?')}>What did I decide?</button></Empty>}
    <div aria-live="polite">
      {chat.map((c, i) => (
        <article key={i}>
          <p className="q">{c.question}</p>
          {c.answer ? <div className="a"><p>{c.answer}</p>
            {c.memories.map((id) => <Link key={id} className="chip" to={'/memories?id=' + id}>memory {short(id)}</Link>)}
            {c.events.map((id) => <Link key={id} className="chip" to={'/events?id=' + id}>event {short(id)}</Link>)}
          </div> : <div className="a none"><p>No supported answer. Nothing in your memories covers this question.</p></div>}
        </article>
      ))}
    </div>
    {error && <ErrorState message={error} />}
    <form onSubmit={submit} className="row ask">
      <input aria-label="Your question" placeholder="Ask about something you captured" value={q} onChange={(e) => setQ(e.target.value)} />
      <button className="primary" disabled={busy}>{busy ? 'Searching…' : 'Ask'}</button>
    </form>
  </div>);
}
