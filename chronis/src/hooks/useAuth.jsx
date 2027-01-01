import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';

const Ctx = createContext(null);
const KEY = 'chronis-user';
export function AuthProvider({ children }) {
  const [user, set] = useState(() => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } });
  const [notice, setNotice] = useState('');
  const store = (u) => { sessionStorage.setItem(KEY, JSON.stringify(u)); set(u); };
  const setUser = (u) => { setNotice(''); store(u); };
  const end = (message) => { store(null); setNotice(message); };
  // Resolves only after the server has revoked the session; throws if it could not.
  const logout = async () => { await api.logout(); end('You are logged out.'); };
  useEffect(() => {
    const expired = () => end('Your session ended. Log in again.');
    window.addEventListener('chronis:expired', expired);
    return () => window.removeEventListener('chronis:expired', expired);
  }, []);
  return <Ctx.Provider value={{ user, setUser, logout, end, notice }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
