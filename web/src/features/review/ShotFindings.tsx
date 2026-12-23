/* The findings panel of Review (`h`): what the uploaded scan found on the screenshot on view, each
   outlined on it. Markup and styles are those of a design's checks. */
import { useEffect, useRef } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import type { Finding, ReviewModel, Shot } from './model.js';

/** The severity mark: critical and serious fail, moderate warns. */
const TONES = { critical: 'error', serious: 'error', moderate: 'warning', minor: 'info' } as const;

export function FindingsButton(props: {
  model: ReviewModel;
  shot: Shot | undefined;
  open: boolean;
  onToggle: () => void;
}) {
  const { model, shot, open, onToggle } = props;
  const n = shot ? model.findingsOf(shot.id).length : 0;
  const said = shot && !model.scanned(shot.id) ? `${n} found, not scanned` : `${n} found`;
  return (
    <button
      type="button"
      className="icon-btn talk"
      aria-label={shot ? `Findings, ${said}` : 'Findings'}
      aria-expanded={open}
      disabled={!shot}
      {...tip('Findings (h)')}
      onClick={onToggle}
    >
      <Icon name="checks" />
      <ShortLabel text="Findings" />
      {n > 0 && (
        <span className="count-dot" aria-hidden="true">
          {n}
        </span>
      )}
    </button>
  );
}

function Details({ finding: f }: { finding: Finding }) {
  return (
    <dl className="dz-where">
      <dt>Severity</dt>
      <dd>{f.impact}</dd>
      <dt>Rule</dt>
      <dd>{f.rule}</dd>
      <dt>Tool</dt>
      <dd>{f.tool}</dd>
      {f.selector && (
        <>
          <dt>Element</dt>
          <dd>{f.selector}</dd>
        </>
      )}
      {!f.box && (
        <>
          <dt>Place</dt>
          <dd>not measured, so nothing is outlined</dd>
        </>
      )}
    </dl>
  );
}

function Item({ finding: f, selected, onSelect }: { finding: Finding; selected: boolean; onSelect: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);
  return (
    <li ref={ref} className={selected ? 'dz-find is-sel' : 'dz-find'}>
      <button type="button" aria-expanded={selected} onClick={onSelect}>
        <span className={`dz-sev is-${TONES[f.impact]}`} aria-hidden="true" />
        <span className="dz-findmsg">
          <span className="sr-only">{f.impact}: </span>
          {f.message}
        </span>
        <span className="dz-findat">{f.selector ?? f.rule}</span>
      </button>
      {selected && <Details finding={f} />}
    </li>
  );
}

function List(props: {
  model: ReviewModel;
  findings: Finding[];
  selected: string | undefined;
  onSelect: (key: string | undefined) => void;
}) {
  const { model, findings, selected, onSelect } = props;
  const chosen = selected === undefined ? undefined : model.findingByKey(selected);
  return (
    <div className="dz-findgroup">
      <ul>
        {findings.map((f) => {
          const key = model.findingKey(f);
          return (
            <Item
              key={key}
              finding={f}
              selected={f === chosen}
              onSelect={() => onSelect(f === chosen ? undefined : key)}
            />
          );
        })}
      </ul>
    </div>
  );
}

/** What an empty list means: nothing found, or never looked for. */
function Scan({ model, shot, n }: { model: ReviewModel; shot: Shot | undefined; n: number }) {
  if (!shot) return <p className="empty-note">There is no screenshot here.</p>;
  if (!model.scanned(shot.id))
    return <p className="empty-note">This screenshot was not scanned, so it may still have problems.</p>;
  if (n > 0) return null;
  return (
    <p className="dz-clean">
      <span className="dz-sev is-ok" aria-hidden="true" />
      Nothing found on this screenshot
    </p>
  );
}

export function ShotFindings(props: {
  model: ReviewModel;
  shot: Shot | undefined;
  /** The finding the link names. */
  selected: string | undefined;
  onSelect: (key: string | undefined) => void;
  onClose: () => void;
}) {
  const { model, shot, selected, onSelect, onClose } = props;
  const findings = shot ? model.findingsOf(shot.id) : [];
  const n = findings.length;
  return (
    <section className="rv-comments dz-comments dz-checks" aria-label="Findings">
      <div className="thread-head">
        <h2>{n > 0 || (shot && model.scanned(shot.id)) ? `Findings · ${n}` : 'Findings'}</h2>
        <span className="dz-dim">Uploaded with {model.revision.label}</span>
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Hide findings"
          onClick={onClose}
          {...tip('Hide findings (h)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {n > 0 && <List model={model} findings={findings} selected={selected} onSelect={onSelect} />}
      <Scan model={model} shot={shot} n={n} />
    </section>
  );
}
