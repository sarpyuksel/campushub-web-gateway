// Gateway ile konusan tek istek istemcisi. Tum HTTP cagrilari buradan gecer.
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');
export const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8080/ws';

const TOKEN_KEY = 'campushub_token';
const DEFAULT_TIMEOUT_MS = 8000;

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

// 401 gelince cagrilacak fonksiyon (App oturumu kapatmak icin kaydeder).
let unauthorizedHandler = null;
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const FRIENDLY_MESSAGES = {
  EVENT_FULL: 'Bu etkinliğin kontenjanı dolu olduğu için yeni kayıt alınamıyor.',
  ALREADY_REGISTERED: 'Bu etkinliğe zaten kayıtlısınız.',
  INVALID_CREDENTIALS: 'E-posta adresi veya şifre hatalı.',
  FORBIDDEN: 'Bu işlem için yetkiniz yok.',
};

const CLIENT_SIDE_CODES = new Set(['EVENT_FULL', 'ALREADY_REGISTERED', 'INVALID_CREDENTIALS']);

function buildError(message, { kind, status, code } = {}) {
  const error = new Error(message);
  error.kind = kind;
  error.status = status;
  error.code = code;
  return error;
}

/**
 * Gateway'e istek atar. Kayitli token varsa Authorization: Bearer basligini ekler.
 * Token ile yapilan bir istek 401 donerse oturum kapatilir.
 */
export async function apiRequest(path, { method = 'GET', body, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const token = getToken();
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw buildError('İstek zaman aşımına uğradı. Servis şu an yanıt vermiyor.', { kind: 'system', status: 504 });
    }
    throw buildError("Gateway'e bağlanılamadı. Gateway'in çalıştığını kontrol edin.", { kind: 'system', status: 503 });
  }

  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;

  const code = data?.error || '';
  const isClientIssue = [400, 401, 403, 404, 409].includes(res.status) || CLIENT_SIDE_CODES.has(code);
  const error = buildError(FRIENDLY_MESSAGES[code] || data?.message || `İstek tamamlanamadı (${res.status})`, {
    kind: isClientIssue ? 'warning' : 'system',
    status: res.status,
    code,
  });

  // Token ile yapilan istek 401 aldiysa oturum gecersiz: her ekranda oturumu kapat.
  // (Token'siz login denemesindeki 401 INVALID_CREDENTIALS bu kapsama girmez.)
  if (res.status === 401 && token) {
    error.sessionExpired = true;
    unauthorizedHandler?.();
  }
  throw error;
}

// Gateway rotalari (gateway/src/routes/gatewayRoutes.ts ile birebir)
export const api = {
  login: (email, password) => apiRequest('/api/auth/login', { method: 'POST', body: { email, password } }),
  register: (name, email, password) =>
    apiRequest('/api/auth/register', { method: 'POST', body: { name, email, password } }),
  me: () => apiRequest('/api/auth/me'),

  listClubs: () => apiRequest('/api/clubs'),
  getClub: (id) => apiRequest(`/api/clubs/${encodeURIComponent(id)}`),
  createClub: (club) => apiRequest('/api/clubs', { method: 'POST', body: club }),

  listEvents: ({ clubId, category } = {}) => {
    const params = new URLSearchParams();
    if (clubId) params.set('clubId', clubId);
    if (category) params.set('category', category);
    const qs = params.toString();
    return apiRequest(`/api/events${qs ? `?${qs}` : ''}`);
  },
  getEvent: (id) => apiRequest(`/api/events/${encodeURIComponent(id)}`),
  createEvent: (event) => apiRequest('/api/events', { method: 'POST', body: event }),

  // userId gateway tarafinda token'dan alinir
  registerForEvent: (eventId) => apiRequest('/api/registrations', { method: 'POST', body: { eventId } }),
  myRegistrations: () => apiRequest('/api/registrations/me'),
  cancelRegistration: (registrationId) =>
    apiRequest(`/api/registrations/${encodeURIComponent(registrationId)}`, { method: 'DELETE' }),

  startStream: () => apiRequest('/api/stream/start', { method: 'POST', body: { rate: 50 } }),
  stopStream: () => apiRequest('/api/stream/stop', { method: 'POST' }),
};
