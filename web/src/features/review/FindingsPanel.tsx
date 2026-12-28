/* The Findings tab of Review's panel (`h`): the case's facts, what is wrong with it, and what the
   uploaded scans found, each outlined on its screenshot when chosen. */
import { SidePanel } from '../../components/SidePanel.js';
import { shift } from '../../components/motion.js';
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { tip } from '../../components/HoverLabel.js';
import { StatusDot, type Tone } from '../../components/StatusDot.js';
import { PanelTabs } from '../design/PanelTabs.js';
import { useRunRegions } from './EvidenceStage.js';
import { FindingDetails } from './FindingDetails.js';
import type { Case, Problems, ReviewModel, Shot } from './model.js';
import { labelOf } from './selection.js';
import { Message } from '../../components/Message.js';
import type { ReactNode } from 'react';
import type { WholeScreen } from './useScreenScope.js';

const STATUS: Record<Case['status'], string> = {
  captured: 'Captured',
  'known-issue': 'Known issue',
  'not-written': 'Not written',
  unlisted: 'Not in the case list',
};

/** One problem of the case: a dot, what is wrong, and under it what else is known. */
function Problem({ tone, title, about }: { tone: Tone; title: string; about?: string | undefined }) {
  return (
    <li className="find">
      <StatusDot tone={tone} />
      <span>
        <b>{title}</b>
        {about && <span>{about}</span>}
      </span>
    </li>
  );
}

/** A missing shot: "Missing in Dark Desktop", and "Light has it" where a skin has it. */
function Missing({ model, m }: { model: ReviewModel; m: Problems['missing'][number] }) {
  const where = `${labelOf(model.skins, m.skin)} ${labelOf(model.viewports, m.viewport)}`;
  const about = m.has ? `${labelOf(model.skins, m.has)} has it` : undefined;
  return <Problem tone="warn" title={`Missing in ${where}`} about={about} />;
}

/** "The comparison failed in Dark Desktop", "2 regions differ from the baseline." */
function ChangedLine({ model, shot }: { model: ReviewModel; shot: Shot }) {
  const regions = useRunRegions(model, shot, model.evidence(shot)?.actual).data;
  const where = [labelOf(model.skins, shot.skin), labelOf(model.viewports, shot.viewport), shot.variant];
  const n = regions?.outcome === 'compared' && !regions.mostDiffers ? regions.regions.length : undefined;
  const differ = regions?.mostDiffers
    ? 'Most of the image differs from the baseline.'
    : n
      ? `${n} region${n === 1 ? '' : 's'} differ${n === 1 ? 's' : ''} from the baseline.`
      : undefined;
  return <Problem tone="fail" title={`The comparison failed in ${where.filter(Boolean).join(' ')}`} about={differ} />;
}

function Facts({ model, item }: { model: ReviewModel; item: Case }) {
  const { notCaptured } = model.problemsOf(item.id);
  return (
    <dl className="pn-facts">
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
  );
}

function Failed({ model, item }: { model: ReviewModel; item: Case }) {
  const { changed, missing } = model.problemsOf(item.id);
  if (changed.length + missing.length === 0) return null;
  return (
    <ul className="finds">
      {changed.map((shot) => (
        <ChangedLine key={shot.id} model={model} shot={shot} />
      ))}
      {missing.map((m) => (
        <Missing key={`${m.skin} ${m.viewport}`} model={model} m={m} />
      ))}
    </ul>
  );
}

interface Chosen {
  /** The finding the link names. */
  selected: string | undefined;
  onShow: (shot: Shot, key: string) => void;
}

/** What an empty list means: nothing found, or never looked for. */
function scansSaid(model: ReviewModel, item: Case): string | undefined {
  const shots = model.shotsOf(item.id);
  const open = shots.filter((s) => !model.scanned(s.id)).length;
  if (shots.length === 0) return 'There is no screenshot here.';
  if (open === shots.length) return 'No screenshot here was scanned, so it may still have problems.';
  if (open > 0) return `${open} of ${shots.length} screenshots were not scanned.`;
  return model.problemsOf(item.id).findings.length > 0 ? undefined : 'The scans found nothing.';
}

/** Said in the middle of what is left where nothing is listed, else as a line under the list. `among`:
    under a state's heading, with other states listed. */
function Scans({ model, item, among }: { model: ReviewModel; item: Case; among?: boolean }) {
  const said = scansSaid(model, item);
  if (said === undefined) return null;
  const { findings, changed, missing } = model.problemsOf(item.id);
  if (among || findings.length + changed.length + missing.length > 0) return <p className="pn-where">{said}</p>;
  return (
    <Message small>
      <p>{said}</p>
    </Message>
  );
}

function Found({ model, item, selected, onShow }: { model: ReviewModel; item: Case } & Chosen) {
  const { findings } = model.problemsOf(item.id);
  return (
    <div className="fd-list">
      {findings.map((f) => {
        const key = model.findingKey(f);
        const shot = model.shotById(f.shot);
        return (
          <FindingDetails
            key={`${f.shot} ${key}`}
            model={model}
            finding={f}
            current={key === selected}
            onShow={shot && (() => onShow(shot, key))}
          />
        );
      })}
    </div>
  );
}

function FindingsHead(props: { comments: number; findings: number; onComments: () => void; onClose: () => void }) {
  const { comments, findings, onComments, onClose } = props;
  return (
    <div className="thread-head">
      <PanelTabs tab="findings" comments={comments} findings={findings} onTab={onComments} />
      <button
        type="button"
        className="icon-btn panel-x"
        aria-label="Close the panel"
        onClick={() => shift(onClose)}
        {...tip('Close the panel (h or Escape)')}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

export function FindingsPanel(
  props: {
    model: ReviewModel;
    item: Case;
    /** "Inbox · default". */
    title: string;
    comments: number;
    onComments: () => void;
    onClose: () => void;
    scope: ReactNode;
  } & Chosen,
) {
  const { model, item, title, comments, onComments, onClose, scope } = props;
  const findings = model.problemsOf(item.id).findings.length;
  return (
    <SidePanel className="rv-comments dz-checks" aria-label={`Findings of ${item.title}`}>
      <FindingsHead {...{ comments, findings, onComments, onClose }} />
      {scope}
      <div className="pn-case">
        <h2>{title}</h2>
      </div>
      <Facts model={model} item={item} />
      <Failed model={model} item={item} />
      <Found {...props} />
      <Scans model={model} item={item} />
      <ApproveFoot />
    </SidePanel>
  );
}

/** The Findings tab about the whole screen: what is wrong on every state that has a screenshot. */
export function ScreenFindingsPanel(
  props: {
    model: ReviewModel;
    whole: WholeScreen;
    comments: number;
    onComments: () => void;
    onClose: () => void;
    scope: ReactNode;
  } & Chosen,
) {
  const { model, whole, comments, onComments, onClose, scope, selected, onShow } = props;
  return (
    <SidePanel className="rv-comments dz-checks" aria-label={`Findings of ${whole.title}`}>
      <FindingsHead {...{ comments, onComments, onClose }} findings={whole.counts.findings} />
      {scope}
      <div className="pn-case">
        <h2>{whole.title}</h2>
      </div>
      {whole.states.map(
        ({ title, item }) =>
          item && (
            <section key={item.id} className="dz-findgroup">
              <h3>
                {title} <span>{model.problemsOf(item.id).findings.length}</span>
              </h3>
              <Failed model={model} item={item} />
              <Found {...{ model, item, selected, onShow }} />
              <Scans model={model} item={item} among />
            </section>
          ),
      )}
      <ApproveFoot />
    </SidePanel>
  );
}
