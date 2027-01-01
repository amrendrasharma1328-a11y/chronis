// Talks to backend/. Auth is an httpOnly cookie.
const BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';
async function call(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch(BASE + path, { method, credentials: 'include',
      headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  } catch { throw new Error('Cannot reach the Chronis server. Check your connection and try again.'); }
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('chronis:expired'));
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || `Request failed (${res.status})`);
  return res.status === 204 ? null : res.json();
}
const id = encodeURIComponent;
export const httpApi = {
  login: (b) => call('/auth/login', 'POST', b),
  signup: (b) => call('/auth/signup', 'POST', b),
  getAll: () => call('/overview'),
  addDevice: (b) => call('/devices', 'POST', b),
  toggleDevice: (d) => call(`/devices/${id(d)}/toggle`, 'POST'),
  removeDevice: (d) => call(`/devices/${id(d)}`, 'DELETE'),
  addEvent: (b) => call('/events', 'POST', b),
  deleteEvents: (ids) => call('/events/erase', 'POST', { ids }),
  ask: (question) => call('/ask', 'POST', { question }),
  startExport: () => call('/export', 'POST'),
  getExport: async () => {
    const job = await call('/export');
    return job && { ...job, status: { pending: 'queued', completed: 'ready' }[job.status] || job.status };
  },
  logout: () => call('/auth/logout', 'POST'),
  downloadExport: () => call('/export/download'),
  eraseAccount: () => call('/account', 'DELETE'),
};
