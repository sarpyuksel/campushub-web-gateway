# campushub-web-gateway
Frontend (Canlı Dashboard) + Mock Servisler + Test

## API Dokümantasyonu (Swagger / OpenAPI)

Gateway çalışırken Swagger UI `/docs` adresinde (yerelde `http://localhost:8000/docs`), OpenAPI JSON şeması `/docs/json` adresindedir. Korumalı uç noktaları denemek için sağ üstteki **Authorize** düğmesine JWT token girilir.

## Canlı Akış WebSocket Proxy (`/ws/stream`)

Gateway, Live Data servisine JWT doğrulamalı WebSocket proxy sunar:

* **Bağlantı:** `ws://<gateway>:8000/ws/stream?token=<JWT>` (veya `Authorization: Bearer <JWT>` header'ı)
* **Doğrulama:** JWT kontrolü upgrade öncesinde (`preValidation`) `JWT_ALGORITHM` ayarına göre yapılır; eksik veya geçersiz token'da bağlantı açılmadan HTTP `401 UNAUTHORIZED` döner.
* **Kapanış Kodları:**
  * `1008` — Yetkisiz erişim veya açık bağlantı sırasında JWT süresinin dolması
  * `1011` — Upstream Live Data servisine erişilememesi
* **Ortam Değişkenleri:** `LIVE_DATA_WS_URL` verilmezse `LIVE_DATA_URL` üzerinden `ws(s)://.../ws` türetilir (yerel `mock-services` için `LIVE_DATA_WS_URL=ws://localhost:4004/live`). İstemci bağlantı sağlığı `WS_HEARTBEAT_MS` (varsayılan `30000` ms) periyoduyla `ping`/`pong` üzerinden izlenir.
