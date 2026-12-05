import Fastify, { FastifyError } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { config } from './config';
import { registerGatewayRoutes } from './routes/gatewayRoutes';
import { HealthResponse } from '../../shared/types';

async function start() {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });
  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: { algorithm: config.jwtAlgorithm },
    verify: { algorithms: [config.jwtAlgorithm] },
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

  app.get('/health', async (): Promise<HealthResponse> => {
    return {
      status: 'UP',
      service: 'api-gateway',
      version: '1.0.0',
    };
  });

  await registerGatewayRoutes(app);

  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`Gateway ayakta: http://localhost:${config.port}/health`);
}

start().catch((err) => {
  console.error('Gateway başlatılamadı:', err);
  process.exit(1);
});