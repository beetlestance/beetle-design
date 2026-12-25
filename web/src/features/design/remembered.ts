/* What a run found, kept in this browser under a name that stands for everything it was found from,
   so it holds until one of those changes. Bounded: the least recently written goes first. Nothing
   is sent to the server. */

/** Characters of one shelf in storage, and entries: a browser gives a site about 5 million. */
const MOST_CHARACTERS = 1_500_000;
const WRITE_MS = 300;

export interface Shelf<T> {
  get: (name: string) => T | undefined;
  put: (name: string, value: T) => void;
}

function read(key: string): [string, string][] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(stored)
      ? stored.filter((e): e is [string, string] => Array.isArray(e) && e.every((s) => typeof s === 'string'))
      : [];
  } catch {
    // Storage that is off or holds something else: nothing was kept.
    return [];
  }
}

/** The newest that fit. */
function bounded(entries: [string, string][], most: number): [string, string][] {
  let characters = 0;
  let from = entries.length;
  while (from > 0 && entries.length - from < most) {
    const [name, value] = entries[from - 1] as [string, string];
    characters += name.length + value.length;
    if (characters > MOST_CHARACTERS) break;
    from -= 1;
  }
  return entries.slice(from);
}

/** `valid` says whether what is read back still has the shape that is expected. */
export function shelfOf<T>(key: string, valid: (value: unknown) => value is T, most = 600): Shelf<T> {
  /** Written here and not yet in storage. */
  const unwritten = new Map<string, string>();
  let held: Map<string, string> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const write = () => {
    timer = undefined;
    // What another tab kept stays, unless this one has written the same name since.
    const all = new Map(read(key));
    for (const [name, value] of unwritten) {
      all.delete(name);
      all.set(name, value);
    }
    unwritten.clear();
    const kept = bounded([...all], most);
    held = new Map(kept);
    try {
      localStorage.setItem(key, JSON.stringify(kept));
    } catch {
      // Full or off: the results stay while the page does.
    }
  };

  return {
    get: (name) => {
      held ??= new Map(read(key));
      const text = unwritten.get(name) ?? held.get(name);
      if (text === undefined) return undefined;
      try {
        const value: unknown = JSON.parse(text);
        return valid(value) ? value : undefined;
      } catch {
        return undefined;
      }
    },
    put: (name, value) => {
      unwritten.delete(name);
      unwritten.set(name, JSON.stringify(value));
      timer ??= setTimeout(write, WRITE_MS);
    },
  };
}
