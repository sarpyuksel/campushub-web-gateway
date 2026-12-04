import { FastifyInstance } from 'fastify';
import { config } from '../config';
import { forwardRequest } from '../clients/httpClient';
import { verifyJwt } from '../middleware/auth';

export async function registerGatewayRoutes(app: FastifyInstance) {
  // Auth Rotaları
  app.post(
    '/api/auth/register',
    {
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

  // Kulüp Rotaları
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

  app.post(
    '/api/clubs',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Clubs'],
        summary: 'Yeni kulüp oluştur',
        security: [{ bearerAuth: [] }],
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
      const res = await forwardRequest(config.services.clubEvent, '/clubs', 'POST', req.body);
      return reply.status(res.status).send(res.data);
    }
  );

  // Etkinlik Rotaları
  app.get(
    '/api/events',
    {
      schema: {
        tags: ['Events'],
        summary: 'Tüm etkinlikleri listele',
      },
    },
    async (_req, reply) => {
      const res = await forwardRequest(config.services.clubEvent, '/events', 'GET');
      return reply.status(res.status).send(res.data);
    }
  );

  app.get<{ Params: { id: string } }>(
    '/api/events/:id',
    {
      schema: {
        tags: ['Events'],
        summary: 'Tek bir etkinliğin detayını getir',
        params: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
        },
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
      preHandler: [verifyJwt],
      schema: {
        tags: ['Events'],
        summary: 'Yeni etkinlik oluştur',
        security: [{ bearerAuth: [] }],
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
      const res = await forwardRequest(config.services.clubEvent, '/events', 'POST', req.body);
      return reply.status(res.status).send(res.data);
    }
  );

  // Etkinlik Kayıt Rotaları
  app.get<{ Querystring: { userId?: string } }>(
    '/api/registrations',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Registrations'],
        summary: 'Kullanıcının etkinlik kayıtlarını listele',
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            userId: { type: 'string' },
          },
        },
      },
    },
    async (req, reply) => {
      const query = req.query.userId ? `?userId=${encodeURIComponent(req.query.userId)}` : '';
      const res = await forwardRequest(config.services.registration, `/registrations${query}`, 'GET');
      return reply.status(res.status).send(res.data);
    }
  );

  app.post(
    '/api/registrations',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Registrations'],
        summary: 'Etkinliğe kayıt ol',
        security: [{ bearerAuth: [] }],
        body: {
          type: 'object',
          additionalProperties: true,
          properties: {
            userId: { type: 'number' },
            eventId: { type: 'number' },
          },
        },
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.registration, '/registrations', 'POST', req.body);
      return reply.status(res.status).send(res.data);
    }
  );

  // Canlı Akış Başlatma
  app.post(
    '/api/stream/start',
    {
      preHandler: [verifyJwt],
      schema: {
        tags: ['Live Stream'],
        summary: 'Canlı veri akışını başlat',
        security: [{ bearerAuth: [] }],
      },
    },
    async (req, reply) => {
      const res = await forwardRequest(config.services.liveData, '/stream/start', 'POST', req.body);
      return reply.status(res.status).send(res.data);
    }
  );
}