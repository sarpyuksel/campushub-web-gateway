import Fastify, { FastifyError } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { config } from './config';
import { registerGatewayRoutes } from './routes/gatewayRoutes';
import { HealthResponse } from '../../shared/types';

async function start() {
  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: { algorithm: config.jwtAlgorithm },
    verify: { algorithms: [config.jwtAlgorithm] },
  });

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

  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`Gateway ayakta: http://localhost:${config.port}/health`);
  console.log(`Swagger arayüzü: http://localhost:${config.port}/docs`);
}

start().catch((err) => {
  console.error('Gateway başlatılamadı:', err);
  process.exit(1);
});