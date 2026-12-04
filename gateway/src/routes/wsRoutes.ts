import { FastifyInstance } from 'fastify';
import '@fastify/websocket';
import { WebSocket, RawData } from 'ws';
import { config } from '../config';

function extractToken(queryToken?: string, authHeader?: string): string | null {
  if (queryToken && queryToken.trim().length > 0) {
    return queryToken.trim();
  }
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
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
    { websocket: true },
    (socket, req) => {
      const token = extractToken(req.query.token, req.headers.authorization);

      if (!token) {
        socket.close(1008, 'Unauthorized: missing token');
        return;
      }

      try {
        app.jwt.verify(token);
      } catch {
        socket.close(1008, 'Unauthorized: invalid token');
        return;
      }

      const upstreamUrl = `${config.services.liveDataWs}/ws/stream`;
      const pendingMessages: Array<{ data: RawData; isBinary: boolean }> = [];

      const upstream = new WebSocket(upstreamUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        handshakeTimeout: config.requestTimeoutMs,
      });

      upstream.on('open', () => {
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
        req.log.error({ err }, 'Client WebSocket error');
        if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) {
          upstream.close();
        }
      });

      socket.on('close', () => {
        if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) {
          upstream.close();
        }
      });
    }
  );
}