/* A tab opened before an upgrade keeps the old page. When the installation runs another version
   than this page was built for, a tab with nothing typed reloads itself, at most once for each
   version; any other tab is told, and keeps what it holds. Asked when a tab is shown again and
   when an answer fails its contract check; nothing is polled. */

declare const __APP_VERSION__: string | undefined;
/** The version this page was built as; a development server's page has none and never reloads. */
const built = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : undefined;

/** Text, and the boxes a form is filled with. */
const FIELDS = 'textarea, [contenteditable="true"], input:not([type="range"], [type="button"], [type="submit"])';
const edited = new WeakSet<HTMLInputElement>();

/** A comment box or a dialog is open, or a field someone changed still holds something. */
function holdsWork(): boolean {
  if (document.querySelector('textarea, [contenteditable="true"], .dialog[aria-modal="true"]')) return true;
  return [...document.querySelectorAll<HTMLInputElement>(FIELDS)].some(
    (field) => edited.has(field) && field.value !== '',
  );
}

let outdated = false;
const listeners = new Set<() => void>();

function setOutdated(next: boolean) {
  if (outdated === next) return;
  outdated = next;
  for (const listener of listeners) listener();
}

export const isOutdated = () => outdated;

export function onOutdated(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True the first time a version is asked about in this tab; false where that cannot be kept, so a
    reload that brings the same old page back is not tried again. */
function firstReloadFor(version: string): boolean {
  const key = `beetle-design:reloaded:${version}`;
  try {
    if (sessionStorage.getItem(key) !== null) return false;
    sessionStorage.setItem(key, 'yes');
    return true;
  } catch {
    return false;
  }
}

/** Read by hand, not by the contract: an old page has to understand a newer installation. */
async function runningVersion(): Promise<string | undefined> {
  try {
    const response = await fetch('/api/v1/health', { cache: 'no-store', credentials: 'same-origin' });
    if (!response.ok) return undefined;
    const body = (await response.json()) as { version?: unknown } | null;
    return typeof body?.version === 'string' ? body.version : undefined;
  } catch {
    return undefined;
  }
}

let asking = false;

export async function checkVersion(): Promise<void> {
  if (built === undefined || asking) return;
  asking = true;
  const running = await runningVersion();
  asking = false;
  if (running === undefined) return;
  if (running === built) setOutdated(false);
  else if (!holdsWork() && firstReloadFor(running)) window.location.reload();
  else setOutdated(true);
}

/** Watches what is typed and asks again each time the tab is shown; returns how to stop. */
export function watchForUpgrade(): () => void {
  const typed = (event: Event) => {
    const field = event.target;
    if (field instanceof HTMLElement && field.matches(FIELDS)) edited.add(field as HTMLInputElement);
  };
  const shown = () => {
    if (document.visibilityState === 'visible') void checkVersion();
  };
  // A deployed version may have replaced a route chunk while this tab was open.
  const missingChunk = () => void checkVersion();
  window.addEventListener('vite:preloadError', missingChunk);
  document.addEventListener('input', typed, true);
  document.addEventListener('visibilitychange', shown);
  return () => {
    window.removeEventListener('vite:preloadError', missingChunk);
    document.removeEventListener('input', typed, true);
    document.removeEventListener('visibilitychange', shown);
  };
}
