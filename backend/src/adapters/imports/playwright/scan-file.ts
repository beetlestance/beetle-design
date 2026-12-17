/* Reads one `accessibility-scan-results` attachment: a file the report names, or base64 inside the
   report. Size is checked before anything is read or decoded; the bytes must be JSON. */
import { readFile, stat } from 'node:fs/promises';
import type { PendingScan } from './attachments.js';
import type { Scan } from './capture.js';

export const maxScanBytes = 16 * 1024 * 1024;

const tooLarge = (label: string) =>
  new Error(`${label} is larger than 16 MiB; attach axe-core's violations only, or scan a smaller part of the page.`);

async function bytesOf(pending: PendingScan, find: (recorded: string, label: string) => Promise<string>) {
  const { source, label } = pending;
  if ('body' in source) {
    // Four base64 characters hold three bytes.
    if (Math.floor((source.body.length * 3) / 4) > maxScanBytes) throw tooLarge(label);
    return Buffer.from(source.body, 'base64');
  }
  const file = await find(source.path, label);
  if ((await stat(file)).size > maxScanBytes) throw tooLarge(label);
  return readFile(file);
}

/** The scan's parsed JSON; a refusal names the attachment and its test. */
export async function readScan(
  pending: PendingScan,
  find: (recorded: string, label: string) => Promise<string>,
): Promise<Scan> {
  const bytes = await bytesOf(pending, find);
  try {
    return { results: JSON.parse(bytes.toString('utf8')) as unknown, label: pending.label };
  } catch (cause) {
    throw new Error(`${pending.label} is not JSON: ${(cause as Error).message}`, { cause });
  }
}
