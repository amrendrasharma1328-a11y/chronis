import { useEffect, useRef, useState } from 'react';
export const Head = ({ title, sub, children }) => (
  <header className="head"><div><h1>{title}</h1><p>{sub}</p></div>{children}</header>
);
export const Card = ({ title, children, className = '' }) => (
  <section className={'card ' + className}>{title && <h2>{title}</h2>}{children}</section>
);
export const Field = ({ label, error, children }) => (
  <label className="field"><span>{label}</span>{children}{error && <em role="alert">{error}</em>}</label>
);
export const Loading = () => <div className="state" role="status">Loading…</div>;
export const ErrorState = ({ message, onRetry }) => (
  <div className="state err" role="alert">{message}{onRetry && <button onClick={onRetry}>Try again</button>}</div>
);
export const Success = ({ message }) => message ? <div className="ok" role="status">{message}</div> : null;
export const Empty = ({ children }) => <div className="state">{children}</div>;
export const Status = ({ on }) => <span className={'status ' + (on ? 'on' : '')}><i />{on ? 'On' : 'Off'}</span>;

export function Confirm({ title, body, word, onConfirm, onClose }) {
  const ref = useRef(null);
  const [typed, setTyped] = useState('');
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose}>
      <h2>{title}</h2><p>{body}</p>
      {word && <Field label={`Type ${word} to confirm`}><input value={typed} onChange={(e) => setTyped(e.target.value)} /></Field>}
      <div className="row end">
        <button onClick={onClose}>Cancel</button>
        <button className="danger" disabled={!!word && typed !== word} onClick={() => { onConfirm(); onClose(); }}>{title}</button>
      </div>
    </dialog>
  );
}
