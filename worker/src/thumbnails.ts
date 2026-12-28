import type { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { checkDesignPreviewMarks, type DesignPreviewMarks } from '@beetle-design/contracts';
import { count, timed } from './meter.js';

export const THUMB_WIDTH = 640;
const LIMIT = 128 * 1024 * 1024;

export function scale(png: Uint8Array, width: number) {
  return timed('scale', () =>
    sharp(png, { limitInputPixels: 8000000 })
      .resize({ width, withoutEnlargement: true })
      .png({ compressionLevel: 2 })
      .toBuffer(),
  );
}

// Several addresses (Home, Matrix and unscrolled marks) can share one image.
// Keep the smaller copies independently so evicting a full PNG doesn't evict
// its Matrix cell. No design text or browser objects live in this index.
export function thumbnails(db: DatabaseSync, original: (id: string) => Uint8Array | undefined) {
  db.exec(`CREATE TABLE IF NOT EXISTS previews(key TEXT PRIMARY KEY,id TEXT,marks TEXT,used INTEGER);
    CREATE INDEX IF NOT EXISTS recent_preview ON previews(used);
    CREATE TABLE IF NOT EXISTS thumbs(id TEXT PRIMARY KEY,png BLOB,used INTEGER);
    CREATE INDEX IF NOT EXISTS recent_thumb ON thumbs(used);`);
  const find = db.prepare('SELECT id,marks FROM previews WHERE key=?');
  const link = db.prepare('INSERT OR REPLACE INTO previews VALUES(?,?,?,?)');
  const touch = db.prepare('UPDATE previews SET used=? WHERE key=?');
  const drop = db.prepare(
    "DELETE FROM previews WHERE key=(SELECT key FROM previews ORDER BY used LIMIT 1) RETURNING length(coalesce(marks,''))+192 AS n",
  );
  let indexBytes = Number(db.prepare("SELECT sum(length(coalesce(marks,''))+192) AS n FROM previews").get()?.n);
  const small = db.prepare('SELECT png FROM thumbs WHERE id=?');
  const used = db.prepare('UPDATE thumbs SET used=? WHERE id=?');
  const put = db.prepare('INSERT OR IGNORE INTO thumbs VALUES(?,?,?)');
  const evict = db.prepare(
    'DELETE FROM thumbs WHERE id=(SELECT id FROM thumbs ORDER BY used LIMIT 1) RETURNING length(png)+128 AS n',
  );
  let bytes = Number(db.prepare('SELECT sum(length(png)+128) AS n FROM thumbs').get()?.n);

  function remember(key: string, id: string, marks?: DesignPreviewMarks) {
    const prior = find.get(key);
    const body = marks ? JSON.stringify(marks) : '';
    link.run(key, id, body, Date.now());
    indexBytes += body.length + 192 - (prior ? String(prior.marks).length + 192 : 0);
    while (indexBytes > 4 * 1024 * 1024) indexBytes -= Number(drop.get()?.n);
  }
  async function thumbnail(id: string, png: Uint8Array) {
    if (used.run(Date.now(), id).changes) return;
    const data = await scale(png, THUMB_WIDTH);
    if (put.run(id, data, Date.now()).changes) bytes += data.byteLength + 128;
    while (bytes > LIMIT) bytes -= Number(evict.get()?.n);
  }
  function rectangles(value: unknown) {
    if (!value) return;
    const marks = checkDesignPreviewMarks(JSON.parse(String(value)));
    if (!marks.ok) throw new Error('Invalid stored marks');
    return marks.value;
  }
  function lookup(key: string, width: number) {
    const entry = find.get(key);
    if (!entry) return;
    const id = String(entry.id);
    const thumb = width <= THUMB_WIDTH ? (small.get(id)?.png as Uint8Array | undefined) : undefined;
    const png = thumb ?? original(id);
    if (!png) return;
    if (thumb) {
      used.run(Date.now(), id);
      count('thumbnailsReused');
    }
    touch.run(Date.now(), key);
    return { png, marks: rectangles(entry.marks) };
  }
  const has = db.prepare(
    'SELECT 1 FROM thumbs WHERE id=? UNION ALL SELECT 1 FROM images WHERE id=? AND png IS NOT NULL LIMIT 1',
  );
  const available = (id: string) => !!has.get(id, id);
  function saved(key: string) {
    const id = find.get(key)?.id;
    return typeof id === 'string' && available(id) ? id : undefined;
  }
  return { remember, thumbnail, lookup, saved, available };
}
