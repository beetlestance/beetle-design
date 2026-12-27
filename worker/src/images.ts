import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';

sharp.cache(false);
sharp.concurrency(1);
export const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
type Image = { hash: string; png: Uint8Array };
const limit = 256 * 1024 * 1024;
export function archive(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA cache_size=-2048; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS images(id TEXT PRIMARY KEY,setup TEXT,hash TEXT,png BLOB,used INTEGER);
 CREATE INDEX IF NOT EXISTS oldest ON images(used);`);
  const get = db.prepare('SELECT hash,png FROM images WHERE id=?');
  const touch = db.prepare('UPDATE images SET used=? WHERE id=?');
  const put = db.prepare('INSERT OR REPLACE INTO images VALUES(?,?,?,?,?)');
  const drop = db.prepare(
    'DELETE FROM images WHERE id=(SELECT id FROM images ORDER BY used LIMIT 1) RETURNING length(png)+length(setup)+256 AS n',
  );
  let bytes = Number(db.prepare('SELECT sum(length(png)+length(setup)+256) AS n FROM images').get()?.n);
  return async (key: string, setup: string, draw: () => Promise<Image>) => {
    const id = digest(setup + key);
    const image = get.get(id);
    if (image) {
      touch.run(Date.now(), id);
      return image as Image;
    }
    const next = await draw();
    bytes += next.png.byteLength + setup.length + 256;
    while (bytes > limit) bytes -= Number(drop.get()?.n);
    put.run(id, setup, next.hash, next.png, Date.now());
    return next;
  };
}
const raw = (image: Image) =>
  sharp(image.png, { limitInputPixels: 8000000 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
export async function equivalent(a: Image, b: Image) {
  if (a.hash === b.hash) return true;
  const [, guard, fits] = a.hash.split(':');
  if (fits !== 'yes' || !b.hash.endsWith(':' + guard + ':yes')) return false;
  const left = await raw(a),
    right = await raw(b);
  if (left.info.width !== right.info.width || left.info.height !== right.info.height) return false;
  // Subtle antialiasing only. Even one high-contrast pixel still counts.
  let changed = 0;
  for (let i = 0; i < left.data.length; i++) {
    const delta = Math.abs(left.data[i]! - right.data[i]!);
    if (delta > 2 || (delta && ++changed > 256)) return false;
  }
  return true;
}
