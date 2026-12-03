const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const API_BASE = rawApiUrl
  ? (rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`)
  : '/api';

const TOKEN_KEY = 'salasmart_token';
const EXPIRY_KEY = 'salasmart_last_active';

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(EXPIRY_KEY, String(Date.now()));
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EXPIRY_KEY);
  }
}

export function touchActivity() {
  if (getToken()) {
    localStorage.setItem(EXPIRY_KEY, String(Date.now()));
  }
}

export function getLastActivity() {
  const val = Number(localStorage.getItem(EXPIRY_KEY) || 0);
  return Number.isFinite(val) ? val : 0;
}

const listeners = new Set();
let activeAll = 0;
let activeMutations = 0;

function notifyActivity() {
  const snapshot = { pending: activeAll, mutating: activeMutations };
  listeners.forEach((fn) => fn(snapshot));
}

export function subscribeApiActivity(listener) {
  listeners.add(listener);
  listener({ pending: activeAll, mutating: activeMutations });
  return () => listeners.delete(listener);
}

export async function apiRequest(endpoint, options = {}) {
  const token = getToken();
  const isFormData = options.body instanceof FormData;
  const method = String(options.method || 'GET').toUpperCase();
  const trackAll = !options.silent;
  const trackMutation = !options.silent && (method !== 'GET' || Boolean(options.rawResponse));

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  if (trackAll) {
    activeAll += 1;
    if (trackMutation) activeMutations += 1;
    notifyActivity();
  }

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
      body: isFormData ? options.body : options.body ? JSON.stringify(options.body) : undefined,
    });

    if (options.rawResponse) return response;

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const lang = localStorage.getItem('salasmart_lang') || 'km';
      const message =
        (lang === 'km' && data.error_kh) || data.error || `Request failed (${response.status})`;
      const error = new Error(message);
      error.status = response.status;
      error.code = data.code;
      error.data = data;
      throw error;
    }
    return data;
  } finally {
    if (trackAll) {
      activeAll = Math.max(0, activeAll - 1);
      if (trackMutation) activeMutations = Math.max(0, activeMutations - 1);
      notifyActivity();
    }
  }
}

export const api = {
  get: (url, opts = {}) => apiRequest(url, { method: 'GET', ...opts }),
  post: (url, body, opts = {}) => apiRequest(url, { method: 'POST', body, ...opts }),
  put: (url, body, opts = {}) => apiRequest(url, { method: 'PUT', body, ...opts }),
  patch: (url, body, opts = {}) => apiRequest(url, { method: 'PATCH', body, ...opts }),
  del: (url, opts = {}) => apiRequest(url, { method: 'DELETE', ...opts }),
  upload: (url, formData, opts = {}) => apiRequest(url, { method: 'POST', body: formData, ...opts }),
  download: async (url, filename) => {
    const resp = await apiRequest(url, { method: 'GET', rawResponse: true });
    if (!resp.ok) throw new Error('Download failed');
    const blob = await resp.blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  },
};
