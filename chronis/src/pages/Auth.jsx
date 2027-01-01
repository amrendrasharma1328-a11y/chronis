import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Field, ErrorState } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import ThemeToggle from '../components/ThemeToggle';
import { useAction } from '../hooks/useData';
import { api } from '../services/api';
import { isEmail } from '../utils';

export default function Auth({ signup }) {
  const { user, setUser, notice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [errs, setErrs] = useState({});
  const { busy, error, run } = useAction();
  if (user) return <Navigate to="/" replace />;

  const submit = (e) => {
    e.preventDefault();
    const next = {
      email: isEmail(email) ? '' : 'Enter a valid email address.',
      password: password.length >= 8 ? '' : 'Use at least 8 characters.',
    };
    setErrs(next);
    if (next.email || next.password) return;
    run(async () => setUser(await api[signup ? 'signup' : 'login']({ email: email.trim().toLowerCase(), password })));
  };
  return (
    <div className="auth">
      <ThemeToggle className="auth-theme-toggle" />
      <form className="card" onSubmit={submit} noValidate>
        <div className="logo"><b />Chronis</div>
        <h1>{signup ? 'Create your account' : 'Log in to your memory'}</h1>
        {notice && <p role="status" className="ok">{notice}</p>}
        <Field label="Email" error={errs.email}><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password" error={errs.password}>
          <div className="row">
            <input type={show ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
          </div>
        </Field>
        {error && <ErrorState message={error} />}
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}</button>
        <p>{signup ? <>Have an account? <Link to="/login">Log in</Link></> : <>New here? <Link to="/signup">Sign up</Link></>}</p>
      </form>
    </div>
  );
}
