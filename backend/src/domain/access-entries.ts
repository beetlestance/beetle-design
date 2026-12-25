/* Emails as they are compared: trimmed, ASCII lower case, the domain as IDNA A-labels. No `+tag`
   or dot folding. Used to find a person by their exact email, and by the upgrade that turned the
   former access rules (an exact email or `@domain`) into roles. */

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
function normaliseDomain(raw: string): string | undefined {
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

/** Whether two emails are the same address once both are normalised. */
export function sameEmail(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = a ? normaliseEmail(a) : undefined;
  return left !== undefined && left === (b ? normaliseEmail(b) : undefined);
}
