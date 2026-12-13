/* A bundle ready to push: its manifest and every file it names, read from disk or memory. */
import { open } from 'node:fs/promises';
import type { BundleManifest } from '@beetle-design/contracts';

export interface LocalFile {
  /** Path inside the bundle, as the manifest names it. */
  path: string;
  size: number;
  source: { file: string } | { bytes: Uint8Array };
  /** Known already (for example from the manifest), so push need not hash it again. */
  sha256?: string;
}

export interface LocalBundle {
  manifest: BundleManifest;
  files: LocalFile[];
  /** Adapter notes printed before sending, such as unlisted cases or unmatched scans. */
  notes?: string[];
}

const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Width and height from a PNG file's IHDR chunk; throws if the file is not a PNG. */
export async function pngSize(file: string): Promise<{ width: number; height: number }> {
  const handle = await open(file, 'r');
  try {
    const head = Buffer.alloc(24);
    await handle.read(head, 0, 24, 0);
    if (signature.some((byte, i) => head[i] !== byte) || head.toString('ascii', 12, 16) !== 'IHDR')
      throw new Error(`${file} is not a PNG.`);
    return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
  } finally {
    await handle.close();
  }
}
