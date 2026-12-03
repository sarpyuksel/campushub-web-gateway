export const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:4004/live';
export const TOKEN_KEY = 'campushub_token';
export const USER_KEY = 'campushub_user';

const ACTION_LABELS = {
  VIEW: 'Görüntüleme',
  CLICK: 'Tıklama',
  REGISTER: 'Kayıt',
  CANCEL: 'İptal',
};

const CATEGORY_LABELS = {
  TECHNOLOGY: 'Teknoloji',
  SPORT: 'Spor',
  ART: 'Sanat',
  CAREER: 'Kariyer',
  SOCIAL: 'Sosyal',
  OTHER: 'Genel',
};

const REG_STATUS_LABELS = {
  REGISTERED: 'Kayıtlı',
  CANCELLED: 'İptal Edildi',
};

export function formatAction(action) {
  return ACTION_LABELS[action] || action || 'Olay';
}

export function formatCategory(category) {
  if (!category) return 'Genel';
  const normalized = String(category).trim().toUpperCase();
  return CATEGORY_LABELS[normalized] || category;
}

export function getEventCategories(ev) {
  if (!ev) return [];
  if (Array.isArray(ev.categories) && ev.categories.length > 0) {
    return ev.categories.filter(Boolean);
  }
  if (typeof ev.category === 'string' && ev.category.trim()) {
    return [ev.category.trim()];
  }
  return [];
}

export function formatConfidence(confidence) {
  if (confidence === null || confidence === undefined || confidence === '') return '';
  const num = Number(confidence);
  if (!Number.isFinite(num)) return '';
  const pct = num <= 1 ? Math.round(num * 100) : Math.round(num);
  return `%${pct}`;
}

export function formatRegStatus(status) {
  return REG_STATUS_LABELS[status] || status || 'Bilinmiyor';
}

export function formatDateTime(isoString) {
  if (!isoString) return 'Belirtilmemiş';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('tr-TR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatTimeOnly(isoString) {
  if (!isoString) return '--:--:--';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleTimeString('tr-TR');
}

export function isUpcomingEvent(ev) {
  if (!ev || !ev.startTime) return true;
  const eventTime = new Date(ev.startTime).getTime();
  if (Number.isNaN(eventTime)) return true;
  return eventTime >= Date.now();
}

export function countActiveRegistrations(regResponse) {
  if (Array.isArray(regResponse)) {
    return regResponse.filter((r) => !r.status || r.status === 'REGISTERED').length;
  }
  if (regResponse && Array.isArray(regResponse.registrations)) {
    return regResponse.registrations.filter((r) => !r.status || r.status === 'REGISTERED').length;
  }
  if (regResponse && typeof regResponse.count === 'number') {
    return regResponse.count;
  }
  return 0;
}

export async function apiRequest(path, { method = 'GET', body, token, timeoutMs = 8000 } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      const error = new Error('İstek zaman aşımına uğradı. Servis şu an yanıt vermiyor.');
      error.kind = 'system';
      error.status = 504;
      throw error;
    }
    const error = new Error('Servise bağlanılamadı. Gateway veya servislerin çalıştığını kontrol edin.');
    error.kind = 'system';
    error.status = 503;
    throw error;
  }
  clearTimeout(timer);

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data.error || '';
    const isRuleOrClientIssue =
      res.status === 400 ||
      res.status === 401 ||
      res.status === 403 ||
      res.status === 404 ||
      res.status === 409 ||
      code === 'EVENT_FULL' ||
      code === 'ALREADY_REGISTERED' ||
      code === 'INVALID_CREDENTIALS';

    let friendlyMessage = data.message || `İstek tamamlanamadı (${res.status})`;
    if (code === 'EVENT_FULL') {
      friendlyMessage = 'Bu etkinliğin kontenjanı dolu olduğu için yeni kayıt alınamıyor.';
    } else if (code === 'ALREADY_REGISTERED') {
      friendlyMessage = 'Bu etkinliğe zaten kayıtlısınız.';
    } else if (code === 'INVALID_CREDENTIALS') {
      friendlyMessage = 'E-posta adresi veya şifre hatalı.';
    } else if (res.status === 401 || res.status === 403) {
      friendlyMessage = 'Oturum geçersiz veya süresi dolmuş. Lütfen tekrar giriş yapın.';
    }

    const error = new Error(friendlyMessage);
    error.kind = isRuleOrClientIssue ? 'warning' : 'system';
    error.code = code;
    error.status = res.status;
    throw error;
  }
  return data;
}