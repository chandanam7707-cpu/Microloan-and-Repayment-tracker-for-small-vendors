const KEY = 'vlt_token';

export const getToken = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const setToken = (t) => {
  try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
};

const authHeader = () => (getToken() ? { Authorization: 'Bearer ' + getToken() } : {});

function handleUnauthorized(path) {
  if (path.startsWith('/auth/login') || path.startsWith('/auth/register') || path.startsWith('/auth/password')) return false;
  setToken(null);
  if (window.location.pathname !== '/login') window.location.href = '/login';
  return true;
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const res = await fetch('/api' + path, {
    method,
    signal,
    headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...authHeader() },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && handleUnauthorized(path)) throw new Error('Session expired');
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || (res.status === 404 ? 'Not available yet' : 'Request failed'));
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Fetch an authenticated file and hand it to the browser as a download. */
export async function downloadFile(path, filename) {
  const res = await fetch('/api' + path, { headers: authHeader() });
  if (res.status === 401 && handleUnauthorized(path)) throw new Error('Session expired');
  if (!res.ok) throw new Error('Export failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
