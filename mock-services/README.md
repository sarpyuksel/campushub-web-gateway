# Mock Servisler

- Kurulum: `npm install`
- Hepsini çalıştır: `npm run all` (tek tek: `npm run auth`, `club-event`, `registration`, `live-ws`)
- Test: `npm test`

Yanıt biçimleri `shared/types/index.ts` ile aynıdır. Etkinliklerde ek olarak AI alanları (`categories`, `categoryConfidence`) vardır.

| Servis | Port | Uç noktalar |
|---|---|---|
| Auth | 4001 | POST /auth/register, POST /auth/login, GET /me, GET /users/:id |
| Club/Event | 4002 | GET /clubs, GET /clubs/:id, POST /clubs, GET /events, GET /events/:id, POST /events |
| Registration | 4003 | POST /registrations, GET /registrations (?userId=, ?eventId=), GET /registrations/me, DELETE /registrations/:id |
| Live (WS) | 4004 | ws://localhost:4004/live |

Her serviste `GET /health` vardır.

Test kullanıcısı: `test@campus.edu` / `123456` (userId 1). JWT sırrı: `JWT_SECRET` (varsayılan `campushub-dev-secret`, gateway ile aynı olmalı). Token'lar HS512 ile imzalanır ve payload'da `sub`, `userId`, `name`, `role` bulunur (Grup 2 sözleşmesi). Korumalı uç noktalar `Authorization: Bearer <token>` ister.

**Registration, club-event'e bağlıdır:** Kayıt isteği gelince etkinliği `EVENT_URL` adresindeki club-event servisine sorar (varsayılan `http://localhost:4002`). Etkinlik yoksa 404 `EVENT_NOT_FOUND`, kapasite doluysa 409 `EVENT_FULL`, club-event'e ulaşılamıyorsa 503 `SERVICE_UNAVAILABLE` döner. Bu yüzden önce club-event açık olmalıdır. Sonradan eklenen etkinliklere de kayıt olunabilir. Kapasite, o etkinliğin `REGISTERED` kayıt sayısıyla karşılaştırılır.

**Hazır veri:** Etkinlik tarihleri her açılışta bugünden 3, 5 ve 7 gün sonrasına ayarlanır (yaklaşan etkinlikler listesinde görünsün diye). Etkinlik 1'de 28/30, etkinlik 2'de 40/100, etkinlik 3'te 2/2 kayıt hazır gelir (etkinlik 3 doludur). Bu kayıtlar `GET /registrations?eventId=` listesinde de görünür. Aynı etkinliğe ikinci kayıt 409 `ALREADY_REGISTERED` döner.

**Hata simülasyonu:** `SIMULATE_ERROR=500|503|down|timeout` ortam değişkeni veya istek başına `?fail=503`. `/health` etkilenmez. Hata gövdesi `{ error, message }`.

**WebSocket:** Bağlanınca akış kendiliğinden başlamaz. İstemci `{"type":"start"}` gönderince `LiveEventMessage` akmaya başlar: `{ timestamp, userId, eventId, action }`. `{"type":"stop"}` akışı durdurur. Hız: `EVENTS_PER_SECOND` (varsayılan 5). Bağlanınca otomatik başlaması için `STREAM_ON_CONNECT=1`.