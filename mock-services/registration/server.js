import { pathToFileURL } from 'node:url';
import { createApp, start, getUser } from '../shared/common.js';
import { initialRegistrations } from '../shared/seed.js';

// eventUrl: etkinlik bilgisini soracağımız club-event servisi (env: EVENT_URL)
export function build({ eventUrl = process.env.EVENT_URL || 'http://localhost:4002' } = {}) {
  const app = createApp('registration-service');
  const registrations = []; // RegistrationResponse[]

  // Hazır kayıtlar: gerçek kayıt olarak eklenir, listede de görünür.
  for (const [eventId, n] of Object.entries(initialRegistrations)) {
    for (let i = 0; i < n; i++) {
      registrations.push({ registrationId: registrations.length + 1, userId: 1000 + registrations.length, eventId: Number(eventId), status: 'REGISTERED' });
    }
  }

  const unauthorized = (reply) => reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Geçersiz veya eksik token' });
  const registeredCount = (eventId) => registrations.filter((r) => r.eventId === eventId && r.status === 'REGISTERED').length;

  // Etkinliği club-event servisinden sorar.
  async function fetchEvent(eventId) {
    try {
      const res = await fetch(`${eventUrl}/events/${eventId}`, { signal: AbortSignal.timeout(3000) });
      if (res.status === 404) return { notFound: true };
      if (!res.ok) return { unavailable: true };
      return { event: await res.json() };
    } catch {
      return { unavailable: true };
    }
  }

  // POST /registrations { userId, eventId } -> RegistrationResponse
  app.post('/registrations', async (req, reply) => {
    if (!getUser(req)) return unauthorized(reply);
    const userId = Number(req.body?.userId);
    const eventId = Number(req.body?.eventId);
    if (!userId || !eventId) return reply.code(400).send({ error: 'VALIDATION_ERROR', message: 'userId ve eventId gerekli' });

    const found = await fetchEvent(eventId);
    if (found.notFound) return reply.code(404).send({ error: 'EVENT_NOT_FOUND', message: 'Etkinlik bulunamadı' });
    if (found.unavailable) return reply.code(503).send({ error: 'SERVICE_UNAVAILABLE', message: 'Etkinlik servisine ulaşılamıyor' });

    if (registrations.some((r) => r.userId === userId && r.eventId === eventId && r.status === 'REGISTERED'))
      return reply.code(409).send({ error: 'ALREADY_REGISTERED', message: 'Bu etkinliğe zaten kayıtlısın' });
    if (registeredCount(eventId) >= found.event.capacity)
      return reply.code(409).send({ error: 'EVENT_FULL', message: 'Etkinlik kontenjanı dolu' });

    const reg = { registrationId: registrations.length + 1, userId, eventId, status: 'REGISTERED' };
    registrations.push(reg);
    return reply.code(201).send(reg);
  });

  // GET /registrations?userId=1&eventId=2  (ikisi de isteğe bağlı)
  app.get('/registrations', async (req, reply) => {
    if (!getUser(req)) return unauthorized(reply);
    const { userId, eventId } = req.query;
    return registrations.filter((r) => (!userId || r.userId === Number(userId)) && (!eventId || r.eventId === Number(eventId)));
  });

  app.get('/registrations/me', async (req, reply) => {
    const p = getUser(req);
    if (!p) return unauthorized(reply);
    return registrations.filter((r) => r.userId === p.sub);
  });

  // DELETE /registrations/:id -> RegistrationResponse (status: CANCELLED)
  app.delete('/registrations/:id', async (req, reply) => {
    if (!getUser(req)) return unauthorized(reply);
    const reg = registrations.find((r) => r.registrationId === Number(req.params.id));
    if (!reg) return reply.code(404).send({ error: 'REGISTRATION_NOT_FOUND', message: 'Kayıt bulunamadı' });
    reg.status = 'CANCELLED';
    return reg;
  });
  return app;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) start(build(), 4003);
