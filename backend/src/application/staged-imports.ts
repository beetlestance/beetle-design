/* Staged imports: a dry run with keep=true leaves its unpacked folder under staging/ so that
   POST /api/v1/imports/staged/{id} can publish it without the archive being sent again. One use,
   15 minutes. Held in memory: staging is swept at start, so a restart forgets every id (404). */
import { fail, type Outcome } from '../domain/upload.js';
import type { Destination } from './install-bundle.js';
import type { ConvertedBundle, ImportWorkspace } from '../ports/importer.js';

/** How long a check stays importable. */
export const stagedLifetime = 15 * 60 * 1000;
/** Checks kept at once; a further one removes the oldest, whose id then answers 410. Each may
    hold an unpacked archive of up to 4 GiB on the data volume. */
export const stagedLimit = 3;
/** Ids remembered after use or expiry, so they answer 410 rather than 404. */
const rememberedLimit = 200;

/** What a kept check holds: its folder, the bundle it became, and the request's destination. */
export interface Staged {
  workspace: ImportWorkspace;
  converted: ConvertedBundle;
  archive: { size: number; sha256: string };
  /** Where it goes, as the request said. */
  to: Destination;
  /** The actor who checked it. */
  by: string | undefined;
}

interface Entry {
  staged?: Staged;
  expiresAt: number;
  timer?: ReturnType<typeof setTimeout>;
}

export interface StagedImports {
  /** Keeps a checked workspace under a new id until it expires or is taken. */
  keep(id: string, staged: Staged, now: Date): Promise<{ id: string; expiresAt: string }>;
  /** The kept check, without using it: 404 unknown, 410 expired, used or replaced. */
  find(id: string, now: Date): Promise<Outcome<Staged>>;
  /** Uses the check once; the caller removes its workspace when done. */
  take(id: string): void;
}

export const unknownStaged = () =>
  fail(404, 'staged_import_not_found', 'No checked import has this id; check the archive again.');
const gone = () =>
  fail(410, 'staged_import_gone', 'This check has expired or was already imported; check the archive again.');

export function stagedImports(report: (context: string, error: unknown) => void): StagedImports {
  const entries = new Map<string, Entry>();

  /** Removes the entry's folder and leaves the id remembered as gone. */
  const drop = async (entry: Entry) => {
    const staged = entry.staged;
    delete entry.staged;
    if (entry.timer) clearTimeout(entry.timer);
    await staged?.workspace.remove().catch((error: unknown) => report('staged import removal', error));
  };

  /** Forgets the oldest ids once more than the limit are remembered. */
  const forget = () => {
    for (const [id, entry] of entries) {
      if (entries.size <= rememberedLimit) return;
      if (!entry.staged) entries.delete(id);
    }
  };

  const evictOldest = async () => {
    const live = [...entries.values()].filter((entry) => entry.staged);
    const oldest = live.length >= stagedLimit ? live[0] : undefined;
    if (oldest) await drop(oldest);
  };

  return {
    async keep(id, staged, now) {
      await evictOldest();
      const expiresAt = now.getTime() + stagedLifetime;
      const entry: Entry = { staged, expiresAt };
      // The folder goes when the check expires, even if nobody asks for it again.
      entry.timer = setTimeout(() => void drop(entry), stagedLifetime);
      entry.timer.unref?.();
      entries.set(id, entry);
      forget();
      return { id, expiresAt: new Date(expiresAt).toISOString() };
    },
    async find(id, now) {
      const entry = entries.get(id);
      if (!entry) return unknownStaged();
      if (entry.staged && now.getTime() >= entry.expiresAt) await drop(entry);
      return entry.staged ? { ok: true, value: entry.staged } : gone();
    },
    take(id) {
      const entry = entries.get(id);
      if (!entry) return;
      delete entry.staged;
      if (entry.timer) clearTimeout(entry.timer);
    },
  };
}
