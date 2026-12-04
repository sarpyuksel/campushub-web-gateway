import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import websocket from '@fastify/websocket';
import { config } from './config';
import { registerGatewayRoutes } from './routes/gatewayRoutes';
import { registerWsRoutes } from './routes/wsRoutes';
import { HealthResponse } from '../../shared/types';

async function start() {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });
  await app.register(jwt, { secret: config.jwtSecret });
  await app.register(websocket);

  app.get('/health', async (): Promise<HealthResponse> => {
    return {
      status: 'UP',
      service: 'api-gateway',
      version: '1.0.0',
    };
  });

  await registerGatewayRoutes(app);
  await registerWsRoutes(app);

  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`Gateway ayakta: http://localhost:${config.port}/health`);
  console.log(`WebSocket akışı: ws://localhost:${config.port}/ws/stream`);
}

start().catch((err) => {
  console.error('Gateway başlatılamadı:', err);
  process.exit(1);
});