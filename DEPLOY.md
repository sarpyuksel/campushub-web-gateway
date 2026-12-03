\# Gateway: Docker ve Sunucu Kurulumu



Bu dosya API Gateway servisinin Docker ile nasıl çalıştırıldığını ve bulut sunucusunda nasıl yayına alındığını anlatır.



\## Genel Bilgi



\- Servis: API Gateway (Node.js, TypeScript, Fastify)

\- Port: 8000

\- Sağlık kontrolü: `GET /health`

\- Sunucu: AWS EC2, Ubuntu LTS, t3.small, Stockholm (eu-north-1)

\- Gateway, Docker container olarak çalışır. Build işlemi repo kökünden yapılır, çünkü `shared/` klasörü de derlenir.



\## Ortam Değişkenleri



Değişkenler repo kökündeki `.env` dosyasından okunur. `.env` dosyası GitHub'a gönderilmez, örnek `.env.example` dosyasındadır.



| Değişken | Açıklama |

|---|---|

| `PORT` | Gateway'in dinlediği port (8000) |

| `NODE\_ENV` | `production` (sunucuda), `development` (yerelde) |

| `LOG\_LEVEL` | Log seviyesi (`info`) |

| `JWT\_SECRET` | JWT imza anahtarı. Grup 2 ile ortak belirlenir, gerçek değer repoya yazılmaz |

| `JWT\_ALGORITHM` | `HS256` |

| `AUTH\_URL` | Auth servisinin adresi |

| `EVENT\_URL` | Club/Event servisinin adresi |

| `REGISTRATION\_URL` | Registration servisinin adresi |

| `AI\_URL` | AI servisinin adresi |

| `LIVE\_DATA\_URL` | Live Data servisinin adresi |

| `REQUEST\_TIMEOUT\_MS` | Servis çağrıları için zaman aşımı, milisaniye (5000) |

| `VITE\_API\_BASE\_URL` | Frontend'in kullanacağı gateway adresi |



\## Yerelde Çalıştırma



Docker Desktop açıkken, repo kökünde:



```

cp .env.example .env

docker compose up --build

```



Tarayıcıda `http://localhost:8000/health` açılmalıdır. Durdurmak için `Ctrl+C`, ardından `docker compose down`.



\## Sunucuda Kurulum



\### 1. Güvenlik duvarı (AWS Security Group)



| Port | Amaç | Kaynak |

|---|---|---|

| 22 | SSH | Yalnızca yöneticinin IP adresi |

| 80, 443 | HTTP, HTTPS | Herkes |

| 8000 | Gateway | Herkes |



\### 2. Docker kurulumu (Ubuntu)



```

curl -fsSL https://get.docker.com | sh

sudo usermod -aG docker $USER

```



Gruba eklemenin geçerli olması için çıkıp tekrar bağlanın. Kontrol:



```

docker run hello-world

docker compose version

```



\### 3. Kodu indirme ve başlatma



```

git clone -b BRANCH\_ADI https://github.com/sarpyuksel/campushub-web-gateway.git

cd campushub-web-gateway

cp .env.example .env

nano .env

docker compose up -d --build

```



`.env` içinde en az şunlar değiştirilmelidir: `JWT\_SECRET` (rastgele bir değer, örneğin `openssl rand -hex 32` çıktısı) ve `NODE\_ENV=production`. Servis adresleri diğer gruplar hazır olunca güncellenir.



\### 4. Doğrulama



```

docker compose ps

curl http://localhost:8000/health

```



`docker compose ps` çıktısında durum `Up` ve `healthy` olmalıdır. Dışarıdan test için tarayıcıda `http://SUNUCU\_IP:8000/health` açılır.



\## Güncelleme



```

cd campushub-web-gateway

git pull

docker compose up -d --build

```



\## Faydalı Komutlar



| Komut | Ne yapar |

|---|---|

| `docker compose ps` | Container durumunu gösterir |

| `docker compose logs --tail 50` | Son 50 log satırını gösterir |

| `docker compose restart` | Servisi yeniden başlatır |

| `docker compose down` | Servisi durdurur ve kaldırır |



\## Sorun Giderme



\- \*\*Dışarıdan açılmıyor:\*\* Güvenlik duvarında 8000 portunun açık olduğunu kontrol edin.

\- \*\*Container sürekli yeniden başlıyor:\*\* `docker compose logs --tail 50` çıktısına bakın.

\- \*\*Servis `unhealthy` görünüyor:\*\* `/health` rotasının cevap verdiğini ve `PORT` değerinin 8000 olduğunu kontrol edin.

\- \*\*`.env` değişikliği geçerli olmadı:\*\* `docker compose up -d --build` komutunu yeniden çalıştırın.

