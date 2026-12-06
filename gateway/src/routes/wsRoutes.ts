import { FastifyInstance } from 'fastify';
import '@fastify/websocket';
import { WebSocket, RawData } from 'ws';
import { config } from '../config';

function extractToken(queryToken?: string, authHeader?: string): string | null {
  if (queryToken && queryToken.trim().length > 0) {
    return queryToken.trim();
  }
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    return token.length > 0 ? token : null;
  }
  return null;
}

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
    },
    (socket, req) => {
      const token = extractToken(req.query.token, req.headers.authorization);

      if (!token) {
        req.log.warn({ reason: 'MISSING_TOKEN' }, 'WebSocket JWT dogrulamasi basarisiz');
        socket.close(1008, 'Unauthorized: missing token');
        return;
      }

      try {
        app.jwt.verify(token);
      } catch (err) {
        // Sadece hata nedeni loglanir; token / Authorization header asla loglanmaz
        const e = err as { code?: string; message?: string };
        req.log.warn(
          { reason: e.code ?? 'UNKNOWN', detail: e.message },
          'WebSocket JWT dogrulamasi basarisiz'
        );
        socket.close(1008, 'Unauthorized: invalid token');
        return;
      }

      const upstreamUrl = config.services.liveDataWs;
      const pendingMessages: Array<{ data: RawData; isBinary: boolean }> = [];
      let clientClosed = false;

      const upstream = new WebSocket(upstreamUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        handshakeTimeout: config.requestTimeoutMs,
      });

      const closeUpstream = () => {
        if (upstream.readyState === WebSocket.OPEN) {
          upstream.close();
        } else if (upstream.readyState === WebSocket.CONNECTING) {
          upstream.terminate();
        }
      };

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
        if (clientClosed) return;
        req.log.error({ err, upstreamUrl }, 'Upstream WebSocket connection failed');
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close(1011, 'Live data service unavailable');
        }
      });

      upstream.on('close', (code, reason) => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.close(toSafeCloseCode(code), reason.toString());
        }
      });

      socket.on('message', (data: RawData, isBinary: boolean) => {
        if (upstream.readyState === WebSocket.OPEN) {
          upstream.send(data, { binary: isBinary });
        } else if (upstream.readyState === WebSocket.CONNECTING) {
          pendingMessages.push({ data, isBinary });
        }
      });

      socket.on('error', (err) => {
        clientClosed = true;
        req.log.error({ err }, 'Client WebSocket error');
        closeUpstream();
      });

      socket.on('close', () => {
        clientClosed = true;
        closeUpstream();
      });
    }
  );
}
