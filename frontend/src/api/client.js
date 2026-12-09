const API_ORIGIN = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_BASE = API_ORIGIN ? `${API_ORIGIN}/api` : '/api';

export function buildApiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (normalizedPath === '/api' || normalizedPath.startsWith('/api/')) {
    return `${API_ORIGIN}${normalizedPath}`;
  }
  return `${API_BASE}${normalizedPath}`;
}

async function request(path, options = {}) {
  const config = {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  };

  const response = await fetch(buildApiUrl(path), config);
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : null;

  if (!response.ok) {
    const err = new Error(data?.error || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }

  return data;
}

export const api = {
  // Auth
  getMe: () => request('/auth/me'),
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  // Documents
  listDocuments: () => request('/documents'),
  uploadDocument: (formData) =>
    request('/documents', { method: 'POST', body: formData }),
  deleteDocument: (id) => request(`/documents/${id}`, { method: 'DELETE' }),

  // Shares
  listShares: (docId) => request(`/documents/${docId}/shares`),
  grantShare: (docId, payload) =>
    request(`/documents/${docId}/shares`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  revokeShare: (docId, recipientId) =>
    request(`/documents/${docId}/shares/${recipientId}`, { method: 'DELETE' }),

  // Audit logs
  listAuditLogs: (action = '') =>
    request(`/audit${action ? `?action=${encodeURIComponent(action)}` : ''}`),
  listDocumentAuditLogs: (docId) => request(`/audit/documents/${docId}`),
};

export async function fetchProtectedBlob(path) {
  const response = await fetch(buildApiUrl(path), { credentials: 'include' });
  if (!response.ok) {
    let message = `Access denied (${response.status})`;
    try {
      const json = await response.json();
      if (json?.error) message = json.error;
    } catch {
      // ignore non-JSON error
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }
  const blob = await response.blob();
  return { blob, contentType: response.headers.get('content-type') || blob.type };
}
