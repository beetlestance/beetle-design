/* The browser's .zip reader (decision 017): a plain bundle archive reads; every hostile archive is
   refused with a sentence before anything is sent. */
import { createHash } from 'node:crypto';
import { fileSource, readBundle } from '../src/features/home/upload/bundle.js';
import { ZipRefusal } from '../src/features/home/upload/zip.js';
import { bytes, central, end, join, pack, zip, type Item } from './zip-builder.js';

const MiB = 1024 * 1024;
const manifest: Item = { name: 'manifest.json', data: bytes(JSON.stringify({ shots: [], pad: 'x'.repeat(500) })) };
const shot: Item = { name: 'shots/a.png', data: new Uint8Array(4000).map((_, i) => (i * 7919) % 251), method: 0 };
const read = (archive: Uint8Array) => readBundle(fileSource(new Blob([archive as Uint8Array<ArrayBuffer>])), () => {});
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

async function refused(archive: Uint8Array, message: RegExp) {
  const outcome = read(archive);
  await expect(outcome).rejects.toBeInstanceOf(ZipRefusal);
  await expect(outcome).rejects.toThrow(message);
}

describe('reading a bundle .zip', () => {
  it('reads deflated and stored files with their sizes and SHA-256, reporting progress', async () => {
    const seen: string[] = [];
    const archive = zip([manifest, { name: 'shots/' }, shot]);
    const files = await readBundle(fileSource(new Blob([archive as Uint8Array<ArrayBuffer>])), (done, total) =>
      seen.push(`${done}/${total}`),
    );
    expect(files.map((f) => [f.path, f.size, f.sha256])).toEqual([
      ['manifest.json', manifest.data?.length, hash(manifest.data as Uint8Array)],
      ['shots/a.png', 4000, hash(shot.data as Uint8Array)],
    ]);
    expect(seen).toEqual(['1/2', '2/2']);
  });

  it('takes a bundle inside one top folder and skips operating-system litter', async () => {
    const archive = zip([
      { name: 'bundle/' },
      { ...manifest, name: 'bundle/manifest.json' },
      { ...shot, name: 'bundle/shots/a.png' },
      { name: 'bundle/.DS_Store', data: bytes('x') },
      { name: '__MACOSX/bundle/._manifest.json', data: bytes('x') },
    ]);
    expect((await read(archive)).map((f) => f.path)).toEqual(['manifest.json', 'shots/a.png']);
  });

  it('refuses an archive without manifest.json at the top or in one folder', async () => {
    await refused(zip([shot]), /no manifest\.json/);
    await refused(
      zip([
        { ...manifest, name: 'a/manifest.json' },
        { ...shot, name: 'b/x.png' },
      ]),
      /no manifest\.json/,
    );
  });

  it('refuses what is not a .zip, or a damaged one', async () => {
    await refused(bytes('just some text, long enough to look at'), /not a \.zip archive/);
    const archive = zip([manifest, shot]);
    await refused(archive.subarray(0, archive.length - 30), /not a \.zip|damaged/);
    await refused(zip([manifest, { ...shot, crc: 1234 }]), /checksum does not match/);
  });

  it.each([
    ['/etc/passwd', /absolute/],
    ['C:/bundle/x.png', /absolute/],
    ['../escape.png', /“\.\.” part/],
    ['shots/../../escape.png', /“\.\.” part/],
    ['./shots/a.png', /“\.” or/],
    ['shots//a.png', /empty/],
    ['shots\\a.png', /backslash/],
    ['shots/a\u0001.png', /control character/],
  ])('refuses the path %s', async (name, message) => {
    await refused(zip([manifest, { ...shot, name }]), message);
  });

  it('refuses links and anything but regular files and folders', async () => {
    await refused(
      zip([manifest, { name: 'shots/a.png', data: bytes('/etc/passwd'), mode: 0o120777 }]),
      /symbolic link/,
    );
    await refused(zip([manifest, { name: 'shots/fifo', data: bytes('x'), mode: 0o010644 }]), /not a regular file/);
  });

  it('refuses duplicate names, in any case, and a file standing where a folder is', async () => {
    await refused(zip([manifest, shot, shot]), /twice/);
    await refused(zip([manifest, shot, { ...shot, name: 'SHOTS/A.png' }]), /twice/);
    await refused(zip([manifest, { ...shot, name: 'shots' }, shot]), /same name as its folder/);
  });

  it('refuses encryption, other compression methods, empty files, ZIP64 and split archives', async () => {
    await refused(zip([manifest, { ...shot, flags: 0x801 }]), /encrypted/);
    await refused(zip([manifest, { ...shot, method: 12 as 0 }]), /method other than deflate/);
    await refused(zip([manifest, { name: 'empty.png', data: new Uint8Array() }]), /is empty/);
    const archive = zip([manifest]);
    const locator = new Uint8Array(20);
    new DataView(locator.buffer).setUint32(0, 0x07064b50, true);
    const eocd = archive.subarray(archive.length - 22);
    await refused(join([archive.subarray(0, archive.length - 22), locator, eocd]), /ZIP64/);
    const split = archive.slice();
    new DataView(split.buffer).setUint16(split.length - 22 + 4, 1, true);
    await refused(split, /Split/);
  });

  it('refuses bomb-like sizes: per file, by ratio, in total and in entries', async () => {
    await refused(zip([manifest, { ...shot, size: 41 * MiB }]), /at most 40 MiB/);
    await refused(zip([manifest, { name: 'zeros.png', data: new Uint8Array(2 * MiB) }]), /over 200 times/);
    const big = Array.from({ length: 103 }, (_, n) => ({
      ...shot,
      method: 8 as const,
      name: `s/${n}.png`,
      size: 40 * MiB,
      compressedSize: MiB,
    }));
    await refused(zip([manifest, ...big]), /over 4 GiB/);
    await refused(end(60_000, 0, 0), /60,000 entries/);
  });

  it('stops inflating at the size the directory gave', async () => {
    await refused(zip([manifest, { name: 'zeros.png', data: new Uint8Array(100_000), size: 1000 }]), /more bytes/);
  });

  it('refuses entries whose two names differ, or that overlap', async () => {
    await refused(zip([manifest, { ...shot, localName: 'shots/b.png' }]), /two different names/);
    // B's header and data sit inside A's stored bytes, so the two entries share bytes.
    const inner = pack({ ...shot, name: 'b.png' });
    const outer = pack({ name: 'a.png', data: join([inner.local, inner.packed]), method: 0 });
    const head = pack(manifest);
    const at = head.local.length + head.packed.length;
    const records = join([central(head, 0), central(outer, at), central(inner, at + outer.local.length)]);
    const body = join([head.local, head.packed, outer.local, outer.packed]);
    await refused(join([body, records, end(3, records.length, body.length)]), /overlaps another entry/);
  });
});
