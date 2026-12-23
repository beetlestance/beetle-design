/* Checks the raw header list, before Node folds or drops repeated headers. */
import type { Refusal } from './http-errors.js';

/** Node's parser limit too (`maxHeaderSize`); this check also covers injected requests. */
export const maxHeaderBytes = 16 * 1024;
const maxHeaderCount = 100;
/** Node keeps the first `Host` and `Authorization` and joins `Origin` and `Cookie` values, so a repeat
    could hide a second value. */
const singleHeaders = new Set(['host', 'origin', 'cookie', 'authorization']);

const tooLarge: Refusal = {
  status: 431,
  error: 'headers_too_large',
  message: 'The request headers are larger than 16 KiB.',
};
const duplicate: Refusal = {
  status: 400,
  error: 'duplicate_header',
  message: 'Send the Host, Origin, Cookie and Authorization headers at most once each.',
};

/** The refusal for a raw header list (`[name, value, name, value, …]`), or undefined when it is fine. */
export function checkRawHeaders(raw: readonly string[]): Refusal | undefined {
  if (raw.length > maxHeaderCount * 2) return tooLarge;
  let bytes = 0;
  const seen = new Set<string>();
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const name = (raw[i] as string).toLowerCase();
    bytes += name.length + (raw[i + 1] as string).length;
    if (bytes > maxHeaderBytes) return tooLarge;
    if (singleHeaders.has(name)) {
      if (seen.has(name)) return duplicate;
      seen.add(name);
    }
  }
  return undefined;
}
