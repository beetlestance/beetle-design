/* Checks' left panel: every screen with a problem, worst first, with its count; the clean ones are
   folded into one line. */
import { useState } from 'react';
import { Icon } from '../../components/Icon.js';
import { counted, rankScreens, SEVERITY_NAMES, type Problem, type RankedScreen, type ScreenRef } from './problems.js';

function Row({ screen, current, onPick }: { screen: RankedScreen; current: boolean; onPick: () => void }) {
  return (
    <li>
      <button type="button" className="dz-st st-row" aria-current={current} onClick={onPick}>
        {screen.worst && (
          <>
            <span className={`ck-sev is-${screen.worst}`} aria-hidden="true" />
            <span className="sr-only">{`${SEVERITY_NAMES[screen.worst]}: `}</span>
          </>
        )}
        <span className="dz-stname">{screen.title}</span>
        {screen.note && <span className="dz-fails">{screen.note}</span>}
        {screen.count > 0 && (
          <span className="ck-count">
            {screen.count}
            <span className="sr-only">{screen.count === 1 ? ' problem' : ' problems'}</span>
          </span>
        )}
      </button>
    </li>
  );
}

export function ScreenRail(props: {
  screens: ScreenRef[];
  problems: Problem[];
  chosen: string | undefined;
  pending?: boolean | undefined;
  onPick: (screen: string | undefined) => void;
}) {
  const { screens, problems, chosen, pending, onPick } = props;
  const [open, setOpen] = useState(false);
  const { ranked, clean } = rankScreens(screens, problems);
  const row = (screen: RankedScreen) => (
    <Row key={screen.id} screen={screen} current={screen.id === chosen} onPick={() => onPick(screen.id)} />
  );
  // A chosen clean screen is said even while the clean ones are folded.
  const folded = open ? clean : clean.filter((s) => s.id === chosen);
  return (
    <aside className="dz-rail st-tree ck-rail" aria-label="Screens">
      <ul>
        <li>
          <button type="button" className="dz-st st-row" aria-current={!chosen} onClick={() => onPick(undefined)}>
            <span className="dz-stname">All screens</span>
            <span className="ck-count">{problems.length}</span>
          </button>
        </li>
        {ranked.map(row)}
      </ul>
      {clean.length > 0 && (
        <>
          <button type="button" className="dz-gone st-row ck-clean" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="st-chev">
              <Icon name="next" />
            </span>
            {`${counted(clean.length, 'screen')} with nothing found${pending ? ' so far' : ''}`}
          </button>
          {folded.length > 0 && <ul>{folded.map(row)}</ul>}
        </>
      )}
    </aside>
  );
}
