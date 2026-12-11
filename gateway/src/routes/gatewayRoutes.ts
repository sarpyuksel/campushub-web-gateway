import { FastifyInstance, FastifyRequest } from 'fastify';
import { config } from '../config';
import { forwardRequest } from '../clients/httpClient';
import { verifyJwt } from '../middleware/auth';

function getAuthHeaders(req: FastifyRequest): Record<string, string> {
  const auth = req.headers.authorization;
  return auth ? { Authorization: auth } : {};
}

// Swagger/OpenAPI dokumantasyonu icin ortak sema parcalari
const bearerSecurity = [{ bearerAuth: [] }];

// Govde semalari yalnizca dokumantasyon icindir: Fastify'da dogrulama preHandler'dan (verifyJwt) once
// calistigi icin aksi halde token'siz ve hatali govdeli istekler 401 yerine 400 alirdi. Govde dogrulamasi
// arka servislerde yapilir; gateway govdeyi oldugu gibi iletir.
const docsOnlyBody = { validatorCompiler: () => () => true } as const;

const idParams = {
  type: 'object',
  properties: {
    id: { type: 'string' },
  },
} as const;

export async function registerGatewayRoutes(app: FastifyInstance) {
  // Auth Rotalari -> Grup 2 (sozlesme: /auth/register, /auth/login, /users/{id})
  app.post(
    '/api/auth/register',
    {
      ...docsOnlyBody,
      schema: {
        tags: ['Auth'],
        summary: 'Yeni kullanıcı kaydı',
        body: {
          type: 'object',
          additionalProperties: true,
          properties: {
            name: { type: 'string' },
            email: { type: 'string' },
            password: { type: 'string' },
          },
        },
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.auth, '/auth/register', 'POST', req.body);
      return reply.status(res.status).send(res.data);
    }
  );

  app.post(
    '/api/auth/login',
    {
      ...docsOnlyBody,
      schema: {
        tags: ['Auth'],
        summary: 'Kullanıcı girişi (JWT üretir)',
        body: {
          type: 'object',
          additionalProperties: true,
          properties: {
            email: { type: 'string' },
            password: { type: 'string' },
          },
        },
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.auth, '/auth/login', 'POST', req.body);
      return reply.status(res.status).send(res.data);
    }
  );

  // Auth servisinde /me yok: token'daki userId ile /users/{id} cagrilir
  app.get(
    '/api/auth/me',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Auth'],
        summary: 'Token sahibinin kullanıcı bilgisi',
        security: bearerSecurity,
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.auth, `/users/${req.user.userId}`, 'GET', undefined, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );

  app.get<{ Params: { id: string } }>(
    '/api/auth/users/:id',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Auth'],
        summary: 'Kullanıcı bilgisini id ile getir',
        security: bearerSecurity,
        params: idParams,
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.auth, `/users/${req.params.id}`, 'GET', undefined, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );

  // Kulup Rotalari
  app.get(
    '/api/clubs',
    {
      schema: {
        tags: ['Clubs'],
        summary: 'Tüm kulüpleri listele',
      },
    },
    async (_req, reply) => {
      const res = await forwardRequest(config.services.clubEvent, '/clubs', 'GET');
      return reply.status(res.status).send(res.data);
    }
  );

  app.get<{ Params: { id: string } }>(
    '/api/clubs/:id',
    {
      schema: {
        tags: ['Clubs'],
        summary: 'Tek bir kulübün detayını getir',
        params: idParams,
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.clubEvent, `/clubs/${req.params.id}`, 'GET');
      return reply.status(res.status).send(res.data);
    }
  );

  app.post(
    '/api/clubs',
    {
      ...docsOnlyBody,
      preHandler: [verifyJwt],
      schema: {
        tags: ['Clubs'],
        summary: 'Yeni kulüp oluştur',
        security: bearerSecurity,
        body: {
          type: 'object',
          additionalProperties: true,
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
          },
        },
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.clubEvent, '/clubs', 'POST', req.body, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );

  // Etkinlik Rotalari
  app.get<{ Querystring: { clubId?: string; category?: string } }>(
    '/api/events',
    {
      schema: {
        tags: ['Events'],
        summary: 'Etkinlikleri listele (kulübe veya kategoriye göre filtrelenebilir)',
        querystring: {
          type: 'object',
          properties: {
            clubId: { type: 'string' },
            category: { type: 'string' },
          },
        },
      },
    },
    async (req, reply) => {
      const params = new URLSearchParams();
      if (req.query.clubId) params.set('clubId', req.query.clubId);
      if (req.query.category) params.set('category', req.query.category);
      const qs = params.toString();
      const res = await forwardRequest(config.services.clubEvent, `/events${qs ? `?${qs}` : ''}`, 'GET');
      return reply.status(res.status).send(res.data);
    }
  );

  app.get<{ Params: { id: string } }>(
    '/api/events/:id',
    {
      schema: {
        tags: ['Events'],
        summary: 'Tek bir etkinliğin detayını getir',
        params: idParams,
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.clubEvent, `/events/${req.params.id}`, 'GET');
      return reply.status(res.status).send(res.data);
    }
  );

  app.post(
    '/api/events',
    {
      ...docsOnlyBody,
      preHandler: [verifyJwt],
      schema: {
        tags: ['Events'],
        summary: 'Yeni etkinlik oluştur',
        security: bearerSecurity,
        body: {
          type: 'object',
          additionalProperties: true,
          properties: {
            clubId: { type: 'number' },
            title: { type: 'string' },
            description: { type: 'string' },
            startTime: { type: 'string' },
            capacity: { type: 'number' },
          },
        },
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.clubEvent, '/events', 'POST', req.body, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );

  // Etkinlik Kayit Rotalari
  app.get<{ Querystring: { userId?: string } }>(
    '/api/registrations',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Registrations'],
        summary: 'Kullanıcının etkinlik kayıtlarını listele (başka kullanıcı için SYSTEM_ADMIN gerekir)',
        security: bearerSecurity,
        querystring: {
          type: 'object',
          properties: {
            userId: { type: 'string' },
          },
        },
      },
    },
    async (req, reply) => {
      // userId verilmezse token sahibinin kayitlari; baskasininkini sadece SYSTEM_ADMIN gorebilir
      const requested = req.query.userId !== undefined ? Number(req.query.userId) : req.user.userId;
      if (!Number.isInteger(requested)) {
        return reply.status(400).send({ error: 'BAD_REQUEST', message: 'userId sayı olmalıdır.' });
      }
      if (requested !== req.user.userId && req.user.role !== 'SYSTEM_ADMIN') {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Başka bir kullanıcının kayıtları görüntülenemez.' });
      }
      const res = await forwardRequest(config.services.registration, `/registrations?userId=${requested}`, 'GET', undefined, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );

  app.get(
    '/api/registrations/me',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Registrations'],
        summary: 'Token sahibinin etkinlik kayıtları',
        security: bearerSecurity,
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.registration, `/registrations?userId=${req.user.userId}`, 'GET', undefined, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );

  app.post(
    '/api/registrations',
    {
      ...docsOnlyBody,
      preHandler: [verifyJwt],
      schema: {
        tags: ['Registrations'],
        summary: 'Etkinliğe kayıt ol (userId token\'dan alınır)',
        security: bearerSecurity,
        body: {
          type: 'object',
          additionalProperties: true,
          properties: {
            userId: { type: 'number', description: 'İsteğe bağlı; verilirse token\'daki userId ile aynı olmalıdır.' },
            eventId: { type: 'number' },
          },
        },
      },
    },
    async (req, reply) => {
      const body = (req.body ?? {}) as { userId?: number; eventId?: number };
      // Body'deki userId'ye guvenme: token'daki ile ayni olmali
      if (body.userId !== undefined && Number(body.userId) !== req.user.userId) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Başka bir kullanıcı adına kayıt yapılamaz.' });
      }
      const payload = { ...body, userId: req.user.userId };
      const res = await forwardRequest(config.services.registration, '/registrations', 'POST', payload, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/registrations/:id',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Registrations'],
        summary: 'Kaydı iptal et (yalnızca kaydın sahibi veya SYSTEM_ADMIN)',
        security: bearerSecurity,
        params: idParams,
      },
    },
    async (req, reply) => {
      if (!/^[1-9]\d*$/.test(req.params.id)) {
        return reply.status(400).send({ error: 'BAD_REQUEST', message: 'Kayıt id pozitif bir sayı olmalıdır.' });
      }
      const id = req.params.id;

      // Registration Service kimlik dogrulamasi yapmiyor: kaydin sahibini once burada kontrol et
      const existing = await forwardRequest<{ userId?: number }>(config.services.registration, `/registrations/${id}`, 'GET', undefined, getAuthHeaders(req));
      if (existing.status !== 200) {
        return reply.status(existing.status).send(existing.data);
      }
      const ownerId = Number((existing.data as { userId?: number }).userId);
      if (ownerId !== req.user.userId && req.user.role !== 'SYSTEM_ADMIN') {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Başka bir kullanıcının kaydı iptal edilemez.' });
      }

      const res = await forwardRequest(config.services.registration, `/registrations/${id}`, 'DELETE', undefined, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );

  // Canli Akis Baslatma
  app.post(
    '/api/stream/start',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Live Stream'],
        summary: 'Canlı veri akışını başlat',
        security: bearerSecurity,
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.liveData, '/stream/start', 'POST', req.body, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );

  app.get<{ Params: { id: string } }>(
    '/api/clubs/:id/events',
    {
      schema: {
        tags: ['Clubs'],
        summary: 'Bir kulübün etkinliklerini listele',
        params: idParams,
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.clubEvent, `/clubs/${req.params.id}/events`, 'GET');
      return reply.status(res.status).send(res.data);
    }
  );

  app.post(
    '/api/stream/stop',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Live Stream'],
        summary: 'Canlı veri akışını durdur',
        security: bearerSecurity,
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.liveData, '/stream/stop', 'POST', req.body, getAuthHeaders(req));
      return reply.status(res.status).send(res.data);
    }
  );
}
