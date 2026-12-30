/* Each screen's Break UI result with the findings not sorted. Pure. */
import { worstFirst, type Finding, type ScreenResult } from '../breaking/findings.js';
import type { Design, ScreenDef } from '../model.js';
import { unsorted, type Sorting } from './sorting.js';

/** A screen's result and the findings not sorted. */
export interface Row {
  screen: ScreenDef;
  result: ScreenResult;
  left: Finding[];
}

/** Every screen with content to try, with what is known of it. */
export function rowsOf(
  design: Design,
  resultOf: (screen: ScreenDef) => ScreenResult | undefined,
  sorting: Sorting,
): Row[] {
  return design.screens
    .flatMap((screen) => {
      const result = resultOf(screen);
      return result && result.fields > 0 ? [{ screen, result }] : [];
    })
    .map((r) => ({ ...r, left: unsorted(worstFirst(r.result.findings), r.screen.id, sorting) }));
}
