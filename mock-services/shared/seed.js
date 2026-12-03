// Alan adları shared/types/index.ts ile birebir aynıdır.
export const users = [
  { id: 1, name: 'Test Kullanıcı', email: 'test@campus.edu', password: '123456', role: 'STUDENT' },
];

export const clubs = [
  { id: 1, name: 'Yazılım Kulübü', description: 'Kodlama ve projeler' },
  { id: 2, name: 'Müzik Kulübü', description: 'Konser ve atölyeler' },
  { id: 3, name: 'Fotoğraf Kulübü', description: 'Gezi ve çekim günleri' },
];

// Bugunden `days` gun sonra, verilen UTC saatinde; ISO 8601 (ornek: 2026-12-11T10:00:00Z).
// Tarihler sabit olmadigi icin hazir etkinlikler "Yaklasan Etkinlikler" listesinde hep gorunur.
export function daysFromNow(days, hourUtc, now = new Date()) {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString().replace('.000Z', 'Z');
}

export const events = [
  { id: 1, clubId: 1, title: 'Hackathon', description: '24 saatlik yazılım yarışması', startTime: daysFromNow(7, 10), capacity: 30, category: 'TECHNOLOGY' },
  { id: 2, clubId: 2, title: 'Açık Mikrofon', description: 'Sahne herkese açık', startTime: daysFromNow(14, 18), capacity: 100, category: 'ART' },
  { id: 3, clubId: 3, title: 'Foto Yürüyüşü', description: 'Kampüste çekim günü', startTime: daysFromNow(21, 9), capacity: 2, category: 'SOCIAL' },
];

// Registration mock'u başlangıçta kaç kişi kayıtlı sayılsın (etkinlik id -> sayı).
// Etkinlik 3 başta dolu: "kontenjan dolu" senaryosunu denemek için.
export const initialRegistered = { 1: 28, 2: 40, 3: 2 };
