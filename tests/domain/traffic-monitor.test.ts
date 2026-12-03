import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { WebSocket, WebSocketServer } from 'ws';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTrafficMonitor, TrafficMonitor } from '../../server/trafficMonitor';

const dirs: string[] = [];

function tempDatabase() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-traffic-'));
  dirs.push(dir);
  return path.join(dir, 'traffic.sqlite');
}

async function listen(server: http.Server): Promise<number> {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Port uji tidak tersedia.');
  return address.port;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('monitor traffic socket server', () => {
  it('menghitung byte socket HTTP streaming terkompresi dan WebSocket tanpa mengubah payload', async () => {
    const file = tempDatabase();
    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', chunk => chunks.push(Buffer.from(chunk)));
      req.on('end', () => {
        expect(Buffer.concat(chunks).toString()).toBe('permintaan sintetis');
        const compressed = gzipSync('respons sintetis '.repeat(400));
        res.writeHead(200, { 'Content-Encoding': 'gzip' });
        res.write(compressed.subarray(0, 10));
        res.end(compressed.subarray(10));
      });
    });
    const monitor = new TrafficMonitor(new DatabaseSync(file), server);
    const sockets: net.Socket[] = [];
    server.on('connection', socket => sockets.push(socket));
    const wss = new WebSocketServer({ server });
    wss.on('connection', socket => socket.on('message', data => socket.send(data)));
    const port = await listen(server);
    const compressed = await new Promise<Buffer>((resolve, reject) => {
      const request = http.request({ host: '127.0.0.1', port, method: 'POST', headers: { Connection: 'close' } }, response => {
        const chunks: Buffer[] = [];
        response.on('data', chunk => chunks.push(Buffer.from(chunk)));
        response.on('end', () => resolve(Buffer.concat(chunks)));
      });
      request.on('error', reject);
      request.end('permintaan sintetis');
    });
    expect(compressed.equals(gzipSync('respons sintetis '.repeat(400)))).toBe(true);

    const client = new WebSocket(`ws://127.0.0.1:${port}`);
    await once(client, 'open');
    const message = once(client, 'message');
    client.send('pesan websocket');
    const [payload] = await message;
    expect(String(payload)).toBe('pesan websocket');
    client.close();
    await once(client, 'close');
    const accepted = once(server, 'connection');
    const disconnected = net.connect(port, '127.0.0.1');
    await once(disconnected, 'connect');
    const [serverSocket] = await accepted as [net.Socket];
    const closed = new Promise<void>(resolve => {
      serverSocket.once('error', () => {});
      serverSocket.once('close', resolve);
    });
    disconnected.write('POST / HTTP/1.1\r\nHost: localhost\r\nContent-Length: 10000\r\n\r\npartial');
    disconnected.destroy();
    await closed;
    await new Promise(resolve => setTimeout(resolve, 30));
    monitor.sample();
    const now = Date.now();
    const points = monitor.query(now - 60_000, now);
    expect(points.reduce((sum, point) => sum + point.incoming, 0)).toBe(sockets.reduce((sum, socket) => sum + socket.bytesRead, 0));
    expect(points.reduce((sum, point) => sum + point.outgoing, 0)).toBe(sockets.reduce((sum, socket) => sum + socket.bytesWritten, 0));
    expect(points.reduce((sum, point) => sum + point.incoming, 0)).toBeGreaterThan(19);
    expect(points.reduce((sum, point) => sum + point.outgoing, 0)).toBeGreaterThan(compressed.length);
    wss.close();
    await new Promise<void>(resolve => server.close(() => resolve()));

    const nextServer = http.createServer();
    const restored = new TrafficMonitor(new DatabaseSync(file), nextServer);
    await listen(nextServer);
    expect(restored.query(now - 60_000, Date.now()).reduce((sum, point) => sum + point.incoming, 0)).toBeGreaterThan(19);
    await new Promise<void>(resolve => nextServer.close(() => resolve()));
  }, 20_000);

  it('menghapus data melewati retensi dan menolak rentang tidak valid', async () => {
    const file = tempDatabase();
    const db = new DatabaseSync(file);
    const server = http.createServer();
    const monitor = new TrafficMonitor(db, server);
    await listen(server);
    const now = Date.now();
    const minute = Math.floor(now / 60_000) * 60_000;
    db.prepare('INSERT INTO traffic_minute VALUES (?, ?, ?, ?)').run(minute - 120_000, 1, 2, 60_000);
    db.prepare('INSERT INTO traffic_minute VALUES (?, ?, ?, ?)').run(minute - 60_000, 3, 4, 60_000);
    expect(monitor.query(minute - 120_000, minute - 60_000, now).map(point => point.incoming)).toEqual([1]);
    const old = Math.floor((now - 91 * 24 * 60 * 60_000) / 60_000) * 60_000;
    db.prepare('INSERT INTO traffic_minute VALUES (?, ?, ?, ?)').run(old, 42, 17, 60_000);
    await new Promise<void>(resolve => server.close(() => resolve()));

    const restoredDb = new DatabaseSync(file);
    const nextServer = http.createServer();
    const restored = new TrafficMonitor(restoredDb, nextServer);
    await listen(nextServer);
    expect(restoredDb.prepare('SELECT COUNT(*) AS count FROM traffic_minute WHERE time = ?').get(old)?.count).toBe(0);
    expect(() => restored.query(now - 91 * 24 * 60 * 60_000, now, now)).toThrow(RangeError);
    expect(() => restored.query(now - 25 * 60 * 60_000, now, now)).toThrow(RangeError);
    expect(() => restored.query(now, now + 1, now)).toThrow(RangeError);
    expect(restored.query(minute, now, now).every(point => point.observed < 60_000)).toBe(true);
    await new Promise<void>(resolve => nextServer.close(() => resolve()));
  });

  it('menandai jeda sampling sebagai pengamatan parsial, bukan nol penuh', async () => {
    const file = tempDatabase();
    const db = new DatabaseSync(file);
    const server = http.createServer();
    const monitor = new TrafficMonitor(db, server);
    await listen(server);
    const future = Date.now() + 30_000;
    monitor.sample(future);
    const points = monitor.query(future - 60_000, future, future);
    expect(points.reduce((sum, point) => sum + point.observed, 0)).toBeLessThan(6_000);
    expect(points.reduce((sum, point) => sum + point.observed, 0)).toBeGreaterThanOrEqual(5_000);
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it('melaporkan database rusak tanpa menimpa isi dan tanpa menghentikan server', async () => {
    const file = tempDatabase();
    const dir = path.dirname(file);
    const invalid = path.join(dir, 'traffic-monitor.sqlite');
    const contents = 'database tidak valid';
    fs.writeFileSync(invalid, contents);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const server = http.createServer((_req, res) => res.end('aktif'));
      expect(await createTrafficMonitor(dir, server)).toBeNull();
      expect(log).toHaveBeenCalled();
      expect(fs.readFileSync(invalid, 'utf8')).toBe(contents);
      const port = await listen(server);
      expect(await (await fetch(`http://127.0.0.1:${port}`)).text()).toBe('aktif');
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    } finally {
      log.mockRestore();
    }
  });
});
