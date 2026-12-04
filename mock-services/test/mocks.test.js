import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build as auth } from '../auth/server.js';
import { build as event } from '../club-event/server.js';
import { build as reg } from '../registration/server.js';
import { build as live } from '../live-ws/server.js';
import { signToken } from '../shared/common.js';
import { WebSocket } from 'ws';

const login = async (a) => (await a.inject({ method: 'POST', url: '/auth/login', payload: { email: 'test@campus.edu', password: '123456' } })).json();

test('auth: login LoginResponse döner, yanlış şifre 401', async () => {
  const a = auth();
  const body = await login(a);
  assert.equal(typeof body.token, 'string');
  assert.equal(body.userId, 1);
  // Gateway sozlesmesi: HS512 imza, payload'da userId
  const [h, p] = body.token.split('.').slice(0, 2).map((s) => JSON.parse(Buffer.from(s, 'base64url').toString()));
  assert.equal(h.alg, 'HS512');
  assert.equal(p.userId, 1);
  assert.equal(p.sub, 1);
  const bad = await a.inject({ method: 'POST', url: '/auth/login', payload: { email: 'x', password: 'y' } });
  assert.equal(bad.statusCode, 401);
  assert.equal(bad.json().error, 'INVALID_CREDENTIALS');
});

test('auth: register UserResponse döner, aynı e-posta 409', async () => {
  const a = auth();
  const p = { name: 'A', email: 'a@a.com', password: '1' };
  const ok = await a.inject({ method: 'POST', url: '/auth/register', payload: p });
  assert.equal(ok.statusCode, 201);
  assert.deepEqual(Object.keys(ok.json()).sort(), ['email', 'id', 'name', 'role']);
  assert.equal((await a.inject({ method: 'POST', url: '/auth/register', payload: p })).statusCode, 409);
});

test('club-event: alanlar tiplere uygun, 404', async () => {
  const e = event();
  const list = (await e.inject('/events')).json();
  assert.equal(list.length, 3);
  assert.equal(typeof list[0].startTime, 'string');
  assert.equal(typeof list[0].capacity, 'number');
  assert.equal((await e.inject('/events/999')).statusCode, 404);
  const created = await e.inject({ method: 'POST', url: '/events', payload: { clubId: 1, title: 'T', description: 'D', startTime: '2030-12-01T10:00:00Z', capacity: 5 } });
  assert.equal(created.statusCode, 201);
  assert.deepEqual(created.json().categories, ['TECHNOLOGY']);
  assert.equal(created.json().categoryConfidence, 0.92);
  const future = (await e.inject('/events')).json().every((ev) => new Date(ev.startTime) > new Date());
  assert.ok(future, 'seed etkinlikleri gelecekte olmalı');
});

// Registration, etkinliği club-event servisine sorar; testte gerçek bir club-event açıyoruz.
async function setup() {
  const ev = event();
  await ev.listen({ port: 0, host: '127.0.0.1' });
  const eventUrl = `http://127.0.0.1:${ev.server.address().port}`;
  const r = reg({ eventUrl });
  const h = { authorization: `Bearer ${signToken({ sub: 1, userId: 1 })}` };
  const post = (eventId, userId = 1) => r.inject({ method: 'POST', url: '/registrations', headers: h, payload: { userId, eventId } });
  return { ev, r, h, post, eventUrl };
}

test('registration: token yok 401', async () => {
  const { ev, r } = await setup();
  assert.equal((await r.inject({ method: 'POST', url: '/registrations', payload: { userId: 1, eventId: 1 } })).statusCode, 401);
  await ev.close();
});

test('registration: kayıt, çift kayıt, kontenjan dolu, iptal', async () => {
  const { ev, r, h, post } = await setup();
  const first = await post(2);
  assert.equal(first.statusCode, 201);
  assert.equal(first.json().status, 'REGISTERED');
  assert.equal((await post(2)).json().error, 'ALREADY_REGISTERED');
  const full = await post(3);
  assert.equal(full.statusCode, 409);
  assert.equal(full.json().error, 'EVENT_FULL');
  const cancel = await r.inject({ method: 'DELETE', url: `/registrations/${first.json().registrationId}`, headers: h });
  assert.equal(cancel.json().status, 'CANCELLED');
  assert.equal((await r.inject({ method: 'GET', url: '/registrations/me', headers: h })).json().length, 1);
  await ev.close();
});

test('registration: ?eventId filtresi hazır kayıtları gösterir (etkinlik 3 dolu)', async () => {
  const { ev, r, h } = await setup();
  const list = (await r.inject({ method: 'GET', url: '/registrations?eventId=3', headers: h })).json();
  assert.equal(list.length, 2);
  assert.ok(list.every((x) => x.eventId === 3 && x.status === 'REGISTERED'));
  await ev.close();
});

test('registration: sonradan eklenen yeni etkinliğe kayıt olunabilir', async () => {
  const { ev, post, eventUrl } = await setup();
  const created = await (await fetch(`${eventUrl}/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clubId: 1, title: 'Yeni', description: 'D', startTime: '2030-01-01T10:00:00Z', capacity: 1 }) })).json();
  assert.equal(created.id, 4);
  assert.equal((await post(created.id)).statusCode, 201);
  assert.equal((await post(created.id, 2)).json().error, 'EVENT_FULL');
  await ev.close();
});

test('registration: olmayan etkinlik 404, club-event kapalıysa 503', async () => {
  const { ev, post } = await setup();
  assert.equal((await post(999)).statusCode, 404);
  await ev.close();
  const down = await post(1);
  assert.equal(down.statusCode, 503);
  assert.equal(down.json().error, 'SERVICE_UNAVAILABLE');
});

test('hata bayrağı: ?fail=503 ve /health etkilenmez', async () => {
  const e = event();
  const f = await e.inject('/events?fail=503');
  assert.equal(f.statusCode, 503);
  assert.deepEqual(Object.keys(f.json()).sort(), ['error', 'message']);
  const h = await e.inject('/health?fail=500');
  assert.equal(h.statusCode, 200);
  assert.deepEqual(Object.keys(h.json()).sort(), ['service', 'status', 'version']);
});

test('live ws: start gelene kadar akmaz, start ile LiveEventMessage akar, stop ile durur', async () => {
  const s = live({ rate: 50 });
  await new Promise((r) => s.listen(0, r));
  const ws = new WebSocket(`ws://localhost:${s.address().port}/live`);
  const msgs = [];
  ws.on('message', (m) => msgs.push(JSON.parse(m)));
  await new Promise((r) => ws.on('open', r));
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(msgs.length, 0, 'start gelmeden veri akmamalı');
  ws.send(JSON.stringify({ type: 'start' }));
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(msgs.length >= 5);
  assert.deepEqual(Object.keys(msgs[0]).sort(), ['action', 'eventId', 'timestamp', 'userId']);
  assert.ok(['VIEW', 'CLICK', 'REGISTER', 'CANCEL'].includes(msgs[0].action));
  ws.send(JSON.stringify({ type: 'stop' }));
  await new Promise((r) => setTimeout(r, 100));
  const n = msgs.length;
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(msgs.length, n);
  ws.close(); s.close();
});