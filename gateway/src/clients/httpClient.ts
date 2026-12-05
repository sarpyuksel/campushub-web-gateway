import { config } from '../config';

export interface ErrorBody {
  error: string;
  message: string;
}

function isErrorBody(value: unknown): value is ErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Record<string, unknown>).error === 'string' &&
    typeof (value as Record<string, unknown>).message === 'string'
  );
}

function defaultErrorCodeForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    default:
      return status >= 500 ? 'UPSTREAM_ERROR' : 'REQUEST_ERROR';
  }
}

export async function forwardRequest<T>(
  baseUrl: string,
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown,
  headers: Record<string, string> = {}
): Promise<{ status: number; data: T | ErrorBody }> {
  try {
    const requestHeaders: Record<string, string> = { ...headers };
    if (body !== undefined) {
      requestHeaders['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });

    if (response.status === 204) {
      return { status: 204, data: {} as T };
    }

    const rawText = await response.text();
    if (!rawText.trim()) {
      if (response.ok) {
        return { status: response.status, data: {} as T };
      }
      if (response.status >= 400 && response.status < 500) {
        return {
          status: response.status,
          data: {
            error: defaultErrorCodeForStatus(response.status),
            message: `Hedef servis ${response.status} hatası döndü.`,
          },
        };
      }
      return {
        status: 502,
        data: {
          error: 'BAD_GATEWAY',
          message: 'Hedef servisten boş veya geçersiz hata yanıtı alındı.',
        },
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        status: 502,
        data: {
          error: 'BAD_GATEWAY',
          message: 'Hedef servisten bozuk veya geçersiz yanıt alındı.',
        },
      };
    }

    if (response.status >= 400 && !isErrorBody(parsed)) {
      const obj = typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : null;
      const fallbackMessage =
        typeof obj?.message === 'string'
          ? obj.message
          : typeof obj?.detail === 'string'
            ? obj.detail
            : `Hedef servis ${response.status} hatası döndü.`;

      return {
        status: response.status,
        data: {
          error: defaultErrorCodeForStatus(response.status),
          message: fallbackMessage,
        },
      };
    }

    return { status: response.status, data: parsed as T };
  } catch (err) {
    const errName = err instanceof Error ? err.name : '';
    const isTimeout = errName === 'TimeoutError' || errName === 'AbortError';

    if (isTimeout) {
      return {
        status: 504,
        data: {
          error: 'GATEWAY_TIMEOUT',
          message: 'Hedef servisten zaman aşımı nedeniyle yanıt alınamadı.',
        },
      };
    }

    return {
      status: 503,
      data: {
        error: 'SERVICE_UNAVAILABLE',
        message: 'Hedef servis şu anda kullanılamıyor.',
      },
    };
  }
}