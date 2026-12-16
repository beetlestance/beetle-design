import { tip } from '../../components/HoverLabel.js';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { ComparePicker } from './compare/ComparePicker.js';
import type { Case, Problems, ReviewModel } from './model.js';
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

/** The path at the top left: home / project, revision and Compare with / case. The case opens its details. */
export function PathBar(props: {
  project: string;
  model?: ReviewModel | undefined;
  item?: Case | undefined;
  detailsOpen: boolean;
  onDetails: () => void;
}) {
  const { project, model, item, detailsOpen, onDetails } = props;
  const lines = model && item ? problemLines(model, model.problemsOf(item.id)) : [];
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
          <button
            type="button"
            className="crumb-case"
            aria-expanded={detailsOpen}
            aria-controls="case-details"
            {...tip('Case details (i)')}
            onClick={onDetails}
          >
            <span className="crumb-name">{item.id}</span>
            {lines[0] && <span className="crumb-prob">{lines.length > 1 ? `${lines.length} problems` : lines[0]}</span>}
          </button>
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
