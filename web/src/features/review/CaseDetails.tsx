/* The case popover: the case, its section and status, a note or board when it has one, what is
   wrong with it, and its findings with their details. Each fact once: the Status row names a
   known issue or "not captured", so the problems list leaves those out. */
import { tip } from '../../components/HoverLabel.js';
import { useRunRegions } from './EvidenceStage.js';
import { FindingDetails } from './FindingDetails.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { missingLine } from './PathBar.js';
import { labelOf } from './selection.js';

const STATUS: Record<Case['status'], string> = {
  captured: 'Captured',
  'known-issue': 'Known issue',
  'not-written': 'Not written',
  unlisted: 'Not in the case list',
};

/** "The comparison failed in Dark Desktop: 2 regions differ from the baseline." */
function ChangedLine({ model, shot }: { model: ReviewModel; shot: Shot }) {
  const regions = useRunRegions(model, shot, model.evidence(shot)?.actual).data;
  const where = [labelOf(model.skins, shot.skin), labelOf(model.viewports, shot.viewport), shot.variant];
  const n = regions?.outcome === 'compared' && !regions.mostDiffers ? regions.regions.length : undefined;
  const differ = regions?.mostDiffers
    ? ': most of the image differs from the baseline'
    : n
      ? `: ${n} region${n === 1 ? '' : 's'} differ${n === 1 ? 's' : ''} from the baseline`
      : '';
  return <li>{`The comparison failed in ${where.filter(Boolean).join(' ')}${differ}.`}</li>;
}

export function CaseDetails({ model, item, onClose }: { model: ReviewModel; item: Case; onClose: () => void }) {
  const problems = model.problemsOf(item.id);
  const { notCaptured, findings } = problems;
  const missing = problems.missing.map((m) => missingLine(model, m));
  const listed = missing.length + problems.changed.length;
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
        <dd>{notCaptured !== undefined ? `Not captured: ${notCaptured}` : STATUS[item.status]}</dd>
        {item.board && (
          <>
            <dt>Board</dt>
            <dd>{item.board}</dd>
          </>
        )}
        {item.note && notCaptured === undefined && (
          <>
            <dt>Note</dt>
            <dd>{item.note}</dd>
          </>
        )}
      </dl>
      {listed > 0 && (
        <>
          <h3>Problems</h3>
          <ul className="rv-problems">
            {problems.changed.map((shot) => (
              <ChangedLine key={shot.id} model={model} shot={shot} />
            ))}
            {missing.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </>
      )}
      {findings.length > 0 && (
        <div className="fd-list">
          <h3>Findings · {findings.length.toLocaleString()}</h3>
          {findings.map((f, i) => (
            <FindingDetails key={i} model={model} finding={f} />
          ))}
        </div>
      )}
      {listed + findings.length === 0 && (
        <p className="quiet">No problems recorded. Findings come only from scanned shots.</p>
      )}
    </section>
  );
}
