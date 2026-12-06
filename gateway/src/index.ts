import Fastify, { FastifyError } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import websocket from '@fastify/websocket';
import { config } from './config';
import { registerGatewayRoutes } from './routes/gatewayRoutes';
import { registerWsRoutes } from './routes/wsRoutes';
import { HealthResponse } from '../../shared/types';

function redactTokenInUrl(url?: string): string | undefined {
  if (!url) return url;
  return url.replace(/([?&]token=)[^&]*/gi, '$1[REDACTED]');
}

async function start() {
  const app = Fastify({
    logger: {
      serializers: {
        req(request) {
          return {
            method: request.method,
            url: redactTokenInUrl(request.url),
            host: request.host,
            remoteAddress: request.ip,
            remotePort: request.socket?.remotePort,
          };
        },
      },
    },
  });

  await app.register(cors, { origin: true });
  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: { algorithm: config.jwtAlgorithm },
    verify: { algorithms: [config.jwtAlgorithm] },
  });
  await app.register(websocket);

  // OpenAPI semasi rotalardan once kaydedilmeli: swagger, rota tanimlarini onRoute ile toplar
  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: {
        title: 'CampusHub API Gateway',
        description: 'CampusHub mikroservisleri için merkezi API Gateway dokümantasyonu',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });

  app.setNotFoundHandler((request, reply) => {
    return reply.status(404).send({
      error: 'NOT_FOUND',
      message: `İstenen rota bulunamadı: ${request.method} ${request.url}`,
    });
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    request.log.error(error);

    if (error.validation || error.statusCode === 400) {
      return reply.status(400).send({
        error: 'BAD_REQUEST',
        message: error.message || 'Geçersiz istek formatı.',
      });
    }

    if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
      return reply.status(error.statusCode).send({
        error: error.code || 'CLIENT_ERROR',
        message: error.message || 'İstek işlenemedi.',
      });
    }

    return reply.status(500).send({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Gateway üzerinde beklenmedik bir hata oluştu.',
    });
  });

  app.get(
    '/health',
    {
      schema: {
        tags: ['System'],
        summary: 'Gateway sağlık kontrolü',
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string' },
              service: { type: 'string' },
              version: { type: 'string' },
            },
          },
        },
      },
    },
    async (): Promise<HealthResponse> => {
      return {
        status: 'UP',
        service: 'api-gateway',
        version: '1.0.0',
      };
    }
  );

  await registerGatewayRoutes(app);
  await registerWsRoutes(app);

  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`Gateway ayakta: http://localhost:${config.port}/health`);
  console.log(`Swagger arayüzü: http://localhost:${config.port}/docs`);
  console.log(`WebSocket akışı: ws://localhost:${config.port}/ws/stream`);
}

start().catch((err) => {
  console.error('Gateway başlatılamadı:', err);
  process.exit(1);
});