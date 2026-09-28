const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { Accept: 'application/json', ...(options.headers || {}) },
  });
  let payload = null;
  try { payload = await response.json(); } catch {}
  if (!response.ok) throw new Error(payload?.error || `Backend request failed (${response.status}).`);
  return payload;
}

export const apiBaseUrl = API_BASE_URL;

export async function getEvents() {
  const payload = await request('/api/events');
  if (!Array.isArray(payload?.events)) throw new Error('Backend returned an invalid events response.');
  return payload.events;
}
