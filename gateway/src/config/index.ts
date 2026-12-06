import dotenv from 'dotenv';
dotenv.config();

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error('JWT_SECRET tanımlı değil. .env.example dosyasını gateway/.env olarak kopyalayın.');
}

const liveDataUrl = (process.env.LIVE_DATA_URL || 'http://localhost:4004').replace(/\/+$/, '');
const defaultLiveDataWsUrl = `${liveDataUrl.replace(/^http/, 'ws')}/ws`;
const liveDataWs = process.env.LIVE_DATA_WS_URL?.trim() || defaultLiveDataWsUrl;
const wsHeartbeatMs = Number(process.env.WS_HEARTBEAT_MS) || 30_000;

export const config = {
  port: Number(process.env.PORT) || 8000,
  jwtSecret,
  jwtAlgorithm: (process.env.JWT_ALGORITHM || 'HS512') as 'HS256' | 'HS384' | 'HS512',
  requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS) || 5000,
  wsHeartbeatMs,
  services: {
    auth: process.env.AUTH_URL || 'http://localhost:4001',
    clubEvent: process.env.EVENT_URL || 'http://localhost:4002',
    registration: process.env.REGISTRATION_URL || 'http://localhost:4003',
    ai: process.env.AI_URL || 'http://localhost:4005',
    liveData: liveDataUrl,
    liveDataWs,
  },
};
