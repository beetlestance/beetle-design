/* Review's side panel: the theme of the screenshot, every screen with its states, and All or Needs
   you. The current screen is open; each other opens in one press. A row shows its mark and open
   comments. */
import { Icon } from '../../components/Icon.js';
import { usePopup } from '../../components/usePopup.js';
import { useSheet } from '../design/useSheet.js';
import type { Group, Unit } from '../sides/pairing.js';
import { markOf, STATUS_LABEL, type CaseReview, type Status } from './reviewState.js';

export interface PanelTheme {
  list: { id: string; label: string; has: boolean }[];
  current: string | undefined;
  onPick: (id: string) => void;
}

interface RowsProps {
  groups: Group[];
  current: string | undefined;
  reviewOf: (caseId: string) => CaseReview;
  onPick: (unit: Unit) => void;
}

const statusOfUnit = (reviewOf: RowsProps['reviewOf'], unit: Unit): Status =>
  unit.item ? reviewOf(unit.item.id).status : 'undecided';

const openOf = (reviewOf: RowsProps['reviewOf'], units: Unit[]) =>
  units.reduce((n, u) => n + (u.item ? reviewOf(u.item.id).open : 0), 0);

/** A screen's mark: its worst state's; approved only when every state is. */
function screenStatus(reviewOf: RowsProps['reviewOf'], units: Unit[]): Status {
  const all = units.map((u) => statusOfUnit(reviewOf, u));
  if (all.includes('changes')) return 'changes';
  if (all.includes('fixed')) return 'fixed';
  return all.length > 0 && all.every((s) => s === 'approved') ? 'approved' : 'undecided';
}

function Mark({ status }: { status: Status }) {
  return (
    <>
      <span className={`pn-mark is-${markOf(status)}`} aria-hidden="true" />
      <span className="sr-only">{`${STATUS_LABEL[status]}, `}</span>
    </>
  );
}

function Count({ n }: { n: number }) {
  if (n === 0) return null;
  return (
    <span className="pn-count">
      {n}
      <span className="sr-only"> open</span>
    </span>
  );
}

function StateLine({ unit, current, reviewOf, onPick }: Omit<RowsProps, 'groups'> & { unit: Unit }) {
  return (
    <li>
      <button type="button" className="dz-st" aria-current={unit.key === current} onClick={() => onPick(unit)}>
        <Mark status={statusOfUnit(reviewOf, unit)} />
        <span className="dz-stname">{unit.title}</span>
        {!unit.item && <span className="dz-fails">not implemented</span>}
        <Count n={openOf(reviewOf, [unit])} />
      </button>
    </li>
  );
}

function Screens(props: RowsProps) {
  const { groups, current, reviewOf, onPick } = props;
  return (
    <ul className="pn-screens">
      {groups.map((group) => {
        const open = group.units.some((u) => u.key === current);
        const [first] = group.units;
        return (
          <li key={group.id}>
            <h2>
              <button
                type="button"
                className="pn-screen"
                aria-expanded={open}
                onClick={() => !open && first && onPick(first)}
              >
                <span className="pn-chev" aria-hidden="true">
                  <Icon name="next" />
                </span>
                <span className="dz-stname">{group.title}</span>
                {!open && <Mark status={screenStatus(reviewOf, group.units)} />}
                {!open && <Count n={openOf(reviewOf, group.units)} />}
              </button>
            </h2>
            {open && (
              <ul>
                {group.units.map((unit) => (
                  <StateLine key={unit.key} {...{ unit, current, reviewOf, onPick }} />
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The states that wait for the reviewer: open comments, or fixed ones to check. */
const waitingIn = ({ groups, reviewOf }: Pick<RowsProps, 'groups' | 'reviewOf'>): Unit[] =>
  groups.flatMap((g) => g.units).filter((u) => ['changes', 'fixed'].includes(statusOfUnit(reviewOf, u)));

const whyOf = ({ open, fixed }: CaseReview) =>
  [open > 0 && `${open} open ${open === 1 ? 'comment' : 'comments'}`, fixed > 0 && `${fixed} fixed`]
    .filter(Boolean)
    .join(' · ');

function Waiting(props: RowsProps) {
  const { current, reviewOf, onPick } = props;
  const units = waitingIn(props);
  if (units.length === 0) return <p className="pn-none">Nothing needs you.</p>;
  return (
    <ul aria-label="Needs you">
      {units.map((unit) => (
        <li key={unit.key}>
          <button type="button" className="dz-st pn-q" aria-current={unit.key === current} onClick={() => onPick(unit)}>
            <Mark status={statusOfUnit(reviewOf, unit)} />
            <span>
              <span className="dz-stname">{unit.name}</span>
              <span className="pn-why">{unit.item && whyOf(reviewOf(unit.item.id))}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ThemeMenu({ theme }: { theme: PanelTheme }) {
  const popup = usePopup();
  const now = theme.list.find((t) => t.id === theme.current);
  return (
    <span className="pn-menuwrap">
      <button
        ref={popup.button}
        type="button"
        className="pn-menu"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        disabled={!now}
        onClick={() => popup.setOpen(!popup.open)}
      >
        <span>Theme</span>
        <b>{now?.label ?? '–'}</b>
        <Icon name="down" />
      </button>
      {popup.open && (
        <div
          ref={popup.menu}
          className="dz-pop is-screens pn-pop"
          role="menu"
          tabIndex={-1}
          aria-label="Theme"
          onKeyDown={popup.onKeyDown}
        >
          {theme.list.map((t) => (
            <button
              key={t.id}
              type="button"
              role="menuitemradio"
              aria-checked={t.id === theme.current}
              disabled={!t.has}
              onClick={() => {
                popup.close();
                theme.onPick(t.id);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

export function ScreenPanel(
  props: RowsProps & {
    theme: PanelTheme;
    needs: boolean;
    onNeeds: (needs: boolean) => void;
    /** Open comments on screens the revision no longer has. */
    gone?: number;
    goneOpen?: boolean;
    onGone?: () => void;
    onExport?: () => void;
    /** The narrow layout's sheet. */
    open: boolean;
    onClose: () => void;
  },
) {
  const { theme, needs, onNeeds, gone = 0, goneOpen, onGone, onExport, open, onClose, ...rows } = props;
  const sheet = useSheet(open, onClose);
  const pick = (unit: Unit) => {
    rows.onPick(unit);
    onClose();
  };
  const n = waitingIn(rows).length + gone;
  return (
    <aside ref={sheet} className={`dz-rail pn-side${open ? ' is-open' : ''}`} aria-label="Screens">
      <div className="pn-menus">
        <ThemeMenu theme={theme} />
        <button type="button" className="btn ghost dz-close" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="pn-chips" role="group" aria-label="Show">
        <button type="button" className="dz-chip" aria-pressed={!needs} onClick={() => onNeeds(false)}>
          All
        </button>
        <button type="button" className="dz-chip" aria-pressed={needs} onClick={() => onNeeds(true)}>
          Needs you {n > 0 && <span>{n}</span>}
        </button>
      </div>
      {needs ? <Waiting {...rows} onPick={pick} /> : <Screens {...rows} onPick={pick} />}
      {gone > 0 && (
        <button type="button" className="dz-gone" aria-expanded={goneOpen} onClick={onGone}>
          <span className="cm-dot" aria-hidden="true" />
          {gone === 1 ? '1 comment on a screen that is gone' : `${gone} comments on screens that are gone`}
        </button>
      )}
      {onExport && (
        <button type="button" className="btn ghost pn-export" onClick={onExport}>
          Export comments
        </button>
      )}
    </aside>
  );
}
