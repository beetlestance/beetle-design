import { checkCache } from './check-cache.js';
import { thumbnails } from './thumbnails.js';
import { digest } from './digest.js';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { clocked, count, timed } from './meter.js';

sharp.cache(false);
sharp.concurrency(1);
export const imageId = (setup: string, key: string) => digest(setup + key);
export type Image = {
  fresh: boolean;
  id: string;
  hash: string;
  pixels: () => Promise<Uint8Array>;
  /** A name for every element's final styles and text, seen or not. */
  styles: () => Promise<string>;
};
/** What an image is taken from, on a page of its own. */
type Surface = {
  draw: () => Promise<string>;
  capture: () => Promise<Uint8Array>;
  styles: () => Promise<string>;
};

// A fingerprint is `<visible>:<guard>` (web/frame/seen.ts).
const partsOf = ({ hash }: Image) => hash.split(':') as [string, string];

const limit = 256 * 1024 * 1024;
export function archive(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
    PRAGMA wal_autocheckpoint=512; PRAGMA journal_size_limit=4194304;
    PRAGMA cache_size=-2048; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS images(id TEXT PRIMARY KEY,setup TEXT,hash TEXT,png BLOB,used INTEGER);
 CREATE INDEX IF NOT EXISTS oldest ON images(used);`);
  const get = db.prepare('SELECT hash FROM images WHERE id=?');
  const read = db.prepare('SELECT png FROM images WHERE id=?');
  const attach = db.prepare('UPDATE images SET png=? WHERE id=? AND png IS NULL');
  const touch = db.prepare('UPDATE images SET used=? WHERE id=?');
  const put = db.prepare('INSERT OR IGNORE INTO images VALUES(?,?,?,?,?)');
  const drop = db.prepare(
    'DELETE FROM images WHERE id=(SELECT id FROM images ORDER BY used LIMIT 1) RETURNING coalesce(length(png),0)+length(setup)+256 AS n',
  );
  let bytes = Number(db.prepare('SELECT sum(coalesce(length(png),0)+length(setup)+256) AS n FROM images').get()?.n);
  function reserve(extra: number) {
    bytes += extra;
    while (bytes > limit) bytes -= Number(drop.get()?.n);
  }
  const image = async (key: string, setup: string, { draw, capture, styles }: Surface): Promise<Image> => {
    const id = imageId(setup, key);
    const known = clocked('cache', () => {
      const found = get.get(id);
      if (found) touch.run(Date.now(), id);
      return found;
    });
    count(known ? 'picturesReused' : 'picturesDrawn');
    const hash = known ? String(known.hash) : await draw();
    // Both sides can miss the same key concurrently. Count a row only once.
    if (!known)
      clocked('cache', () => {
        if (put.run(id, setup, hash, null, Date.now()).changes) reserve(setup.length + 256);
      });
    let captured: Uint8Array | undefined;
    return {
      id,
      hash,
      fresh: !known,
      async pixels() {
        if (captured) return captured;
        const existing = known && original(id);
        if (existing) return existing;
        // A stored hash has no current page. Draw it and verify before capture.
        if (known) {
          count('picturesDrawnAgain');
          if ((await draw()) !== hash) throw new Error('Missing matching surface');
        }
        const pixels = await capture();
        clocked('cache', () => attach.run(pixels, id).changes && reserve(pixels.byteLength));
        captured = pixels;
        return pixels;
      },
      // Kept beside the image: the earlier version is held against every later one.
      async styles() {
        const own = 'styles:' + id;
        const kept = get.get(own);
        if (kept) return String(kept.hash);
        const found = await styles();
        if (put.run(own, '', found, null, Date.now()).changes) reserve(256);
        return found;
      },
    };
  };
  function original(id: string) {
    const png = read.get(id)?.png as Uint8Array | undefined;
    if (png) touch.run(Date.now(), id);
    return png;
  }
  // Checks don't fingerprint. Their captures must never supply comparison evidence.
  function savePreview(key: string, png: Uint8Array) {
    const id = 'preview:' + key;
    if (put.run(id, '', null, png, Date.now()).changes) reserve(png.byteLength + 256);
    return id;
  }
  return { image, checks: checkCache(db), savePreview, ...thumbnails(db, original) };
}
const raw = async (image: Image) => {
  const png = await image.pixels();
  return timed('decode', () =>
    sharp(png, { limitInputPixels: 8000000 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  );
};
/** Subtle antialiasing only. Even one high-contrast pixel still counts. */
function near(left: Buffer, right: Buffer) {
  let changed = 0;
  for (let i = 0; i < left.length; i++) {
    const delta = Math.abs(left[i]! - right[i]!);
    if (delta > 2 || (delta && ++changed > 256)) return false;
  }
  return true;
}
export async function equivalent(a: Image, b: Image) {
  const [visible, guard] = partsOf(a);
  const [other, guarded] = partsOf(b);
  if (visible === other) return true;
  if (guard !== guarded) return false;
  const left = await raw(a),
    right = await raw(b);
  if (left.info.width !== right.info.width || left.info.height !== right.info.height) return false;
  return clocked('pixels', () => near(left.data, right.data));
}
