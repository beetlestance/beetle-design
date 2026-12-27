/* The design's version in Compare with design: the one approved for this state unless another is
   picked. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { decisionFor } from '../../design/decision.js';
import { useQueryChange } from '../../design/view.js';
import { authorName, pickerRows, type VersionRow } from '../../design/versions.js';
import { when } from '../../home/when.js';
import { Icon } from '../../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../../components/Menu.js';
import { useSides } from '../../sides/context.js';
import type { ReviewModel } from '../model.js';
import type { Selection } from '../useSelection.js';
import { useAgainst, type Against, type DesignSide } from './useAgainst.js';

type Decision = DesignReviewResponse['decisions'][number];

const STATUS = { approved: 'approved', changes: 'changes requested' } as const;

/** A decision or a draft is said with the name; a version with neither is just "named". */
function nameOf(row: VersionRow, decision: Decision | undefined): { name: string; status?: string } {
  const word = decision ? STATUS[decision.decision] : row.draft && 'draft';
  return word ? { name: `${row.label} · ${word}` } : { name: row.label, status: 'named' };
}

/** Why this version is shown unless another is picked. */
function noteOf({ built, newer }: Against): string {
  if (!built) return 'The newest approved version is used unless you pick another.';
  const since = newer ? ` ${newer} has been approved since.` : '';
  return `These screenshots were built from ${built.name}, as their upload says.${since}`;
}

function useEntries({ answer, review, ref, usual }: Against, side: DesignSide): MenuEntry[] {
  const [, change] = useQueryChange();
  if (!answer) return [];
  const people = { ...answer.people, ...review?.people };
  const [screen = '', state = ''] = ref?.split('/') ?? [];
  const decided = decisionFor(review?.decisions, screen, state);
  return pickerRows(answer).map((row) => {
    const { version } = row;
    const decision = decided?.version === version.id ? decided : undefined;
    const by = decision
      ? `${decision.decision === 'approved' ? 'Approved' : 'Changes requested'} by ${authorName(decision.decidedBy, people)}`
      : authorName(version.by, people);
    const at = when.format(new Date(decision?.decidedAt ?? version.createdAt));
    return {
      id: version.id,
      ...nameOf(row, decision),
      hint: [version.message, `${by} · ${at}`].filter(Boolean).join('. '),
      checked: version.id === side.version.id,
      onPick: () => change({ version: version.id === usual?.id ? undefined : version.id }),
    };
  });
}

export function VersionPick(props: { against: Against; side: DesignSide; inPath?: boolean }) {
  const { against, side, inPath = false } = props;
  const label = inPath ? `design ${side.label}` : side.label;
  const entries = useEntries(against, side);
  if (!against.answer) return null;
  return (
    <span className="dz-pickwrap">
      <MenuButton
        className="dz-pick"
        aria-label={inPath ? `vs ${label}: compare with design version` : `Design version ${label}`}
        hover={noteOf(against)}
        menu={{ heading: 'Compare with design version', entries }}
      >
        {!inPath && <span className="dz-dot" aria-hidden="true" />}
        {label}
        <Icon name="down" />
      </MenuButton>
    </span>
  );
}

/** While comparing with the design: "vs" and the design's version, after the version in the path. */
export function DesignVersionInPath({ model, sel }: { model: ReviewModel; sel: Selection }) {
  const against = useAgainst(useSides(), model, sel);
  if (!against.side) return null;
  return (
    <>
      <span className="cmp-vs" aria-hidden="true">
        vs
      </span>
      <VersionPick against={against} side={against.side} inPath />
    </>
  );
}
