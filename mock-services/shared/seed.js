// Alan adları shared/types/index.ts ile birebir aynıdır.
export const users = [
  { id: 1, name: 'Test Kullanıcı', email: 'test@campus.edu', password: '123456', role: 'STUDENT' },
];

export const clubs = [
  { id: 1, name: 'Yazılım Kulübü', description: 'Kodlama ve projeler' },
  { id: 2, name: 'Müzik Kulübü', description: 'Konser ve atölyeler' },
  { id: 3, name: 'Fotoğraf Kulübü', description: 'Gezi ve çekim günleri' },
];

// Etkinlik tarihleri her açılışta bugünden ileriye göre hesaplanır; böylece
// frontend'deki "Yaklaşan Etkinlikler" listesinde hep görünürler.
const inDays = (d) => new Date(Date.now() + d * 86400000).toISOString();

export const events = [
  { id: 1, clubId: 1, title: 'Hackathon', description: '24 saatlik yazılım yarışması', startTime: inDays(3), capacity: 30, category: 'TECHNOLOGY', categories: ['TECHNOLOGY'], categoryConfidence: 0.95 },
  { id: 2, clubId: 2, title: 'Açık Mikrofon', description: 'Sahne herkese açık', startTime: inDays(5), capacity: 100, category: 'ART', categories: ['ART'], categoryConfidence: 0.88 },
  { id: 3, clubId: 3, title: 'Foto Yürüyüşü', description: 'Kampüste çekim günü', startTime: inDays(7), capacity: 2, category: 'SOCIAL', categories: ['SOCIAL'], categoryConfidence: 0.81 },
];

// Registration mock'u açılırken bu kadar gerçek (REGISTERED) kayıt oluşturur
// (etkinlik id -> kayıt sayısı). Frontend doluluğu kayıt listesinden hesapladığı
// için bu kayıtlar listede de görünür. Etkinlik 3 (kapasite 2) başta doludur.
export const initialRegistrations = { 1: 28, 2: 40, 3: 2 };
