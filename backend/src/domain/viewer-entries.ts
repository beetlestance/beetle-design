/* Who may sign in as a Viewer (decision 022, stage 2): entries the owner adds, each an exact email
   or `@domain`. Both sides are normalised the same way before they are compared: trimmed, ASCII
   lower case, the domain as IDNA A-labels. An email entry matches that address only (no `+tag` or
   dot folding); a domain entry matches when the part after the last `@` equals it exactly, so
   `@example.com` admits neither `eu.example.com` nor `example.community`. No wildcards. */

export type EntryKind = 'email' | 'domain';

export interface ViewerEntryValue {
  kind: EntryKind;
  /** Normalised: `name@example.com` for an email, `example.com` for a domain (no `@`). */
  value: string;
}

/** Why a typed entry is refused before anything is stored. */
export type EntryRefusal = 'format' | 'wildcard';

export type ParsedEntry = ({ ok: true } & ViewerEntryValue) | { ok: false; reason: EntryRefusal };

/** The most entries an installation keeps. */
export const maxViewerEntries = 1000;
/** The longest entry accepted as typed, before it is trimmed. */
export const maxEntryInput = 300;

const emailLimit = 254;
const localLimit = 64;
const label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const topLevel = '(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})';
const hostname = new RegExp(`^(?=.{1,253}$)(?:${label}\\.)+${topLevel}$`);
/** Characters a host never has, checked before the URL parser sees it (it would read them as a path,
    a port or credentials). */
// eslint-disable-next-line no-control-regex -- control characters are what it refuses
const notHost = /[\s/\\?#:@[\]%\u0000-\u001f\u007f]/;
// eslint-disable-next-line no-control-regex -- an email's local part has no space or control character
const badLocal = /[\s@\u0000-\u001f\u007f]/;

const asciiLower = (text: string) => text.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** A domain as IDNA A-labels in lower case, or undefined when it is not a host name with a dot. */
export function normaliseDomain(raw: string): string | undefined {
  if (raw.length === 0 || raw.length > 253 || notHost.test(raw)) return undefined;
  let host: string;
  try {
    host = new URL(`http://${raw}`).hostname;
  } catch {
    return undefined;
  }
  return hostname.test(host) ? host : undefined;
}

/** An email split at its last `@`: the local part in ASCII lower case, the domain normalised. */
export function normaliseEmail(raw: string): string | undefined {
  const text = raw.trim();
  const at = text.lastIndexOf('@');
  if (text.length > emailLimit || at < 1) return undefined;
  const local = text.slice(0, at);
  const domain = normaliseDomain(text.slice(at + 1));
  if (!domain || [...local].length > localLimit || badLocal.test(local)) return undefined;
  return `${asciiLower(local)}@${domain}`;
}

/** An entry as the owner typed it: `name@example.com`, or `@example.com` for a domain. */
export function parseEntry(raw: string): ParsedEntry {
  const text = raw.trim();
  if (text.includes('*')) return { ok: false, reason: 'wildcard' };
  if (text.startsWith('@')) {
    const value = normaliseDomain(text.slice(1));
    return value ? { ok: true, kind: 'domain', value } : { ok: false, reason: 'format' };
  }
  const value = normaliseEmail(text);
  return value ? { ok: true, kind: 'email', value } : { ok: false, reason: 'format' };
}

/** How an entry reads: the email, or `@` and the domain. */
export const entryLabel = (entry: ViewerEntryValue): string =>
  entry.kind === 'domain' ? `@${entry.value}` : entry.value;

/** Whether one entry admits a verified email. */
export function entryMatches(entry: ViewerEntryValue, email: string): boolean {
  const normal = normaliseEmail(email);
  if (!normal) return false;
  return entry.kind === 'email' ? normal === entry.value : normal.slice(normal.lastIndexOf('@') + 1) === entry.value;
}

/** Whether any of the entries admits the email. */
export const admits = (entries: readonly ViewerEntryValue[], email: string): boolean =>
  entries.some((entry) => entryMatches(entry, email));

/** Whether two emails are the same address once both are normalised. */
export function sameEmail(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = a ? normaliseEmail(a) : undefined;
  return left !== undefined && left === (b ? normaliseEmail(b) : undefined);
}
