import { sessionCookie } from './secrets.js';

/** How long a browser session lasts, local or signed in. */
export const sessionHours = 8;

/** The session token from a Cookie header; undefined when absent or sent more than once. */
export function cookieValue(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  const values = header
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${name}=`))
    .map((part) => part.slice(name.length + 1));
  // Two values means a cookie was planted from elsewhere (a sibling subdomain): trust neither.
  return values.length === 1 ? values[0] : undefined;
}

export const sessionToken = (header: string | undefined) => cookieValue(header, sessionCookie);

export function setCookie(token: string, maxAgeSeconds: number, secure: boolean): string {
  const flags = [
    `Max-Age=${maxAgeSeconds}`,
    'Path=/api/',
    'HttpOnly',
    'SameSite=Strict',
    ...(secure ? ['Secure'] : []),
  ];
  return `${sessionCookie}=${token}; ${flags.join('; ')}`;
}

export const clearCookie = (secure: boolean) => setCookie('', 0, secure);
