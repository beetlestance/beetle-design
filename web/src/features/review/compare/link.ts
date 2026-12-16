/* Revision comparison in the link (comparison plan, Contracts and links): the Before revision
   (`before`), the dock's mode while comparing (`mode`) and a removed capture on show
   (`removed`, its Before shot id). Review and Matrix share them, so switching screens, a
   reload, Back and Forward and a shared link keep the pair. */
import { useSearchParams } from 'react-router-dom';
import { withChange } from '../ScreenTabs.js';

export const COMPARE_MODES = ['beside', 'alone', 'swipe', 'diff', 'skins'] as const;
export type CompareMode = (typeof COMPARE_MODES)[number];

export const BEFORE_PARAM = 'before';
export const MODE_PARAM = 'mode';
export const REMOVED_PARAM = 'removed';
/** Matrix's Changed since filter; it needs a Before. */
export const CHANGED_PARAM = 'changed';

const MAX = 200;

/** A revision id as the installation writes it. */
export const isRevisionId = (value: string) => /^[0-9a-f]{32}$/.test(value);

/** The link's Before, as written (bounded); whether it is a revision of this project is the
    installation's to say. */
export function readBefore(params: URLSearchParams): string | undefined {
  const value = params.get(BEFORE_PARAM)?.trim().slice(0, MAX);
  return value ? value : undefined;
}

export function readMode(params: URLSearchParams): CompareMode {
  const value = params.get(MODE_PARAM);
  return COMPARE_MODES.find((m) => m === value) ?? 'beside';
}

/** What stopping comparing removes from the link. */
export const STOP: Record<string, undefined> = {
  [BEFORE_PARAM]: undefined,
  [MODE_PARAM]: undefined,
  [REMOVED_PARAM]: undefined,
  [CHANGED_PARAM]: undefined,
};

export interface CompareLink {
  before: string | undefined;
  mode: CompareMode;
  removed: string | undefined;
  /** Compares the revision under review (`after`) with `id`, writing both ids so newer uploads
      do not move the pair; `undefined` stops comparing. A new history entry: Back undoes it. */
  setBefore: (id: string | undefined, after: string, change?: Record<string, string | undefined>) => void;
  /** The dock's mode while comparing; Beside, the default, is left out of the link. */
  setMode: (mode: CompareMode) => void;
}

export function useCompareLink(): CompareLink {
  const [params, setParams] = useSearchParams();
  return {
    before: readBefore(params),
    mode: readMode(params),
    removed: params.get(REMOVED_PARAM)?.slice(0, MAX) || undefined,
    setBefore: (id, after, change = {}) =>
      setParams(
        withChange(params, {
          ...(id ? { [BEFORE_PARAM]: id, revision: after, [REMOVED_PARAM]: undefined } : STOP),
          ...change,
        }),
      ),
    setMode: (mode) =>
      setParams(withChange(params, { [MODE_PARAM]: mode === 'beside' ? undefined : mode }), { replace: true }),
  };
}
