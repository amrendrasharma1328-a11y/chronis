import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
export function useData(enabled = true) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try { setData(await api.getAll()); setError(''); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { if (enabled) reload(); }, [enabled, reload]);
  return { data, error, reload };
}
// Wraps a user action with busy + error state. run() resolves true on success.
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const run = async (fn, success = '') => {
    setBusy(true); setError(''); setDone('');
    try { await fn(); setDone(success); return true; } catch (e) { setError(e.message); return false; } finally { setBusy(false); }
  };
  return { busy, error, done, setError, run };
}
