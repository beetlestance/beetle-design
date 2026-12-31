import type { DatabaseSync } from 'node:sqlite';
import { count } from './meter.js';

// Only validated check and style bodies, never names, approval evidence or DOM.
// Names belong to the receiving screen's current stamp.
const LIMIT = 64 * 1024 * 1024;
export function checkCache(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS checks(id TEXT PRIMARY KEY,body BLOB,used INTEGER);
    CREATE INDEX IF NOT EXISTS recent_check ON checks(used);`);
  const read = db.prepare('SELECT body FROM checks WHERE id=?');
  const discard = db.prepare('DELETE FROM checks WHERE id=?');
  const touch = db.prepare('UPDATE checks SET used=? WHERE id=?');
  const insert = db.prepare('INSERT OR IGNORE INTO checks VALUES(?,?,?)');
  const evict = db.prepare(
    'DELETE FROM checks WHERE id=(SELECT id FROM checks ORDER BY used LIMIT 1) RETURNING length(body)+128 AS n',
  );
  let bytes = Number(db.prepare('SELECT sum(length(body)+128) AS n FROM checks').get()?.n);
  return {
    get<T>(key: string, decode: (value: unknown[]) => T) {
      const body = read.get(key)?.body;
      if (!(body instanceof Uint8Array)) return;
      try {
        const answer = decode(JSON.parse(Buffer.from(body).toString()));
        touch.run(Date.now(), key);
        return answer;
      } catch {
        if (discard.run(key).changes) bytes -= body.byteLength + 128;
        count('invalidCheckEntries');
        return;
      }
    },
    put(key: string, value: unknown[]) {
      const body = Buffer.from(JSON.stringify(value));
      if (body.length + 128 > LIMIT) return;
      try {
        if (insert.run(key, body, Date.now()).changes) bytes += body.length + 128;
        while (bytes > LIMIT) bytes -= Number(evict.get()?.n);
      } catch {
        count('checkCacheWriteFailures');
      }
    },
  };
}
