/* Radiant Tactics — online server
   ------------------------------------------------------------
   One small program that does two jobs:
     1. Serves the game page (index.html, sitting next to this file) at  /
     2. Runs the multiplayer relay at  /ws  — it pairs a host and a guest by room code
        and passes their messages to each other. It never runs game rules itself:
        the host's browser does, and only ever sends the guest what the guest may see.
   No dependencies — plain Node.js 18 or newer. Start it with:  node server.js
   ------------------------------------------------------------ */
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 8080;
const GAME_FILE = path.join(__dirname, 'index.html');
const MAX_MESSAGE = 4 * 1024 * 1024;      // biggest single message accepted (4 MB)
const ROOM_KEEP_MS = 60 * 60 * 1000;       // an empty room is kept 1 hour so players can rejoin
const MAX_ROOMS = 2000;
const PING_EVERY_MS = 25 * 1000;

const rooms = new Map(); // code -> { host: {id, conn} | null, guest: {id, conn} | null, touched }
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------- web pages ----------
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://local');
  if (url.pathname === '/health' || url.pathname === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end(`ok — ${rooms.size} room(s) open`);
  }
  if (url.pathname === '/' || url.pathname === '/index.html') {
    return fs.readFile(GAME_FILE, (err, buf) => {
      if (err) { res.writeHead(500, { 'content-type': 'text/plain' }); return res.end('index.html is missing — put it in the same folder as server.js'); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
      res.end(buf);
    });
  }
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('Not found');
});

// ---------- a minimal WebSocket connection (RFC 6455) ----------
class Conn {
  constructor(sock) {
    this.sock = sock; this.buf = Buffer.alloc(0); this.frags = []; this.fragLen = 0; this.fragOp = 0;
    this.alive = true; this.open = true; this.done = false; this.onmessage = null; this.onclose = null;
    sock.setNoDelay(true);
    sock.on('data', d => this.feed(d));
    sock.on('close', () => this.finished());
    sock.on('error', () => this.finished());
  }
  feed(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    while (this.open) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) {
        if (b.length < 10) return;
        const big = b.readBigUInt64BE(2);
        if (big > BigInt(MAX_MESSAGE)) return this.close(1009);
        len = Number(big); off = 10;
      }
      if (!masked) return this.close(1002);            // browsers always mask; anything else is not a browser
      if (len > MAX_MESSAGE) return this.close(1009);
      if (b.length < off + 4 + len) return;             // wait for the rest of the frame
      const mask = b.subarray(off, off + 4);
      const data = Buffer.from(b.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      this.buf = b.subarray(off + 4 + len);
      if (op === 0x8) { this.close(1000); return; }      // close
      if (op === 0x9) { this.frame(0xA, data); continue; } // ping -> pong
      if (op === 0xA) { this.alive = true; continue; }   // pong
      if (op === 0x0 || op === 0x1 || op === 0x2) {      // continuation / text / binary
        if (op !== 0) { this.fragOp = op; this.frags = []; this.fragLen = 0; }
        this.frags.push(data); this.fragLen += data.length;
        if (this.fragLen > MAX_MESSAGE) return this.close(1009);
        if (fin) {
          const whole = this.frags.length === 1 ? this.frags[0] : Buffer.concat(this.frags);
          const kind = this.fragOp; this.frags = []; this.fragLen = 0;
          this.alive = true;
          if (kind === 0x1 && this.onmessage) this.onmessage(whole.toString('utf8'));
        }
      }
    }
  }
  frame(op, payload) {
    if (!this.open) return;
    const n = payload.length; let head;
    if (n < 126) { head = Buffer.alloc(2); head[1] = n; }
    else if (n < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(n, 2); }
    else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
    head[0] = 0x80 | op;
    try { this.sock.write(Buffer.concat([head, payload])); } catch (e) { /* socket already gone */ }
  }
  send(text) { this.frame(0x1, Buffer.from(text, 'utf8')); }
  sendJSON(obj) { this.send(JSON.stringify(obj)); }
  close(code) {
    if (!this.open) return;
    const p = Buffer.alloc(2); p.writeUInt16BE(code || 1000);
    this.frame(0x8, p); this.open = false;
    try { this.sock.end(); } catch (e) { }
    setTimeout(() => { try { this.sock.destroy(); } catch (e) { } }, 1000).unref();
    this.finished();
  }
  finished() { if (this.done) return; this.done = true; this.open = false; if (this.onclose) this.onclose(); }
}

server.on('upgrade', (req, sock) => {
  const url = new URL(req.url, 'http://local');
  const key = req.headers['sec-websocket-key'];
  if (url.pathname !== '/ws' || !key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') {
    sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return;
  }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  enterRoom(new Conn(sock), url.searchParams);
});

// ---------- rooms ----------
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

function enterRoom(conn, q) {
  const code = cleanCode(q.get('room'));
  const role = q.get('role');
  const id = String(q.get('id') || '').slice(0, 64);
  const refuse = (c, msg) => { conn.sendJSON({ sys: 'error', code: c, msg }); conn.close(1000); };
  if (code.length < 3 || (role !== 'host' && role !== 'guest') || !id) return refuse('badreq', 'That room code is not valid.');

  let room = rooms.get(code);
  if (role === 'host') {
    if (!room) {
      if (rooms.size >= MAX_ROOMS) return refuse('busy', 'The server is full right now — try again in a minute.');
      room = { host: null, guest: null, touched: Date.now() };
      rooms.set(code, room);
      log('room', code, 'created');
    } else if (room.host && room.host.id !== id) return refuse('taken', 'That room code is already taken — create a new room.');
  } else {
    if (!room || !room.host) return refuse('noroom', 'No room with that code. Check the code, and make sure your friend has created the room.');
    if (room.guest && room.guest.id !== id && room.guest.conn) return refuse('full', 'That room already has two players.');
  }

  const other = role === 'host' ? 'guest' : 'host';
  const old = room[role];
  if (old && old.conn) { const c = old.conn; c.onclose = null; c.close(4000); } // same player, newer connection wins
  room[role] = { id, conn };
  room.touched = Date.now();
  const peer = room[other] && room[other].conn;
  conn.sendJSON({ sys: 'ok', role, room: code, peer: !!peer });
  if (peer) peer.sendJSON({ sys: 'peer', on: true });
  log('room', code, role, old ? 'reconnected' : 'joined');

  conn.onmessage = text => {
    room.touched = Date.now();
    if (text === '{"t":"ka"}') return;                 // keep-alive: keeps free hosts awake, not forwarded
    const o = room[other];
    if (o && o.conn) o.conn.send(text);
  };
  conn.onclose = () => {
    const me = room[role];
    if (!me || me.conn !== conn) return;
    me.conn = null; room.touched = Date.now();
    const o = room[other];
    if (o && o.conn) o.conn.sendJSON({ sys: 'peer', on: false });
    log('room', code, role, 'left');
  };
}

// ---------- housekeeping: drop dead connections, forget empty rooms ----------
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    for (const r of ['host', 'guest']) {
      const c = room[r] && room[r].conn;
      if (!c) continue;
      if (!c.alive) { c.close(1001); continue; }
      c.alive = false; c.frame(0x9, Buffer.alloc(0));
    }
    const empty = !(room.host && room.host.conn) && !(room.guest && room.guest.conn);
    if (empty && now - room.touched > ROOM_KEEP_MS) { rooms.delete(code); log('room', code, 'closed'); }
  }
}, PING_EVERY_MS).unref();

server.listen(PORT, () => log(`Radiant Tactics server running — open http://localhost:${PORT} in your browser`));
