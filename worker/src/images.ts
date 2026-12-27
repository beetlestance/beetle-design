import type { DesignPreviewMarks } from '@beetle-design/contracts';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { clocked, count, timed } from './meter.js';

sharp.cache(false);
sharp.concurrency(1);
export const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
type Image = { id: string; hash: string; pixels: () => Promise<Uint8Array> };
type Stored = { hash: string; png: Uint8Array | null };

// Both pages remain live until the decision, so no speculative PNG is needed.
function needsPixels(hash: string, previous: string) {
  return hash.endsWith(':yes') && previous.endsWith(hash.slice(hash.indexOf(':')));
}

const limit = 256 * 1024 * 1024;
export function archive(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA cache_size=-2048; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS images(id TEXT PRIMARY KEY,setup TEXT,hash TEXT,png BLOB,used INTEGER);
 CREATE INDEX IF NOT EXISTS oldest ON images(used);`);
  const get = db.prepare('SELECT hash,png FROM images WHERE id=?');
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
  const image = async (
    key: string,
    setup: string,
    draw: () => Promise<string>,
    capture: () => Promise<Uint8Array>,
  ): Promise<Image> => {
    const id = digest(setup + key);
    const known = clocked('cache', () => {
      const found = get.get(id) as Stored | undefined;
      if (found) touch.run(Date.now(), id);
      return found;
    });
    count(known ? 'picturesReused' : 'picturesDrawn');
    const hash = known?.hash ?? (await draw());
    // Both sides can miss the same key concurrently. Count a row only once.
    if (!known)
      clocked('cache', () => {
        if (put.run(id, setup, hash, null, Date.now()).changes) reserve(setup.length + 256);
      });
    return {
      id,
      hash,
      async pixels() {
        if (known?.png) return known.png;
        // A stored hash has no current page. Draw it and verify before capture.
        if (known) {
          count('picturesDrawnAgain');
          if ((await draw()) !== hash) throw new Error('Missing matching surface');
        }
        const pixels = await capture();
        clocked('cache', () => attach.run(pixels, id).changes && reserve(pixels.byteLength));
        return pixels;
      },
    };
  };
  return {
    image,
    ...previewIndex((id) => {
      const entry = get.get(id) as Stored | undefined;
      if (entry?.png) touch.run(Date.now(), id);
      return entry?.png;
    }),
  };
}
function previewIndex(read: (id: string) => Uint8Array | null | undefined) {
  // Keep only digests and optional overlay geometry in the preview index.
  type Address = { id: string; marks?: DesignPreviewMarks | undefined; bytes: number };
  const addresses = new Map<string, Address>();
  let used = 0;
  function forget(key: string) {
    used -= addresses.get(key)?.bytes ?? 0;
    addresses.delete(key);
  }
  function remember(address: string, id: string, marks?: DesignPreviewMarks) {
    forget(address);
    const bytes = 128 + (marks ? JSON.stringify(marks).length * 2 : 0);
    addresses.set(address, { id, marks, bytes });
    used += bytes;
    while (used > 1024 * 1024) {
      const oldest = addresses.keys().next().value;
      if (!oldest) break;
      forget(oldest);
    }
  }
  function lookup(address: string) {
    const known = addresses.get(address);
    if (!known) return;
    const png = read(known.id);
    if (!png) {
      forget(address);
      return;
    }

    addresses.delete(address);
    addresses.set(address, known);
    return { png, marks: known.marks };
  }
  return { remember, lookup };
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
  if (a.hash === b.hash) return true;
  if (!needsPixels(b.hash, a.hash)) return false;
  const left = await raw(a),
    right = await raw(b);
  if (left.info.width !== right.info.width || left.info.height !== right.info.height) return false;
  return clocked('pixels', () => near(left.data, right.data));
}
