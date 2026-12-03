import type { Server } from 'node:http';
import type { Socket } from 'node:net';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

const MINUTE = 60_000;
const RETENTION = 90 * 24 * 60 * MINUTE;
const INTERVAL = 5_000;
const MAX_RANGE = 24 * 60 * MINUTE;

interface Counter {
  read: number;
  written: number;
}

interface Bucket {
  incoming: number;
  outgoing: number;
  observed: number;
}

export interface TrafficPoint extends Bucket {
  time: number;
}

export class TrafficMonitor {
  private readonly sockets = new Map<Socket, Counter>();
  private readonly pending = new Map<number, Bucket>();
  private readonly timer: ReturnType<typeof setInterval>;
  private lastSample = Date.now();
  private lastPrune = 0;
  private failed = false;

  constructor(private readonly db: DatabaseSync, server: Server) {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA busy_timeout = 1000;
      CREATE TABLE IF NOT EXISTS traffic_minute (
        time INTEGER PRIMARY KEY,
        incoming INTEGER NOT NULL,
        outgoing INTEGER NOT NULL,
        observed INTEGER NOT NULL
      );
    `);
    server.on('connection', (socket) => {
      this.sockets.set(socket, { read: 0, written: 0 });
      socket.once('close', () => {
        this.capture(socket, Date.now());
        this.sockets.delete(socket);
      });
    });
    this.timer = setInterval(() => this.sample(), INTERVAL);
    this.timer.unref();
    server.once('close', () => {
      clearInterval(this.timer);
      this.sample();
      this.db.close();
    });
    this.sample();
  }

  private bucket(time: number): Bucket {
    const minute = Math.floor(time / MINUTE) * MINUTE;
    let value = this.pending.get(minute);
    if (!value) {
      value = { incoming: 0, outgoing: 0, observed: 0 };
      this.pending.set(minute, value);
    }
    return value;
  }

  private capture(socket: Socket, now: number): void {
    const previous = this.sockets.get(socket);
    if (!previous || this.failed) return;
    const bucket = this.bucket(now);
    bucket.incoming += Math.max(0, socket.bytesRead - previous.read);
    bucket.outgoing += Math.max(0, socket.bytesWritten - previous.written);
    previous.read = socket.bytesRead;
    previous.written = socket.bytesWritten;
  }

  sample(now = Date.now()): void {
    if (this.failed) return;
    for (const socket of this.sockets.keys()) this.capture(socket, now);
    // Long scheduler stalls are gaps, not evidence that monitoring was continuous.
    const elapsed = now - this.lastSample;
    let start = elapsed > INTERVAL * 1.5 ? now - INTERVAL : this.lastSample;
    if (now < this.lastSample) start = now;
    while (start < now) {
      const end = Math.min(now, (Math.floor(start / MINUTE) + 1) * MINUTE);
      this.bucket(start).observed += end - start;
      start = end;
    }
    this.lastSample = now;
    try {
      this.db.exec('BEGIN IMMEDIATE');
      const insert = this.db.prepare(`
        INSERT INTO traffic_minute (time, incoming, outgoing, observed) VALUES (?, ?, ?, ?)
        ON CONFLICT(time) DO UPDATE SET
          incoming = incoming + excluded.incoming,
          outgoing = outgoing + excluded.outgoing,
          observed = MIN(60000, observed + excluded.observed)
      `);
      for (const [time, value] of this.pending) {
        insert.run(time, value.incoming, value.outgoing, value.observed);
      }
      if (now - this.lastPrune >= MINUTE) {
        this.db.prepare('DELETE FROM traffic_minute WHERE time < ?').run(Math.floor((now - RETENTION) / MINUTE) * MINUTE);
        this.lastPrune = now;
      }
      this.db.exec('COMMIT');
      this.pending.clear();
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch (rollbackError) {
        console.error('[Traffic] Rollback penyimpanan gagal:', rollbackError);
      }
      this.failed = true;
      console.error('[Traffic] Penyimpanan monitoring gagal; data tidak tersedia sampai server diperiksa:', error);
    }
  }

  query(from: number, to: number, now = Date.now()): TrafficPoint[] {
    if (this.failed) throw new Error('Penyimpanan monitoring tidak tersedia.');
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) ||
        from < now - RETENTION || to > now || from >= to || to - from > MAX_RANGE) {
      throw new RangeError('Rentang harus dalam 90 hari terakhir dan maksimal 24 jam.');
    }
    const rows = this.db.prepare(
      'SELECT time, incoming, outgoing, observed FROM traffic_minute WHERE time >= ? AND time < ? ORDER BY time'
    ).all(Math.floor(from / MINUTE) * MINUTE, to);
    return rows.map((row) => ({
      time: Number(row.time),
      incoming: Number(row.incoming),
      outgoing: Number(row.outgoing),
      observed: Number(row.observed)
    }));
  }
}

export async function createTrafficMonitor(dataDir: string, server: Server): Promise<TrafficMonitor | null> {
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(path.join(dataDir, 'traffic-monitor.sqlite'));
    try {
      return new TrafficMonitor(db, server);
    } catch (error) {
      db.close();
      throw error;
    }
  } catch (error) {
    console.error('[Traffic] Monitoring tidak dapat dimulai:', error);
    return null;
  }
}
