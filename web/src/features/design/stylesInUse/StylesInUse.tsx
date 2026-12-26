/* Checks' page of the styles in use, its value and the panel of where it is used both in the
   link. */
import { useReviewKeys } from '../../review/useReviewKeys.js';
import { useQueryChange } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import { Board } from './Board.js';
import type { InUse } from './inUse.js';
import { Used } from './Used.js';

/** As much of the design's name as fits a specimen. */
const WORD = 14;

export function StylesInUse({ workspace, inUse }: { workspace: ReadyWorkspace; inUse: InUse }) {
  const [params, change] = useQueryChange();
  const chosen = inUse.values.find((v) => v.key === params.get('value'));
  const close = () => {
    change({ value: undefined });
    document.querySelector<HTMLElement>('.su-pick[aria-pressed="true"]')?.focus();
  };
  useReviewKeys({ Escape: chosen ? close : undefined });
  const done = inUse.read + inUse.missed === inUse.total;
  return (
    <>
      <Board
        design={workspace.design}
        inUse={inUse}
        word={workspace.answer.project.name.slice(0, WORD)}
        picking={{
          chosen: chosen?.key,
          onPick: (key) => change({ value: key }),
          reading: !done,
        }}
      />
      {chosen && <Used workspace={workspace} params={params} value={chosen} onClose={close} />}
    </>
  );
}
