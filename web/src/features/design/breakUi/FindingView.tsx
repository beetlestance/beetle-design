/* One finding open: the value, what happens, where, from what length, why, the fix to copy and
   what a person says of it. */
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { DesignSorted } from '@beetle-design/contracts';
import { useReadOnly } from '../../../app/account.js';
import { Icon } from '../../../components/Icon.js';
import { PartName } from '../../../components/PartName.js';
import { useReviewKeys } from '../../review/useReviewKeys.js';
import type { Finding } from '../breaking/findings.js';
import { profileOf } from '../breaking/screen.js';
import { onPart, partName } from '../partName.js';
import { answeredFields, sortedAs, unsorted } from './sorting.js';
import { allOf, Sort, SortedAs, type Asked } from './SortChoice.js';
import type { BreakLook } from './useBreakLook.js';
import { fromText, LEVEL_NAMES, LEVEL_TONE, placesText } from './words.js';

/** What the panel's focus goes to once it is drawn: a finding's line, or the open one's way back. */
export type Focus = RefObject<string | undefined>;

function CopyFix({ css }: { css: string }) {
  const [said, setSaid] = useState<string>();
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(undefined), 2000);
    return () => clearTimeout(timer);
  }, [said]);
  const copy = () =>
    (navigator.clipboard?.writeText(css) ?? Promise.reject(new Error('no clipboard'))).then(
      () => setSaid('Copied'),
      () => setSaid('Could not copy'),
    );
  return (
    <div className="bk-fix">
      <div className="bk-head">
        <h3>Fix</h3>
        <button type="button" className="btn ghost bk-copy" onClick={copy} aria-live="polite">
          <Icon name="copy" />
          {said ?? 'Copy'}
        </button>
      </div>
      <pre className="bk-code">
        <code>{css}</code>
      </pre>
    </div>
  );
}

function Facts({ asked }: { asked: Asked }) {
  const { finding, design } = asked;
  const rows: [string, string][] = [
    ['Value', finding.text || 'nothing'],
    ['What happens', finding.happens],
    ['Where', placesText(design, finding)],
    ['From', fromText(finding)],
    ['Cause', finding.cause ?? ''],
  ];
  return (
    <dl className="bk-facts">
      {rows
        .filter(([, said]) => said !== '')
        .map(([name, said]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{said}</dd>
          </div>
        ))}
    </dl>
  );
}

/** The cause, the fix and the answer wait until the finding is measured. */
function About({ finding }: { finding: Finding }) {
  if (finding.measuring)
    return (
      <p className="bk-say" role="status">
        Still working out from what length it breaks. The cause and a fix come next.
      </p>
    );
  return (
    <>
      {finding.together && <p className="bk-say">It breaks only next to other long content.</p>}
      {finding.if && <p className="bk-say">Only if this is translated.</p>}
      {finding.fix !== undefined && <CopyFix css={finding.fix} />}
      {finding.fix === undefined && finding.problem !== 'no-limit' && (
        <p className="bk-say">No simple fix was found.</p>
      )}
    </>
  );
}

/** The part that breaks, in words. */
function Part({ asked: { design, screen, finding } }: { asked: Asked }) {
  const [first] = finding.anchors;
  if (!first) return null;
  return <PartName said={onPart(partName(design, first, profileOf(screen), screen.id), first.id)} id={first.id} />;
}

function Answer(props: {
  asked: Asked;
  breaks: BreakLook;
  onSorted: (entry: DesignSorted, stayed: boolean) => void;
  onUndone: () => void;
}) {
  const { asked, breaks, onSorted, onUndone } = props;
  const readOnly = useReadOnly();
  const entry = sortedAs(asked.finding, asked.screen.id, breaks.sorting);
  if (entry) return <SortedAs project={asked.project} entry={entry} readOnly={readOnly} onUndone={onUndone} />;
  const fields = answeredFields(asked.finding, asked.screen.id, breaks.sorting);
  const answered = fields.filter((f) => f.entry);
  return (
    <>
      {answered.length > 0 && (
        <p className="bk-say">
          Already answered for {allOf(answered)}. Not yet for {allOf(fields.filter((f) => !f.entry))}.
        </p>
      )}
      {/* Another finding starts without an answer. */}
      {!readOnly && <Sort key={asked.finding.key} {...asked} onSorted={onSorted} />}
    </>
  );
}

/** After an answer the next one opens, unless the reader has gone on to something else. */
function useNext(asked: Asked, breaks: BreakLook, onOpen: (next: Finding | undefined) => void) {
  return (entry: DesignSorted, stayed: boolean) => {
    if (!stayed) return;
    const { left, sorting } = breaks;
    const at = left.findIndex((f) => f.key === asked.finding.key);
    const after = [...left.slice(at + 1), ...left.slice(0, Math.max(0, at))];
    onOpen(unsorted(after, asked.screen.id, { ...sorting, entries: [...sorting.entries, entry] })[0]);
  };
}

export function FindingView(props: {
  asked: Asked;
  breaks: BreakLook;
  focus: Focus;
  onOpen: (finding: Finding | undefined) => void;
  say: (text: string) => void;
}) {
  const { asked, breaks, focus, onOpen, say } = props;
  const { finding } = asked;
  const { left } = breaks;
  const back = useRef<HTMLButtonElement>(null);
  const at = left.findIndex((f) => f.key === finding.key);
  useEffect(() => {
    if (focus.current !== finding.key) return;
    focus.current = undefined;
    back.current?.focus();
  }, [finding.key, focus]);
  const leave = () => {
    focus.current = `line:${finding.key}`;
    onOpen(undefined);
  };
  useReviewKeys({ Escape: leave });
  const sorted = useNext(asked, breaks, (next) => {
    say(next ? `Sorted. ${next.name} is next.` : 'Sorted.');
    focus.current = next?.key;
    onOpen(next);
  });
  const undone = () => {
    say(`${finding.name} is listed again.`);
    back.current?.focus();
  };
  return (
    <section className="bk-part" aria-label={`Break UI: ${finding.name}`}>
      <div className="bk-head">
        <button ref={back} type="button" className="btn plain bk-back" onClick={leave}>
          <Icon name="prev" />
          {left.length === 1 ? 'The 1 finding' : `All ${left.length} findings`}
        </button>
        {at >= 0 && (
          <span className="dz-dim">
            {at + 1} of {left.length}
          </span>
        )}
      </div>
      <div className="bk-onehead">
        <span className={`bk-levelchip ${LEVEL_TONE[finding.level]}`}>
          <span className={`bk-dot ${LEVEL_TONE[finding.level]}`} aria-hidden="true" />
          {LEVEL_NAMES[finding.level]}
        </span>
        <h2>{finding.name}</h2>
      </div>
      <Part asked={asked} />
      <Facts asked={{ ...asked, finding: breaks.openedHere ?? finding }} />
      <About finding={finding} />
      {!finding.measuring && <Answer asked={asked} breaks={breaks} onSorted={sorted} onUndone={undone} />}
    </section>
  );
}
