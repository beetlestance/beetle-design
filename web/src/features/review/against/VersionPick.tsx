/* The design's version in Compare with design: the one approved for this state unless another is
   picked. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { decisionFor } from '../../design/decision.js';
import { useQueryChange } from '../../design/view.js';
import { authorName, pickerRows, type VersionRow } from '../../design/versions.js';
import { when } from '../../home/when.js';
import { Icon } from '../../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../../components/Menu.js';
import type { Against, DesignSide } from './useAgainst.js';

type Decision = DesignReviewResponse['decisions'][number];

const STATUS = { approved: 'approved', changes: 'changes requested' } as const;

function statusOf(row: VersionRow, decision: Decision | undefined): string {
  if (decision) return STATUS[decision.decision];
  return row.draft ? 'draft' : 'named';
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
      name: row.label,
      status: statusOf(row, decision),
      hint: [version.message, `${by} · ${at}`].filter(Boolean).join('. '),
      checked: version.id === side.version.id,
      onPick: () => change({ version: version.id === usual?.id ? undefined : version.id }),
    };
  });
}

export function VersionPick({ against, side }: { against: Against; side: DesignSide }) {
  const entries = useEntries(against, side);
  if (!against.answer) return null;
  return (
    <span className="dz-pickwrap">
      <MenuButton
        className="dz-pick"
        aria-label={`Design version ${side.label}`}
        hover={noteOf(against)}
        menu={{ heading: 'Compare with design version', entries }}
      >
        <span className="dz-dot" aria-hidden="true" />
        {side.label}
        <Icon name="down" />
      </MenuButton>
    </span>
  );
}
