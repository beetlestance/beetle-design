/* The findings tab of a design's Review (`h`): what this browser found on the combination on view,
   by check, each outlined on the live page. Findings inform; they never hold back a decision. */
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { useEffect, useRef, type ReactNode } from 'react';
import { CHECKS } from '../../../frame/protocol.js';
import { thisBrowser } from '../../app/browser.js';
import { plainTip, tip } from '../../components/HoverLabel.js';
import { PartName } from '../../components/PartName.js';
import { retry } from './checkStore.js';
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

function Item({ finding: f, reviewing }: { finding: Finding; reviewing: Reviewing }) {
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

/** The panel's frame: its tabs, the way to hide it and what is on view. */
export function FindingsPanel({
  tabs,
  onHide,
  children,
}: {
  tabs: ReactNode;
  onHide: () => void;
  children: ReactNode;
}) {
  return (
    <section className="rv-comments dz-comments dz-checks" aria-label="Findings">
      <div className="thread-head">
        {tabs}
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Close the panel"
          onClick={onHide}
          {...tip('Close the panel (h)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {children}
      <ApproveFoot />
    </section>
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
    <>
      <Message small role="alert">
        <p>
          {result.loads ? 'Not checked.' : 'This state does not load, so it was not checked.'} {result.reason}
        </p>
      </Message>
      {result.loads && (
        <button type="button" className="btn ghost dz-others" onClick={() => retry(version)}>
          Check again
        </button>
      )}
    </>
  );
}

export function DesignChecks(props: {
  /** The screen and state on view. */
  title: string;
  version: string;
  checked: CheckedHere;
  reviewing: Reviewing;
  /** The panel's tabs. */
  tabs: ReactNode;
  /** Break UI: before the checks once it has run, else after them. */
  children: ReactNode;
  ran: boolean;
}) {
  const { title, version, checked, reviewing, tabs, children, ran } = props;
  const checks = <Checked checked={checked} version={version} reviewing={reviewing} />;
  return (
    <FindingsPanel tabs={tabs} onHide={() => reviewing.setPanel('none')}>
      <div className="pn-case">
        <h2>{title}</h2>
      </div>
      {ran && children}
      {checks}
      {!ran && children}
      {!ran && <p className="pn-where">Checked in {thisBrowser}</p>}
    </FindingsPanel>
  );
}
