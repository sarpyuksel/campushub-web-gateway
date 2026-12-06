import { FastifyInstance } from 'fastify';
import '@fastify/websocket';
import { WebSocket, RawData } from 'ws';
import { config } from '../config';
import { createVerifyJwt } from '../middleware/auth';

const MAX_PENDING_MESSAGES = 100;
const MAX_TIMEOUT_MS = 2_147_483_647;

function extractWsToken(queryToken?: string, authHeader?: string): string | undefined {
  if (queryToken && queryToken.trim().length > 0) {
    return queryToken.trim();
  }
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    return token.length > 0 ? token : undefined;
  }
  return undefined;
}

const verifyWsJwt = createVerifyJwt((req) => {
  const query = req.query as { token?: string } | undefined;
  return extractWsToken(query?.token, req.headers.authorization);
});

function toSafeCloseCode(code: number): number {
  if (code >= 1000 && code <= 4999 && code !== 1005 && code !== 1006 && code !== 1015) {
    return code;
  }
  return 1000;
}

export async function registerWsRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { token?: string } }>(
    '/ws/stream',
    {
      websocket: true,
      schema: { hide: true },
      preValidation: [verifyWsJwt],
    },
    (socket, req) => {
      const exp = req.user?.exp;
      let msUntilExpiry: number | undefined;
      if (typeof exp === 'number') {
        msUntilExpiry = exp * 1000 - Date.now();
        if (msUntilExpiry <= 0) {
          socket.close(1008, 'Token expired');
          return;
        }
      }

      const upstreamUrl = config.services.liveDataWs;
      const pendingMessages: Array<{ data: RawData; isBinary: boolean }> = [];
      let clientClosed = false;
      let isAlive = true;

      const upstream = new WebSocket(upstreamUrl, {
        handshakeTimeout: config.requestTimeoutMs,
      });

      const closeUpstream = () => {
        if (upstream.readyState === WebSocket.OPEN) {
          upstream.close();
        } else if (upstream.readyState === WebSocket.CONNECTING) {
          upstream.terminate();
        }
      };

      let expiryTimer: ReturnType<typeof setTimeout> | undefined;

      const heartbeat = setInterval(() => {
        if (socket.readyState !== WebSocket.OPEN) {
          cleanupClientResources();
          return;
        }
        if (!isAlive) {
          req.log.warn('WebSocket istemci heartbeat yaniti alinamadi, baglanti kapatiliyor');
          clientClosed = true;
          cleanupClientResources();
          socket.terminate();
          return;
        }
        isAlive = false;
        socket.ping();
      }, config.wsHeartbeatMs);
      heartbeat.unref?.();

      const stopTimers = () => {
        clearInterval(heartbeat);
        if (expiryTimer !== undefined) {
          clearTimeout(expiryTimer);
          expiryTimer = undefined;
        }
        pendingMessages.length = 0;
      };

      const cleanupClientResources = () => {
        stopTimers();
        closeUpstream();
      };

      if (msUntilExpiry !== undefined && msUntilExpiry <= MAX_TIMEOUT_MS) {
        expiryTimer = setTimeout(() => {
          req.log.info('WebSocket JWT suresi doldu, baglanti 1008 ile kapatiliyor');
          clientClosed = true;
          cleanupClientResources();
          if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
            socket.close(1008, 'Token expired');
          }
        }, msUntilExpiry);
        expiryTimer.unref?.();
      }

      socket.on('pong', () => {
        isAlive = true;
      });

      upstream.on('open', () => {
        if (clientClosed || socket.readyState !== WebSocket.OPEN) {
          upstream.close();
          return;
        }
        for (const msg of pendingMessages) {
          if (upstream.readyState === WebSocket.OPEN) {
            upstream.send(msg.data, { binary: msg.isBinary });
          }
        }
        pendingMessages.length = 0;
      });

      upstream.on('message', (data: RawData, isBinary: boolean) => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(data, { binary: isBinary });
        }
      });

      upstream.on('error', (err) => {
        stopTimers();
        if (clientClosed) return;
        req.log.error({ err, upstreamUrl }, 'Upstream WebSocket connection failed');
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close(1011, 'Live data service unavailable');
        }
      });

      upstream.on('close', (code, reason) => {
        stopTimers();
        if (socket.readyState === WebSocket.OPEN) {
          socket.close(toSafeCloseCode(code), reason.toString());
        }
      });

      socket.on('message', (data: RawData, isBinary: boolean) => {
        if (upstream.readyState === WebSocket.OPEN) {
          upstream.send(data, { binary: isBinary });
        } else if (upstream.readyState === WebSocket.CONNECTING) {
          if (pendingMessages.length < MAX_PENDING_MESSAGES) {
            pendingMessages.push({ data, isBinary });
          }
        }
      });

      socket.on('error', (err) => {
        clientClosed = true;
        req.log.error({ err }, 'Client WebSocket error');
        cleanupClientResources();
      });

      socket.on('close', () => {
        clientClosed = true;
        cleanupClientResources();
      });
    }
  );
}
