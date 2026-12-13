import { fileURLToPath } from 'node:url';

/** One browser session for the whole run, saved by `session.setup.ts`. The backend allows ten
    session exchanges a minute per address, so every test reuses this one. */
export const SESSION_FILE = fileURLToPath(new URL('../dist/browser/session.json', import.meta.url));
