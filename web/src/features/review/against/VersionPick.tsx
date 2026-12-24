/* The design's version in Compare with design: the one approved for this screen unless another is
   picked. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { useQueryChange } from '../../design/view.js';
import { authorName, pickerRows, type VersionRow } from '../../design/versions.js';
import { when } from '../../home/when.js';
import { PopPick } from './PopPick.js';
import type { Against, DesignSide } from './useAgainst.js';

type Decision = DesignReviewResponse['decisions'][number];

const STATUS = { approved: ['is-ok', 'approved'], changes: ['is-fail', 'changes requested'] } as const;

function badgeOf(row: VersionRow, decision: Decision | undefined): readonly [tone: string, text: string] {
  if (decision) return STATUS[decision.decision];
  return row.draft ? ['is-warn', 'draft'] : ['', 'named'];
}

/** Why this version is shown unless another is picked. */
function noteOf({ built, newer }: Against): string {
  if (!built) return 'The newest approved version is used unless you pick another.';
  const since = newer ? ` ${newer} has been approved since.` : '';
  return `These screenshots were built from ${built.name}, as their upload says.${since}`;
}

export function VersionPick({ against, side }: { against: Against; side: DesignSide }) {
  const { answer, review, usual, screen } = against;
  const [, change] = useQueryChange();
  if (!answer) return null;
  const people = { ...answer.people, ...review?.people };
  const decided = review?.decisions.find((d) => d.screen === screen);
  return (
    <PopPick
      name={`Design version ${side.label}`}
      menu="Compare with design version"
      width={380}
      label={
        <>
          <span className="dz-dot" aria-hidden="true" />
          {side.label}
        </>
      }
    >
      {(close) => (
        <>
          {pickerRows(answer).map((row) => {
            const { version } = row;
            const decision = decided?.version === version.id ? decided : undefined;
            const [tone, text] = badgeOf(row, decision);
            const by = decision
              ? `${decision.decision === 'approved' ? 'Approved' : 'Changes requested'} by ${authorName(decision.decidedBy, people)}`
              : authorName(version.by, people);
            return (
              <button
                key={version.id}
                type="button"
                role="menuitemradio"
                aria-checked={version.id === side.version.id}
                className="dz-vrow"
                onClick={() => {
                  close();
                  change({ version: version.id === usual?.id ? undefined : version.id });
                }}
              >
                <span className="dz-vhead">
                  <b>{row.label}</b>
                  <span className={`dz-badge ${tone}`}>{text}</span>
                </span>
                {version.message && <span className="dz-vmsg">{version.message}</span>}
                <span className="dz-vmeta">
                  {by} · {when.format(new Date(decision?.decidedAt ?? version.createdAt))}
                </span>
              </button>
            );
          })}
          <p className="sd-menu-note">{noteOf(against)}</p>
        </>
      )}
    </PopPick>
  );
}
