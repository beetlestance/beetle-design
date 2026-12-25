/* Tells one schema of a content field from another. What a person said of a value that breaks a screen
   holds while the field's schema is the same: the viewer and the handoff both ask that. */

/** What says nothing of the values a field takes. */
const PROSE = new Set(['title', 'description', '$comment', 'examples', 'default', 'x-kind']);

/** A schema as text: its keys in order, without its prose. A field may itself be named "title". */
function plainText(v: unknown, names = false): string {
  if (Array.isArray(v)) return `[${v.map((x) => plainText(x)).join()}]`;
  if (typeof v !== 'object' || v === null) return JSON.stringify(v);
  const entries = Object.entries(v)
    .filter(([key]) => names || !PROSE.has(key))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${plainText(x, !names && k === 'properties')}`).join()}}`;
}

/** FNV-1a, twice: not a secret, so no crypto. */
export function fingerprint(schema: Readonly<Record<string, unknown>>): string {
  const text = plainText(schema);
  const hash = (seed: number) => {
    let h = seed;
    for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, '0');
  };
  return hash(0x811c9dc5) + hash(0x1b873593);
}
