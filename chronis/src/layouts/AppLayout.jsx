import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { Loading, ErrorState } from '../components/ui';
import Landing from '../pages/Landing';
import ThemeToggle from '../components/ThemeToggle';

const NAV = [['/', 'Overview'], ['/devices', 'Devices'], ['/events', 'Events'], ['/memories', 'Memories'], ['/ask', 'Ask Chronis'], ['/settings', 'Privacy & Settings']];

export default function AppLayout() {
  const { user, setUser, logout } = useAuth();
  const [logoutError, setLogoutError] = useState('');
  const store = useData(!!user);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  // Events can arrive from devices at any time, so refetch on every page change.
  useEffect(() => { if (user) store.reload(); setOpen(false); }, [pathname]);
  // The cookie is shared across tabs; show whose data this actually is.
  useEffect(() => { const email = store.data?.email; if (user && email && email !== user.email) setUser({ email }); }, [store.data]);
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  if (!user) return pathname === '/' ? <Landing /> : <Navigate to="/login" replace />;
  return (
    <div className="shell">
      <aside className={open ? 'open' : ''}>
        <Link to="/" className="logo" onClick={() => setOpen(false)}><b />Chronis</Link>
        <nav>{NAV.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}>{label}</NavLink>)}</nav>
      </aside>
      {open && <button className="scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <div className="main">
        <div className="top">
          <button className="menu" onClick={() => setOpen(true)}>Menu</button>
          <span>{pathname === '/profile' ? 'Profile' : NAV.find(([to]) => to === pathname)?.[1]}</span>
          <div className="row"><small>{user.email}</small><ThemeToggle /><Link className="btn profile-link" to="/profile">Profile</Link><button onClick={() => logout().catch((e) => setLogoutError(e.message))}>Log out</button></div>
        </div>
        <main>
          {logoutError && <ErrorState message={'Log out failed. ' + logoutError} />}
          {store.data ? <Outlet context={store} />
            : store.error ? <ErrorState message={store.error} onRetry={store.reload} /> : <Loading />}
        </main>
      </div>
    </div>
  );
}
