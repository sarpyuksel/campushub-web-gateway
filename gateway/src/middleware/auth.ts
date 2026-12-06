import '@fastify/jwt';
import type { FastifyJWTOptions } from '@fastify/jwt';
import { FastifyReply, FastifyRequest } from 'fastify';

// Token'ın içindeki alanları TypeScript'e tanıt: request.user.userId yazabilelim
declare module '@fastify/jwt' {
  interface FastifyJWT {
    user: { userId: number; role: string; name?: string; sub?: string; exp?: number };
  }
}

export type TokenExtractor = NonNullable<NonNullable<FastifyJWTOptions['verify']>['extractToken']>;

export function createVerifyJwt(extractToken?: TokenExtractor) {
  return async function verifyJwtHandler(request: FastifyRequest, reply: FastifyReply) {
    try {
      if (extractToken) {
        await request.jwtVerify({
          extractToken,
        } as Parameters<FastifyRequest['jwtVerify']>[0]);
      } else {
        await request.jwtVerify();
      }
    } catch (err) {
      // Sadece hata nedeni loglanir; token / Authorization header asla loglanmaz
      const e = err as { code?: string; message?: string };
      request.log.warn({ reason: e.code ?? 'UNKNOWN', detail: e.message }, 'JWT dogrulamasi basarisiz');
      return reply.status(401).send({
        error: 'UNAUTHORIZED',
        message: 'Geçersiz veya eksik JWT token.',
      });
    }
  };
}

export const verifyJwt = createVerifyJwt();
