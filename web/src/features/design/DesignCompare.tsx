/* Compare: an earlier version and the one on screen, live side by side, with a rail of what
   changed. Choosing a change shows its screen and state and outlines the element in both. */
import { PanelButton } from '../../components/DockParts.js';
import { Modes } from '../../components/Modes.js';
import { useEffect, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ListChoice } from '../../components/PanelChoice.js';
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { anchorKey } from '../../../frame/protocol.js';
import { changeItems, screenOf, stateOf, type ChangeItem } from './changes.js';
import { CompareFigure } from './CompareFigure.js';
import { useDesignFiles } from './data.js';
import { DesignDock } from './DesignDock.js';
import { CompareButton } from './CompareButton.js';
import { SizeChoices } from './DesignControls.js';
import { FocusAndPin, Surrounds } from '../review/Dock.js';
import { useStageChrome, type StageChrome } from './useStageChrome.js';
import { DesignTop } from './DesignTop.js';
import { stateName, type Design, type ScreenDef } from './model.js';
import { useDesignChanges } from './reviewData.js';
import { useFit } from './useFit.js';
import { SizeGroup } from './SizeGroup.js';
import { useBoardZoom, type BoardZoom } from './useBoardZoom.js';
import { useLooks } from './useLooks.js';
import { carried, lookOf, screenPath, useQueryChange } from './view.js';
import { labelOfId } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

const GAP = 16;

/** Two versions side by side are only looked at. */
const COMPARING = {
  comment: { name: 'Comment: not in Compare', why: 'Stop comparing to comment' },
  inspect: { name: 'Inspect: not in Compare', why: 'Stop comparing to inspect' },
  play: { name: 'Play: not in Compare', why: 'Stop comparing to play' },
};

/** The earlier version and what differs from it. */
function useCompared(workspace: ReadyWorkspace, against: string) {
  const { project, design } = workspace;
  const files = useDesignFiles(project, against);
  const parsed = files.data?.version.id === against ? files.data.parsed : undefined;
  const before = parsed?.ok ? parsed.design : undefined;
  const answer = useDesignChanges(project, design.versionId, against);
  const items = before && answer.data ? changeItems(answer.data, before, design) : undefined;
  return { before, items, failed: files.isError || answer.isError || parsed?.ok === false };
}

/** The changes, the one chosen (`sel` in the link) and how to choose another. */
function useChanges(workspace: ReadyWorkspace, screen: ScreenDef, against: string) {
  const [params] = useQueryChange();
  const { skin, viewport, profile } = lookOf(workspace.design, params, useTheme());
  const navigate = useNavigate();
  const { project, design } = workspace;
  const compared = useCompared(workspace, against);
  const files = compared.items;
  const sel = params.get('sel') ?? '0';
  const inFiles = files?.[Number(sel)];
  const state = stateOf(inFiles, design, screen, params.get('state'));
  const looks = useLooks([screen.id, state.id, skin.id, viewport.id, profile.id, design.versionId, against].join());
  const items = files && [...files, ...(looks.items ?? [])];
  const index = items?.findIndex((item, i) => selOf(item, i) === sel) ?? -1;
  const select = (to: number) => {
    const item = items?.[to];
    if (!item) return;
    const on = screenOf(item, design, screen);
    // What looks different belongs to the state on view; a change in the files brings its own.
    const at = item.kind === 'Looks' ? { state: state.id } : {};
    const next = { against, sel: selOf(item, to), ...at, ...(item.skin ? { skin: item.skin } : {}) };
    void navigate(screenPath(project, on.id) + carried(params, next), { replace: true });
  };
  // One that no longer looks different, or is not measured yet, stands between the two lists.
  const step = (by: 1 | -1) => {
    if (index >= 0) return select(index + by);
    if (files) select(by > 0 ? files.length : files.length - 1);
  };
  const combo = `${screen.title} · ${stateName(state.id)}, ${skin.label} · ${viewport.label} ${viewport.width}`;
  return { ...compared, files, looks, combo, state, index, selected: items?.[index], select, step };
}

/** A change in the files is chosen by its number, what looks different by its element: which
    elements do depends on the skin and the viewport. */
const selOf = (item: ChangeItem, index: number) =>
  item.kind === 'Looks' && item.anchor ? anchorKey(item.anchor) : String(index);

type Changes = ReturnType<typeof useChanges>;

function Item({ item, current, onPick }: { item: ChangeItem; current: boolean; onPick: () => void }) {
  const line = useRef<HTMLLIElement>(null);
  // The keys may choose one that the rail has scrolled away.
  useEffect(() => {
    if (current) line.current?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  return (
    <li ref={line}>
      <button type="button" className="dz-ch" aria-current={current} onClick={onPick}>
        {item.kind !== 'Looks' && <span className="dz-chkind">{item.kind}</span>}
        <span className={item.kind === 'Looks' ? 'dz-chtitle is-looks' : 'dz-chtitle'}>{item.title}</span>
        <span className="dz-chdetail">{item.detail}</span>
        {item.file && <span className="dz-chfile">{item.file}</span>}
      </button>
    </li>
  );
}

function saidOf({ items, failed }: Changes['looks']): string {
  if (!items) return failed ? 'One of the pages cannot be drawn.' : 'Measuring both pages';
  return items.length > 0 ? `${items.length} looking different` : 'Nothing looks different here.';
}

/** What the two pages on view show differently, whatever changed it. */
function LooksList({ changes }: { changes: Changes }) {
  const { looks, files, combo, index, select } = changes;
  const from = files?.length ?? 0;
  const { items = [] } = looks;
  const said = saidOf(looks);
  return (
    <section aria-label="Looks different">
      <h2>{looks.items ? `Looks different · ${items.length}` : 'Looks different'}</h2>
      <p>{combo}</p>
      <p role="status" className={items.length > 0 ? 'sr-only' : undefined}>
        {said}
      </p>
      <ul>
        {items.map((item, i) => (
          <Item key={selOf(item, i)} item={item} current={from + i === index} onPick={() => select(from + i)} />
        ))}
      </ul>
    </section>
  );
}

/** The changes beside the pages. */
function Rail(props: { changes: Changes; select: ReactNode }) {
  const { changes, select: theme } = props;
  const { files, before, index, failed, select } = changes;
  return (
    <aside className="dz-rail dz-changes" aria-label="Changes">
      {theme}
      <section aria-label="Changed in the files">
        <h2>{files ? `Changed in the files · ${files.length}` : 'Changed in the files'}</h2>
        {!files && <p role="status">{failed ? 'The changes could not be read.' : 'Comparing'}</p>}
        {files?.length === 0 && <p>Nothing differs.</p>}
        <ul>
          {files?.map((item, i) => (
            <Item key={`${item.file} ${item.title}`} item={item} current={i === index} onPick={() => select(i)} />
          ))}
        </ul>
      </section>
      {before && <LooksList changes={changes} />}
    </aside>
  );
}

/** At the end of After's caption, once both pages are measured. */
function foundBy({ looks, files }: Changes): string | undefined {
  const n = looks.items?.length;
  if (n === undefined) return undefined;
  if (n > 0) return `Changed · ${n} ${n === 1 ? 'region' : 'regions'}`;
  return files?.length === 0 ? 'Unchanged' : 'No visible difference';
}

function Pair(props: {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  against: string;
  changes: Changes;
  look: ReturnType<typeof lookOf>;
  fit: ReturnType<typeof useFit>;
  zoom: BoardZoom;
  chrome: StageChrome;
}) {
  const { workspace, screen, against, changes, look, fit, zoom, chrome } = props;
  const { design, answer } = workspace;
  const { before, selected, state, looks } = changes;
  const side = (label: 'Before' | 'After', at: Design, id: string) => {
    const of = at.screens.find((s) => s.id === screen.id);
    const same = of?.states.find((s) => s.id === state.id) ?? of?.states[0];
    return (
      <CompareFigure
        key={`${screen.id} ${id}`}
        label={`${label} · ${labelOfId(answer.versions, id)} · ${screen.title} · ${stateName(state.id)}`}
        note={label === 'After' ? foundBy(changes) : undefined}
        design={at}
        look={of && same && { screen: of, state: same, profile: look.profile.id, skin: look.skin.id }}
        viewport={look.viewport}
        scale={zoom.scaleOf(fit)}
        anchor={selected?.anchor}
        combo={looks.combo}
        onLook={looks.report(label === 'Before' ? 'before' : 'after')}
      />
    );
  };
  return (
    <main
      id="design-main"
      ref={zoom.rootRef}
      className={`rv-main dz-stage is-compare ${chrome.classOf(false, zoom.panned)}`}
    >
      <h1 className="sr-only">{`${answer.project.name}: compare ${screen.title}`}</h1>
      <div className="dz-fit" ref={fit.ref}>
        <div className="dz-pair" style={{ gap: GAP }}>
          {before && side('Before', before, against)}
          {before && side('After', design, design.versionId)}
        </div>
      </div>
    </main>
  );
}

function CompareDock(props: {
  workspace: ReadyWorkspace;
  onStop: () => void;
  viewport: string;
  zoom: BoardZoom;
  scale: number;
  chrome: StageChrome;
}) {
  const { workspace, onStop, viewport, zoom, scale, chrome } = props;
  const { prefs, setPrefs } = chrome;
  return (
    <>
      <DesignDock
        away={chrome.away}
        onWake={chrome.wake}
        groups={{
          panel: <PanelButton shown={chrome.shown} onToggle={chrome.togglePanel} />,
          size: <SizeChoices workspace={workspace} current={viewport} />,
          zoom: <SizeGroup zoom={zoom} scale={scale} />,
          surround: <Surrounds value={prefs.surround} onPick={(surround) => setPrefs({ surround })} />,
          view: (
            <FocusAndPin
              pinned={prefs.dock === 'pinned'}
              focused={chrome.focus}
              onFocus={() => chrome.setFocus(!chrome.focus)}
              onPrefs={setPrefs}
            />
          ),
          compare: <CompareButton workspace={workspace} on onStop={onStop} />,
          play: <Modes mode="comment" onMode={() => undefined} off={COMPARING} />,
        }}
      />
    </>
  );
}

export function DesignCompare(props: { workspace: ReadyWorkspace; screen: ScreenDef; against: string }) {
  const { workspace, screen, against } = props;
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const look = lookOf(workspace.design, params, theme);
  const { viewport } = look;
  const changes = useChanges(workspace, screen, against);
  // Two pages share the width.
  const fit = useFit(viewport.width * 2 + GAP * 2, viewport.height);
  const stop = () => change({ against: undefined, sel: undefined });
  const zoom = useBoardZoom(`${screen.id}/${viewport.id}`);
  const chrome = useStageChrome();
  useReviewKeys({
    ...zoom.keys,
    j: () => changes.step(1),
    k: () => changes.step(-1),
    Escape: stop,
  });
  const { versions } = workspace.answer;
  return (
    <>
      <DesignTop
        workspace={workspace}
        view="review"
        screen={screen.id}
        at={{ key: `${screen.id}/${changes.state.id}` }}
        versionText={`${labelOfId(versions, against)} → ${labelOfId(versions, workspace.design.versionId)}`}
      />
      <Pair
        workspace={workspace}
        screen={screen}
        against={against}
        changes={changes}
        look={look}
        fit={fit}
        zoom={zoom}
        chrome={chrome}
      />
      {chrome.shown && (
        <Rail
          changes={changes}
          select={
            workspace.design.file.skins.length > 1 && (
              <ListChoice
                label="Theme"
                icon="skins"
                value={look.skin.id}
                choices={workspace.design.file.skins}
                onPick={(skin) => change({ skin })}
              />
            )
          }
        />
      )}
      <CompareDock {...{ workspace, zoom, chrome }} onStop={stop} viewport={viewport.id} scale={zoom.scaleOf(fit)} />
    </>
  );
}
