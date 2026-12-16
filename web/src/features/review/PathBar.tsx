import { tip } from '../../components/HoverLabel.js';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { ComparePicker } from './compare/ComparePicker.js';
import type { Case, Problems, ReviewModel } from './model.js';
import type { Decision } from './reviewState.js';
import { labelOf } from './selection.js';

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Every problem of a case as one short line each; none is hidden. */
export function problemLines(model: ReviewModel, p: Problems): string[] {
  return [
    ...p.findings.map((f) => `${f.impact} · ${f.rule}: ${f.message}`),
    ...(p.known ? ['Known issue'] : []),
    ...(p.unlisted ? ['Not in the case list'] : []),
    ...p.missing.map((m) => `Missing ${labelOf(model.skins, m.skin)} ${labelOf(model.viewports, m.viewport)}`),
  ];
}

/** The revision under review, in the path after the project as in the design reference; its hover
    label adds when it arrived. */
function revisionText(model: ReviewModel): string {
  const r = model.revision;
  return `Revision ${r.label}, ${when.format(new Date(r.createdAt))}`;
}

const DECISION: Record<Decision | 'none', string> = {
  none: 'not reviewed',
  approved: 'approved',
  changes: 'changes requested',
};

/** Critical and serious findings are failures; any other problem is a warning, as in the Matrix. */
const problemTone = (p: Problems) =>
  p.findings.some((f) => f.impact === 'critical' || f.impact === 'serious') ? 'is-fail' : 'is-warn';

/** The case in the path, as in the design reference: its review mark, its id, and one dot when it
    has problems. The status and problem count are read out; the hover label lists the problems. */
function CaseCrumb(props: {
  model: ReviewModel | undefined;
  item: Case;
  decision: Decision | undefined;
  detailsOpen: boolean;
  onDetails: () => void;
}) {
  const { model, item, decision, detailsOpen, onDetails } = props;
  const problems = model?.problemsOf(item.id);
  const lines = model && problems ? problemLines(model, problems) : [];
  const state = decision ?? 'none';
  const count = lines.length === 1 ? '1 problem' : `${lines.length} problems`;
  // The hover label's hint cannot hold brackets, so they are dropped from the problem lines.
  const hint = lines.length ? `: ${lines.join(' · ').replace(/[()]/g, '')}` : '';
  return (
    <button
      type="button"
      className="crumb-case"
      aria-expanded={detailsOpen}
      aria-controls="case-details"
      {...tip(`Case details (i)${hint}`)}
      onClick={onDetails}
    >
      <span className={`crumb-mark is-${state}`} aria-hidden="true" />
      <span className="crumb-name">{item.id}</span>
      <span className="sr-only">
        , {DECISION[state]}
        {lines.length > 0 && `, ${count}`}
      </span>
      {problems && lines.length > 0 && <span className={`crumb-prob ${problemTone(problems)}`} aria-hidden="true" />}
    </button>
  );
}

/** The path at the top left: home / project, revision and Compare with / case. The case opens its details. */
export function PathBar(props: {
  project: string;
  model?: ReviewModel | undefined;
  item?: Case | undefined;
  decision?: Decision | undefined;
  detailsOpen: boolean;
  onDetails: () => void;
}) {
  const { project, model, item, decision, detailsOpen, onDetails } = props;
  return (
    <nav className="rv-path" aria-label="Path" data-part="path">
      <Link to="/" className="crumb-home" aria-label="All projects" {...tip('All projects')}>
        <Icon name="home" />
      </Link>
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      {model ? (
        <>
          <span className="crumb-project">{model.project.name}</span>
          <span className="crumb-rev" {...tip(revisionText(model))}>
            <span className="sr-only">Revision </span>
            {model.revision.label}
          </span>
          <ComparePicker model={model} project={project} />
        </>
      ) : (
        <span className="crumb-project">{project}</span>
      )}
      {item && (
        <>
          <span className="crumb-sep" aria-hidden="true">
            /
          </span>
          <CaseCrumb model={model} item={item} decision={decision} detailsOpen={detailsOpen} onDetails={onDetails} />
        </>
      )}
    </nav>
  );
}

const STATUS: Record<Case['status'], string> = {
  captured: 'Captured',
  'known-issue': 'Known issue',
  'not-written': 'Not written',
  unlisted: 'Not in the case list',
};

/** Section, note, board and every problem of the case. */
export function CaseDetails({ model, item, onClose }: { model: ReviewModel; item: Case; onClose: () => void }) {
  const lines = problemLines(model, model.problemsOf(item.id));
  return (
    <section id="case-details" className="rv-case" aria-labelledby="case-details-title">
      <div className="queue-head">
        <h2 id="case-details-title">{item.title}</h2>
        <button type="button" className="btn ghost" onClick={onClose} {...tip('Close (i or Escape)')}>
          Close
        </button>
      </div>
      <dl>
        <dt>Case</dt>
        <dd>
          <code>{item.id}</code>
        </dd>
        <dt>Section</dt>
        <dd>{item.section}</dd>
        <dt>Status</dt>
        <dd>{STATUS[item.status]}</dd>
        <dt>Board</dt>
        <dd>{item.board || 'None named'}</dd>
        <dt>Note</dt>
        <dd>{item.note || 'No note.'}</dd>
      </dl>
      <h3>Problems</h3>
      {lines.length ? (
        <ul className="rv-problems">
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      ) : (
        <p className="quiet">None recorded. Findings come only from scanned shots.</p>
      )}
    </section>
  );
}
