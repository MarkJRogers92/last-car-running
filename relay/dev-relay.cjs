'use strict';

const http = require('node:http');
const crypto = require('node:crypto');

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const MAX_FRAME_BYTES = 16 * 1024 * 1024;
const MAX_GUEST_CHARS = 8192; // the same limit as room.js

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

function encodeFrame(opcode, payload = Buffer.alloc(0)) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len <= 0xffff) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function buildClosePayload(code, reason = '') {
  const reasonBuf = Buffer.from(reason, 'utf8');
  const buf = Buffer.allocUnsafe(2 + reasonBuf.length);
  buf.writeUInt16BE(code, 0);
  reasonBuf.copy(buf, 2);
  return buf;
}

function createRoomEngine() {
  const rooms = new Map();

  function generateCode() {
    for (let attempt = 0; attempt < 64; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ALPHABET[crypto.randomInt(ALPHABET.length)];
      }
      if (!rooms.has(code)) return code;
    }
    throw new Error('Unable to allocate unused room code');
  }

  function hasRoom(code) {
    const room = rooms.get(String(code || '').toUpperCase());
    return Boolean(room && room.has(0) && !room.get(0).closed);
  }

  function connectPeer(rawCode, role, transport) {
    const code = String(rawCode || '').toUpperCase();
    const room = rooms.get(code) || new Map();

    if (role === 'create') {
      if (room.has(0)) {
        transport.closeWith(4001, 'Room already has host');
        return null;
      }
      rooms.set(code, room);
      const peer = { peerId: 0, role: 'host', code, closed: false, transport };
      room.set(0, peer);
      transport.sendText(JSON.stringify({ sys: 'welcome', peerId: 0, role: 'host', code }));

      return {
        onText(raw) {
          if (peer.closed) return;
          let msg;
          try {
            msg = JSON.parse(raw);
          } catch {
            return;
          }
          if (!msg || typeof msg !== 'object' || msg.m === undefined) return;
          const out = typeof msg.m === 'string' ? msg.m : JSON.stringify(msg.m);
          const to = msg.to;
          if (to === undefined || to === null || to === '*') {
            for (const p of room.values()) {
              if (p.role === 'guest' && !p.closed) p.transport.sendText(out);
            }
          } else {
            const target = room.get(Number(to));
            if (target && target.role === 'guest' && !target.closed) {
              target.transport.sendText(out);
            }
          }
        },
        onClose() {
          if (peer.closed) return;
          peer.closed = true;
          room.delete(0);
          const notice = JSON.stringify({ sys: 'host_left' });
          for (const g of Array.from(room.values())) {
            if (g.role !== 'guest' || g.closed) continue;
            g.transport.sendText(notice);
            g.closed = true;
            g.transport.closeWith(4000, 'Host disconnected');
            room.delete(g.peerId);
          }
          if (room.size === 0) rooms.delete(code);
        },
      };
    }

    if (role === 'join') {
      const host = room.get(0);
      if (!host || host.closed) {
        transport.closeWith(4004, 'No active host');
        return null;
      }

      let peerId = -1;
      for (let id = 1; id <= 3; id++) {
        if (!room.has(id)) {
          peerId = id;
          break;
        }
      }
      if (peerId === -1) {
        transport.closeWith(4001, 'Room full');
        return null;
      }

      const peer = { peerId, role: 'guest', code, closed: false, transport };
      room.set(peerId, peer);
      transport.sendText(JSON.stringify({ sys: 'welcome', peerId, role: 'guest', code }));
      if (!host.closed) {
        host.transport.sendText(JSON.stringify({ sys: 'peer_join', peerId }));
      }

      return {
        onText(raw) {
          if (peer.closed || raw.length > MAX_GUEST_CHARS) return;
          let msg;
          try {
            msg = JSON.parse(raw);
          } catch {
            return;
          }
          if (msg === undefined) return;
          if (!host.closed) {
            host.transport.sendText(JSON.stringify({ from: peerId, m: msg }));
          }
        },
        onClose() {
          if (peer.closed) return;
          peer.closed = true;
          room.delete(peerId);
          if (!host.closed) {
            host.transport.sendText(JSON.stringify({ sys: 'peer_leave', peerId }));
          }
          if (room.size === 0) rooms.delete(code);
        },
      };
    }

    transport.closeWith(1002, 'Invalid role');
    return null;
  }

  return { rooms, generateCode, hasRoom, connectPeer };
}

function createMemoryRelay() {
  const engine = createRoomEngine();
  const sockets = new Set();

  function createRoom() {
    return { code: engine.generateCode() };
  }

  function connect({ code, role } = {}) {
    const normalizedCode = String(code || '').toUpperCase();
    const listeners = { open: [], message: [], close: [], error: [] };
    let peerCtrl = null;
    let closeDispatched = false;

    const ws = {
      CONNECTING: 0,
      OPEN: 1,
      CLOSING: 2,
      CLOSED: 3,
      readyState: 0,
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      addEventListener(type, fn, options) {
        if (typeof fn !== 'function' || !listeners[type]) return;
        const once = Boolean(options && options.once);
        listeners[type].push({ fn, once });
      },
      removeEventListener(type, fn) {
        const list = listeners[type];
        if (!list) return;
        for (let i = list.length - 1; i >= 0; i--) {
          if (list[i].fn === fn) list.splice(i, 1);
        }
      },
      send(data) {
        if (ws.readyState === 0) {
          throw new Error('WebSocket is still in CONNECTING state');
        }
        if (ws.readyState !== 1 || !peerCtrl) return;
        const text = typeof data === 'string'
          ? data
          : Buffer.isBuffer(data) || ArrayBuffer.isView(data)
            ? Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('utf8')
            : String(data);
        queueMicrotask(() => {
          if (ws.readyState === 1 && peerCtrl) {
            peerCtrl.onText(text);
          }
        });
      },
      close(closeCode = 1000, reason = '') {
        if (ws.readyState === 2 || ws.readyState === 3) return;
        ws.readyState = 2;
        queueMicrotask(() => {
          if (peerCtrl) peerCtrl.onClose();
          finishClose(closeCode, reason, true);
        });
      },
    };

    function dispatch(type, event) {
      const prop = ws[`on${type}`];
      if (typeof prop === 'function') {
        prop.call(ws, event);
      }
      const list = listeners[type];
      if (!list || list.length === 0) return;
      for (const entry of list.slice()) {
        if (entry.once) {
          const idx = list.indexOf(entry);
          if (idx !== -1) list.splice(idx, 1);
        }
        entry.fn.call(ws, event);
      }
    }

    function finishClose(closeCode, reason, wasClean) {
      if (closeDispatched) return;
      closeDispatched = true;
      ws.readyState = 3;
      sockets.delete(ws);
      dispatch('close', { code: closeCode, reason: reason || '', wasClean: Boolean(wasClean) });
    }

    sockets.add(ws);

    const transport = {
      sendText(text) {
        queueMicrotask(() => {
          if (ws.readyState === 1) {
            dispatch('message', { data: text });
          }
        });
      },
      closeWith(closeCode, reason = '') {
        queueMicrotask(() => {
          finishClose(closeCode, reason, true);
        });
      },
    };

    queueMicrotask(() => {
      if (ws.readyState !== 0) return;
      if (!CODE_RE.test(normalizedCode) || (role !== 'create' && role !== 'join')) {
        ws.readyState = 1;
        dispatch('open', {});
        dispatch('error', { message: 'Invalid room code or role' });
        transport.closeWith(1002, 'Invalid room code or role');
        return;
      }
      ws.readyState = 1;
      dispatch('open', {});
      peerCtrl = engine.connectPeer(normalizedCode, role, transport);
    });

    return ws;
  }

  function closeAll() {
    for (const ws of Array.from(sockets)) {
      if (ws.readyState < 2) {
        ws.close(1000, 'Relay closed');
      }
    }
    engine.rooms.clear();
  }

  return {
    createRoom,
    connect,
    hasRoom: engine.hasRoom,
    closeAll,
  };
}

const DEFAULT_PORT = 4191;
function startDevRelay(port = DEFAULT_PORT) {
  const engine = createRoomEngine();
  const activeSockets = new Set();

  function sendClose(socket, code, reason = '') {
    if (socket.destroyed) return;
    try {
      socket.write(encodeFrame(0x8, buildClosePayload(code, reason)));
    } catch {}
    try {
      socket.end();
    } catch {}
  }

  function attachWebSocket(socket, initialHead, onText, onClose) {
    let buffer = initialHead && initialHead.length ? Buffer.from(initialHead) : Buffer.alloc(0);
    let fragOpcode = null;
    let fragChunks = [];
    let fragTotal = 0;
    let closeFrameSent = false;
    let finished = false;

    function finish() {
      if (finished) return;
      finished = true;
      activeSockets.delete(socket);
      onClose();
    }

    function failProtocol(code = 1002, reason = 'Protocol error') {
      if (!closeFrameSent) {
        closeFrameSent = true;
        sendClose(socket, code, reason);
      }
      finish();
    }

    function sendPong(payload) {
      if (finished || socket.destroyed) return;
      try {
        socket.write(encodeFrame(0xA, payload));
      } catch {}
    }

    function processBuffer() {
      while (buffer.length >= 2 && !finished) {
        const b0 = buffer[0];
        const b1 = buffer[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let len = b1 & 0x7f;
        let offset = 2;

        if (len === 126) {
          if (buffer.length < offset + 2) return;
          len = buffer.readUInt16BE(offset);
          offset += 2;
        } else if (len === 127) {
          if (buffer.length < offset + 8) return;
          const bigLen = buffer.readBigUInt64BE(offset);
          if (bigLen > BigInt(MAX_FRAME_BYTES)) {
            failProtocol(1009, 'Message too large');
            return;
          }
          len = Number(bigLen);
          offset += 8;
        }

        if (len > MAX_FRAME_BYTES) {
          failProtocol(1009, 'Message too large');
          return;
        }

        if (!masked) {
          failProtocol(1002, 'Client frames must be masked');
          return;
        }
        if (buffer.length < offset + 4) return;
        const maskKey = buffer.subarray(offset, offset + 4);
        offset += 4;

        if (buffer.length < offset + len) return;
        const payload = Buffer.from(buffer.subarray(offset, offset + len));
        buffer = buffer.subarray(offset + len);

        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= maskKey[i & 3];
        }

        // Control frames (0x8..0xA) may appear between fragments
        if (opcode === 0x8) {
          const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
          if (!closeFrameSent) {
            closeFrameSent = true;
            sendClose(socket, code === 1005 ? 1000 : code);
          }
          finish();
          return;
        }
        if (opcode === 0x9) {
          sendPong(payload);
          continue;
        }
        if (opcode === 0xA) {
          continue;
        }

        if (opcode === 0x1 || opcode === 0x2) {
          if (fragOpcode !== null) {
            failProtocol(1002, 'Unexpected new data frame before continuation finished');
            return;
          }
          if (fin) {
            if (opcode === 0x1) onText(payload.toString('utf8'));
          } else {
            fragOpcode = opcode;
            fragChunks = [payload];
            fragTotal = payload.length;
          }
          continue;
        }

        if (opcode === 0x0) {
          if (fragOpcode === null) {
            failProtocol(1002, 'Unexpected continuation frame');
            return;
          }
          fragTotal += payload.length;
          if (fragTotal > MAX_FRAME_BYTES) {
            failProtocol(1009, 'Message too large');
            return;
          }
          fragChunks.push(payload);
          if (fin) {
            const full = Buffer.concat(fragChunks);
            const op = fragOpcode;
            fragOpcode = null;
            fragChunks = [];
            fragTotal = 0;
            if (op === 0x1) onText(full.toString('utf8'));
          }
          continue;
        }

        failProtocol(1002, 'Unsupported opcode');
        return;
      }
    }

    socket.on('data', (chunk) => {
      if (finished) return;
      buffer = buffer.length ? Buffer.concat([buffer, chunk]) : Buffer.from(chunk);
      processBuffer();
    });
    socket.on('end', finish);
    socket.on('close', finish);
    socket.on('error', finish);

    if (buffer.length > 0) processBuffer();

    return {
      closeWith(code, reason) {
        if (!closeFrameSent) {
          closeFrameSent = true;
          sendClose(socket, code, reason);
        }
        finish();
      },
    };
  }

  const server = http.createServer((req, res) => {
    const origin = req.headers.origin;
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden origin');
      return;
    }
    const headers = corsHeaders(origin);

    if (req.method === 'OPTIONS') {
      res.writeHead(204, headers);
      res.end();
      return;
    }

    const url = new URL(req.url, 'http://127.0.0.1');

    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/plain' });
      res.end('ok');
      return;
    }

    if (req.method === 'POST' && url.pathname === '/room') {
      const code = engine.generateCode();
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code }));
      return;
    }

    res.writeHead(404, { ...headers, 'Content-Type': 'text/plain' });
    res.end('Not found');
  });

  server.on('upgrade', (req, socket, head) => {
    const origin = req.headers.origin;
    if (!isAllowedOrigin(origin)) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }

    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname !== '/ws') {
      socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
      return;
    }

    const code = (url.searchParams.get('code') || '').toUpperCase();
    const role = url.searchParams.get('role');
    const key = req.headers['sec-websocket-key'];
    if (!CODE_RE.test(code) || (role !== 'create' && role !== 'join') || !key) {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      return;
    }

    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n` +
      '\r\n'
    );
    socket.setNoDelay(true);
    activeSockets.add(socket);

    let wsCtrl = null;
    const transport = {
      sendText(text) {
        if (socket.destroyed) return;
        try {
          socket.write(encodeFrame(0x1, Buffer.from(text, 'utf8')));
        } catch {}
      },
      closeWith(closeCode, reason = '') {
        if (wsCtrl) {
          wsCtrl.closeWith(closeCode, reason);
        } else {
          sendClose(socket, closeCode, reason);
          activeSockets.delete(socket);
        }
      },
    };

    const peerCtrl = engine.connectPeer(code, role, transport);
    if (!peerCtrl) return;
    wsCtrl = attachWebSocket(socket, head, peerCtrl.onText, peerCtrl.onClose);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        server,
        port: actualPort,
        url: `http://127.0.0.1:${actualPort}`,
        wsUrl: `ws://127.0.0.1:${actualPort}`,
        close() {
          for (const sock of Array.from(activeSockets)) {
            try { sock.destroy(); } catch {}
          }
          activeSockets.clear();
          engine.rooms.clear();
          server.closeAllConnections?.();
          return new Promise((res) => server.close(() => res()));
        },
      });
    });
  });
}

if (require.main === module) {
  const port = process.env.PORT ? Number(process.env.PORT) : DEFAULT_PORT;
  startDevRelay(port).then((r) => {
    console.log(`LCR dev relay listening on ${r.wsUrl}`);
  });
}

module.exports = { startDevRelay, createMemoryRelay, DEFAULT_PORT };
