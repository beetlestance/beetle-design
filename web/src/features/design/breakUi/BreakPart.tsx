/* The Findings tab's Break UI part: the button, the run, the findings by level, numbered as their
   marks, and what held up. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { thisBrowser } from '../../../app/browser.js';
import { tip } from '../../../components/HoverLabel.js';
import { plural } from '../findings.js';
import type { Design, ScreenDef } from '../model.js';
import { isGoing, LEVELS, type ConditionId, type Finding, type ScreenResult } from '../breaking/findings.js';
import { startBreak, stopBreak } from '../breaking/store.js';
import type { Focus } from './FindingView.js';
import type { BreakLook } from './useBreakLook.js';
import { foundLine, LEVEL_NAMES, LEVEL_TONE, placeName, placesShort, runningLine } from './words.js';

interface At {
  design: Design;
  screen: ScreenDef;
  focus: Focus;
  onOpen: (finding: Finding) => void;
}

/** One short line, with what can be done about it at its right. */
function Say(props: { children: ReactNode; more?: string | undefined; action?: string; onAct?: () => void }) {
  const { children, more, action, onAct } = props;
  return (
    <div className="bk-line">
      <span role="status" {...(more !== undefined && tip(more))}>
        {children}
      </span>
      {action && (
        <button type="button" className="btn ghost" onClick={onAct}>
          {action}
        </button>
      )}
    </div>
  );
}

function Head({ design, screen, result }: Pick<At, 'design' | 'screen'> & { result: ScreenResult }) {
  const going = isGoing(result);
  // One that ended early has its Try again beside what is said of it.
  const ran = going || result.state === 'done';
  return (
    <div className="bk-head">
      <h3>Break UI</h3>
      {ran && (
        <button
          type="button"
          className="btn ghost"
          onClick={() => (going ? stopBreak(design, screen) : startBreak(design, screen))}
        >
          {going ? 'Stop' : 'Break again'}
        </button>
      )}
    </div>
  );
}

function NotTried({ design, screen, result }: Pick<At, 'design' | 'screen'> & { result: ScreenResult }) {
  if (result.fields === 0) return <Say>This screen shows no content fields</Say>;
  return (
    <Say action="Break it" onAct={() => startBreak(design, screen)}>
      {plural(result.fields, 'field')}, not tried yet
    </Say>
  );
}

function Line({ at, finding, n }: { at: At; finding: Finding; n: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  const { focus } = at;
  useEffect(() => {
    if (focus.current !== `line:${finding.key}`) return;
    focus.current = undefined;
    ref.current?.focus();
  }, [finding.key, focus]);
  return (
    <li>
      <button
        ref={ref}
        type="button"
        className="bk-finding"
        onClick={() => {
          focus.current = finding.key;
          at.onOpen(finding);
        }}
      >
        <span className={`bk-dot ${LEVEL_TONE[finding.level]}`} aria-hidden="true" />
        <span className="bk-ftext">
          <b>{finding.name}</b>
          <span>
            {finding.message} · {placesShort(at.design, finding)}
          </span>
        </span>
        <span className="bk-fn">
          <span className="sr-only">Finding </span>
          {n}
        </span>
      </button>
    </li>
  );
}

function Levels({ at, findings }: { at: At; findings: Finding[] }) {
  return LEVELS.map((level) => {
    const list = findings.filter((f) => f.level === level);
    if (list.length === 0) return null;
    return (
      <section key={level} className="bk-level">
        <h4>
          {LEVEL_NAMES[level]} <span>{list.length}</span>
        </h4>
        <ul>
          {list.map((f) => (
            <Line key={f.key} at={at} finding={f} n={findings.indexOf(f) + 1} />
          ))}
        </ul>
      </section>
    );
  });
}

/** Folded, unless it is all there is to say. */
function HeldUp({ result, open }: { result: ScreenResult; open: boolean }) {
  const [chosen, setChosen] = useState<boolean>();
  const shown = chosen ?? open;
  if (result.held.length === 0) return null;
  return (
    <>
      <button type="button" className="bk-fold" aria-expanded={shown} onClick={() => setChosen(!shown)}>
        What held up · {result.held.length}
        <span className="bk-chevron" aria-hidden="true" />
      </button>
      {shown && (
        <ul className="bk-held">
          {result.held.map((h) => (
            <li key={h.name}>
              <span className="bk-dot is-ok" aria-hidden="true" />
              <span className="bk-ftext">
                <b>{h.name}</b>
                <span>{h.line}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Unknown({ result }: { result: ScreenResult }) {
  return (
    <>
      {result.unseen.length > 0 && (
        <Say more={result.unseen.join(', ')}>Not shown here: {result.unseen.join(', ')}</Say>
      )}
      {result.unknown.length > 0 && (
        <Say more={result.unknown.join(', ')}>Not understood in the schema: {result.unknown.join(', ')}</Say>
      )}
    </>
  );
}

const AT: Record<ConditionId, string> = {
  '320': 'At 320 px',
  text200: 'With text at 200 %',
  rtl: 'Read right to left',
};

/** How many of the findings listed for this size are marked on the page: the number of numbers. */
function markedLine({ left, marks, place }: BreakLook): string {
  const listed = left.filter((f) => f.places.includes(place));
  if (listed.length === 0) return 'no finding is listed for this size.';
  const marked = marks.filter((m) => listed.includes(m.finding)).length;
  return `${marked} of the ${listed.length} listed for this size ${marked === 1 ? 'is' : 'are'} marked.`;
}

/** At the size or condition on the board: what of the list is seen there. */
function AtSize({ design, breaks }: { design: Design; breaks: BreakLook }) {
  const { under, result, left, asks, looking, place } = breaks;
  // Break UI looked under one condition at a time: of a combination it has nothing to say.
  if (under.length > 1) return null;
  const condition = under[0];
  const marking = asks && !looking;
  if (left.length === 0 || (!condition && !marking)) return null;
  const name = placeName(design, place);
  if (!result.looked.includes(place)) return <p className="bk-say">Break UI has not looked at {name}.</p>;
  const at = condition ? AT[condition] : `At ${name.toLowerCase()} width`;
  const listed = left.filter((f) => f.places.includes(place)).length;
  return (
    <p className="bk-say" role="status">
      {at}: {marking ? markedLine(breaks) : `${listed} of the ${left.length} are listed for this size.`}
    </p>
  );
}

function Running({ result }: { result: ScreenResult }) {
  return (
    <div className="bk-run">
      <span role="status">{runningLine(result)}</span>
      <progress className="bk-bar" aria-label="Fields done" max={Math.max(1, result.fields)} value={result.done} />
    </div>
  );
}

function Ended({ at, breaks }: { at: At; breaks: BreakLook }) {
  const { result, left, sorted } = breaks;
  const again = { action: 'Try again', onAct: () => startBreak(at.design, at.screen) };
  if (result.state === 'failed') return <Say {...again}>Not tried. {result.reason}</Say>;
  const clean = result.state === 'done' && left.length === 0;
  return (
    <>
      {clean ? (
        <>
          <p className="bk-allheld">
            <span className="bk-dot is-ok" aria-hidden="true" />
            Nothing broke{sorted > 0 ? `, ${sorted} sorted` : ''}
          </p>
          <p className="bk-say">{result.tried}</p>
        </>
      ) : (
        <Say {...(result.state === 'stopped' && again)}>{foundLine({ ...result, findings: left }, sorted)}</Say>
      )}
      <AtSize design={at.design} breaks={breaks} />
    </>
  );
}

export function BreakPart({ at, breaks }: { at: At; breaks: BreakLook }) {
  const { result, left } = breaks;
  const ran = result.state !== 'none';
  return (
    <section className="bk-part" aria-label="Break UI">
      <Head design={at.design} screen={at.screen} result={result} />
      {!ran && <NotTried design={at.design} screen={at.screen} result={result} />}
      {isGoing(result) && <Running result={result} />}
      {ran && !isGoing(result) && <Ended at={at} breaks={breaks} />}
      {ran && <Levels at={at} findings={left} />}
      {ran && !isGoing(result) && (
        <>
          <HeldUp result={result} open={left.length === 0} />
          <Unknown result={result} />
          <p className="bk-say">Checked in {result.browser ?? thisBrowser}</p>
        </>
      )}
    </section>
  );
}
