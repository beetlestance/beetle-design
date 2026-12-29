/* The findings tab of a design's Review (`h`): what this browser found on the combination on view,
   by check, each outlined on the live page. Findings inform; they never hold back a decision. */
import { SidePanel } from '../../components/SidePanel.js';
import { shift } from '../../components/motion.js';
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { useEffect, useRef, type ReactNode } from 'react';
import { CHECKS } from '../../../frame/protocol.js';
import { plainTip, tip } from '../../components/HoverLabel.js';
import { PartName } from '../../components/PartName.js';
import { foundIn, retry } from './checkStore.js';
import { elementOf, type Finding } from './findings.js';
import type { CheckedHere } from './useChecks.js';
import type { Reviewing } from './useReviewing.js';
import { Message } from '../../components/Message.js';

const rowsOf = (f: Finding) => (f.anchors.length === 1 && f.count > 1 ? ` · ${f.count} places` : '');

function Details({ finding: f }: { finding: Finding }) {
  return (
    <dl className="dz-where">
      <dt>Severity</dt>
      <dd>{f.severity.charAt(0).toUpperCase() + f.severity.slice(1)}</dd>
      <dt>Found</dt>
      <dd>{f.found}</dd>
      <dt>Rule</dt>
      <dd>{f.rule}</dd>
      {f.anchor && (
        <>
          <dt>File</dt>
          <dd>{f.anchor.file}</dd>
        </>
      )}
      {f.anchor && f.anchors.length === 1 && (
        <>
          <dt>Element</dt>
          <dd>
            <PartName said={`el:${f.anchor.id}`} id={f.anchor.id} />
          </dd>
        </>
      )}
      {f.anchors.length > 1 && (
        <>
          <dt>Elements</dt>
          <dd>{f.anchors.map((a) => `el:${a.id}`).join(', ')}</dd>
        </>
      )}
      {!f.anchor && (
        <>
          <dt>Element</dt>
          <dd>none with a data-id, so nothing is outlined</dd>
        </>
      )}
    </dl>
  );
}

export function Item({ finding: f, reviewing }: { finding: Finding; reviewing: Reviewing }) {
  const selected = reviewing.finding === f.key;
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);
  return (
    <li ref={ref} className={selected ? 'dz-find is-sel' : 'dz-find'}>
      <button
        type="button"
        aria-expanded={selected}
        onClick={() => reviewing.selectFinding(selected ? undefined : f.key)}
      >
        <span className={`dz-sev is-${f.severity}`} aria-hidden="true" />
        <span className="dz-findmsg">
          <span className="sr-only">{f.severity}: </span>
          {f.message}
        </span>
        <span className="dz-findat" {...(f.anchor && plainTip(`el:${f.anchor.id}`))}>
          {elementOf(f)}
          {rowsOf(f)}
        </span>
      </button>
      {selected && <Details finding={f} />}
    </li>
  );
}

function Found(props: { findings: Finding[]; dropped: number; reviewing: Reviewing }) {
  const { findings, dropped, reviewing } = props;
  const groups = CHECKS.map((check) => ({ check, list: findings.filter((f) => f.check === check) }));
  const clean = groups.filter((g) => g.list.length === 0).map((g) => g.check.toLowerCase());
  if (findings.length === 0)
    return (
      <Message small>
        <p>Nothing found: {clean.join(', ')}</p>
      </Message>
    );
  return (
    <>
      {groups
        .filter((g) => g.list.length > 0)
        .map(({ check, list }) => (
          <section key={check} className="dz-findgroup">
            <h3>
              {check} <span>{list.length}</span>
            </h3>
            <ul>
              {list.map((f) => (
                <Item key={f.key} finding={f} reviewing={reviewing} />
              ))}
            </ul>
          </section>
        ))}
      {dropped > 0 && <p className="empty-note">{dropped} more, the least severe, are not listed.</p>}
      {clean.length > 0 && <p className="dz-clean">Nothing found: {clean.join(', ')}</p>}
    </>
  );
}

interface Frame {
  tabs: ReactNode;
  /** Under the tabs: whether the panel is about the screen or the state. */
  scope?: ReactNode;
  onHide: () => void;
}

/** The panel's frame: its tabs, the way to hide it and what is on view. */
export function FindingsPanel({ tabs, scope, onHide, children }: Frame & { children: ReactNode }) {
  return (
    <SidePanel className="rv-comments dz-comments dz-checks" aria-label="Findings">
      <div className="thread-head">
        {tabs}
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Close the panel"
          onClick={() => shift(onHide)}
          {...tip('Close the panel (h)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {scope}
      {children}
      <ApproveFoot />
    </SidePanel>
  );
}

function Checked({ checked, version, reviewing }: { checked: CheckedHere; version: string; reviewing: Reviewing }) {
  const { result, findings } = checked;
  if (!result)
    return (
      <Message small role="status">
        <p>Checking…</p>
      </Message>
    );
  if (result.reason === null) return <Found findings={findings} dropped={result.dropped} reviewing={reviewing} />;
  return (
    <Message
      small
      role="alert"
      actions={
        result.loads && (
          <button type="button" className="btn ghost" onClick={() => retry(version)}>
            Check again
          </button>
        )
      }
    >
      <p>
        {result.loads ? 'Not checked.' : 'This state does not load, so it was not checked.'} {result.reason}
      </p>
    </Message>
  );
}

export function DesignChecks(props: {
  /** The screen and state on view. */
  title: string;
  version: string;
  checked: CheckedHere;
  reviewing: Reviewing;
  frame: Frame;
  /** Under the checks: the screen's Break UI. */
  below?: ReactNode;
}) {
  const { title, version, checked, reviewing, frame, below } = props;
  return (
    <FindingsPanel {...frame}>
      <div className="pn-case" role="status">
        <h2>{title}</h2>
      </div>
      <Checked checked={checked} version={version} reviewing={reviewing} />
      {below}
      <p className="pn-where">Checked in {foundIn([checked.result])}</p>
    </FindingsPanel>
  );
}
