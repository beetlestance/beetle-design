/* Manifest ids from Playwright names: lower-case slugs, shortened with a hash when too long. */
import { createHash } from 'node:crypto';

const short = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 8);

export const slug = (text: string) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * An id from title parts: each part's slug, joined by dots, at most `max` characters.
 * A longer one keeps its start and ends in a hash of the parts; one with no letters or
 * digits at all (for example a title in another script) is `<fallback>-<hash>`.
 */
export function idFrom(parts: readonly string[], max: number, fallback = 'case'): string {
  const joined = parts.map(slug).filter(Boolean).join('.');
  const key = parts.join('\u0000');
  if (!joined) return `${fallback}-${short(key)}`;
  if (joined.length <= max) return joined;
  return `${joined.slice(0, max - 9).replace(/[.-]+$/, '')}-${short(key)}`;
}

/** Playwright's file-name form of a project name (`Mobile Safari` → `Mobile-Safari`). */
export const sanitizedProject = (name: string) =>
  // The character class of Playwright's sanitizeForFilePath.
  // eslint-disable-next-line no-control-regex
  name.replace(/[\x00-\x2C\x2E-\x2F\x3A-\x40\x5B-\x60\x7B-\x7F]+/g, '-');
