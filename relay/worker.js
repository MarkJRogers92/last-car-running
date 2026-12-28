export { RoomRelay } from './room.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return origin === 'https://markjrogers92.github.io' || LOCAL_ORIGIN_RE.test(origin);
}

function corsHeaders(origin) {
  const headers = {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
  if (origin) headers.Vary = 'Origin';
  return headers;
}

function generateCode() {
  const limit = 256 - (256 % ALPHABET.length);
  let code = '';
  while (code.length < 4) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b < limit) {
        code += ALPHABET[b % ALPHABET.length];
        if (code.length === 4) break;
      }
    }
  }
  return code;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!isAllowedOrigin(origin)) {
      return new Response('Forbidden origin', { status: 403 });
    }
    const headers = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response('ok', { status: 200, headers: { ...headers, 'Content-Type': 'text/plain' } });
    }

    if (request.method === 'POST' && url.pathname === '/room') {
      for (let attempt = 0; attempt < 16; attempt++) {
        const code = generateCode();
        const stub = env.ROOM.get(env.ROOM.idFromName(code));
        const res = await stub.fetch('https://room.internal/status');
        const status = await res.json();
        if (!status.active) {
          return new Response(JSON.stringify({ code }), {
            status: 200,
            headers: { ...headers, 'Content-Type': 'application/json' },
          });
        }
      }
      return new Response(JSON.stringify({ error: 'Unable to allocate room code' }), {
        status: 503,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (request.method === 'GET' && url.pathname === '/ws') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade', { status: 426, headers });
      }
      const code = (url.searchParams.get('code') || '').toUpperCase();
      const role = url.searchParams.get('role');
      if (!CODE_RE.test(code) || (role !== 'create' && role !== 'join')) {
        return new Response('Invalid room code or role', { status: 400, headers });
      }
      const stub = env.ROOM.get(env.ROOM.idFromName(code));
      return stub.fetch(request);
    }

    return new Response('Not found', { status: 404, headers });
  },
};
