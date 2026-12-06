export const ACTION_LABELS = {
  VIEW: 'Görüntüleme',
  CLICK: 'Tıklama',
  REGISTER: 'Kayıt',
  CANCEL: 'İptal',
};

export const CATEGORY_LABELS = {
  TECHNOLOGY: 'Teknoloji',
  SPORT: 'Spor',
  ART: 'Sanat',
  CAREER: 'Kariyer',
  SOCIAL: 'Sosyal',
  OTHER: 'Genel',
};

export const REG_STATUS_LABELS = {
  REGISTERED: 'Kayıtlı',
  CANCELLED: 'İptal Edildi',
};


export function formatAction(action) {
  return ACTION_LABELS[action] || action || 'Olay';
}

export function formatCategory(category) {
  return CATEGORY_LABELS[category] || category || 'Genel';
}

// Club/Event servisi categories[] dondurur; eski bicimde tek category alani da kabul edilir.
export function getEventCategories(ev) {
  if (Array.isArray(ev?.categories) && ev.categories.length > 0) return ev.categories;
  if (ev?.category) return [ev.category];
  return ['OTHER'];
}

// Tarihi gecmemis (veya tarihi bilinmeyen) etkinlikler, en yakin tarih once
export function getUpcomingEvents(events, now = Date.now()) {
  return events
    .filter((ev) => {
      const t = new Date(ev.startTime).getTime();
      return Number.isNaN(t) || t >= now;
    })
    .sort((a, b) => (new Date(a.startTime).getTime() || 0) - (new Date(b.startTime).getTime() || 0));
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
