/* Compare: an earlier version and the one on screen, live side by side, with a rail of what
   changed. Choosing a change shows its screen and state and outlines the element in both. */
import { useEffect, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ListChoice } from '../../components/PanelChoice.js';
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { anchorKey } from '../../../frame/protocol.js';
import { changeItems, screenOf, stateOf, type ChangeItem } from './changes.js';
import { CompareFigure } from './CompareFigure.js';
import { useDesignFiles } from './data.js';
import { CompareButton } from './CompareButton.js';
import { liveModes, nextMode, shownMode, type LiveWay } from '../review/compare/modes.js';
import { useStageChrome, type StageChrome } from './useStageChrome.js';
import { DesignTop } from './DesignTop.js';
import { stateName, type ScreenDef } from './model.js';
import { useDesignChanges } from './reviewData.js';
import { useFit } from './useFit.js';
import { StageBar, WayTray } from './StageBar.js';
import { LiveOverlay } from './LiveOverlay.js';
import { useBoardZoom, type BoardZoom } from './useBoardZoom.js';
import { useLooks } from './useLooks.js';
import { carried, lookOf, screenPath, useQueryChange, wayOf } from './view.js';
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
    const way = params.get('way') ?? undefined;
    const next = { against, way, sel: selOf(item, to), ...at, ...(item.skin ? { skin: item.skin } : {}) };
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

/** One version's side of the page on view: the screen at the chosen state, else its first. */
function sideOf({ workspace, screen, against, changes, look }: PairProps, label: 'Before' | 'After') {
  const { design, answer } = workspace;
  const { before, selected, state, looks } = changes;
  const [at, id] = label === 'Before' ? [before ?? design, against] : [design, design.versionId];
  const of = at.screens.find((s) => s.id === screen.id);
  const same = of?.states.find((s) => s.id === state.id) ?? of?.states[0];
  return {
    id,
    name: `${label} · ${labelOfId(answer.versions, id)}`,
    design: at,
    look: of && same && { screen: of, state: same, profile: look.profile.id, skin: look.skin.id },
    anchor: selected?.anchor,
    combo: looks.combo,
    onLook: looks.report(label === 'Before' ? 'before' : 'after'),
  };
}

interface PairProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  against: string;
  changes: Changes;
  look: ReturnType<typeof lookOf>;
  way: LiveWay;
  fit: ReturnType<typeof useFit>;
  zoom: BoardZoom;
  chrome: StageChrome;
}

/** Side by side, or After alone; Before is then still drawn, for what differs to be measured. */
function Figures(props: PairProps) {
  const { screen, changes, look, way, fit, zoom } = props;
  const figure = (label: 'Before' | 'After') => {
    const { id, name, ...side } = sideOf(props, label);
    return (
      <CompareFigure
        key={`${screen.id} ${id}`}
        {...side}
        label={`${name} · ${screen.title} · ${stateName(changes.state.id)}`}
        note={label === 'After' ? foundBy(changes) : undefined}
        viewport={look.viewport}
        scale={zoom.scaleOf(fit)}
      />
    );
  };
  const alone = way === 'alone';
  return (
    <div className="dz-fit" ref={fit.ref}>
      <div className="dz-pair" style={{ gap: GAP }}>
        {!alone && figure('Before')}
        {figure('After')}
        {alone && (
          <div className="dz-unseen" aria-hidden="true" inert>
            {figure('Before')}
          </div>
        )}
      </div>
    </div>
  );
}

function Pair(props: PairProps) {
  const { workspace, screen, changes, look, way, zoom, chrome } = props;
  const overlaid = way === 'swipe' || way === 'diff';
  return (
    <main
      id="design-main"
      ref={zoom.rootRef}
      className={`rv-main dz-stage is-compare ${chrome.classOf(false, zoom.panned)}`}
    >
      <h1 className="sr-only">{`${workspace.answer.project.name}: compare ${screen.title}`}</h1>
      {changes.before && !overlaid && <Figures {...props} />}
      {changes.before && overlaid && (
        <LiveOverlay
          key={`${screen.id} ${way}`}
          way={way}
          before={sideOf(props, 'Before')}
          after={sideOf(props, 'After')}
          viewport={look.viewport}
          zoom={zoom}
          what={`${screen.title} · ${stateName(changes.state.id)}`}
          note={foundBy(changes)}
        />
      )}
    </main>
  );
}

/** The ways of comparing the two versions, and the one shown, which `b` steps. A state that one of
    them lacks cannot be laid over the other. */
function useWays(workspace: ReadyWorkspace, screen: ScreenDef, against: string, changes: Changes) {
  const [params, change] = useQueryChange();
  const { before, state } = changes;
  const label = labelOfId(workspace.answer.versions, against);
  const has = before?.screens.find((s) => s.id === screen.id)?.states.some((s) => s.id === state.id);
  const options = liveModes(
    {
      beside: `Before ${label} and After side by side`,
      alone: 'After only, the chosen change outlined',
      swipe: `Before ${label} on the left of the handle, After on its right`,
      diff: `what differs between Before ${label} and After, on black`,
    },
    before && !has ? `this state is not in ${label}` : '',
  );
  const way = shownMode(options, wayOf(params)) as LiveWay;
  const pick = (next: LiveWay) => change({ way: next === 'beside' ? undefined : next });
  useReviewKeys({ b: () => pick(nextMode(options, way) as LiveWay) });
  return { options, way, pick };
}

export function DesignCompare(props: { workspace: ReadyWorkspace; screen: ScreenDef; against: string }) {
  const { workspace, screen, against } = props;
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const look = lookOf(workspace.design, params, theme);
  const { viewport } = look;
  const changes = useChanges(workspace, screen, against);
  const { options, way, pick } = useWays(workspace, screen, against, changes);
  // Side by side, two pages share the width.
  const across = way === 'beside' ? 2 : 1;
  const fit = useFit(viewport.width * across + (across > 1 ? GAP * 2 : 0), viewport.height);
  const stop = () => change({ against: undefined, sel: undefined, way: undefined });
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
      <Pair {...{ workspace, screen, against, changes, look, way, fit, zoom, chrome }} />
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
      <StageBar
        workspace={workspace}
        chrome={chrome}
        size={{ current: viewport.id }}
        zoom={{ zoom, scale: zoom.shown }}
        playing={undefined}
        compare={
          <CompareButton
            workspace={workspace}
            on
            onStop={stop}
            ways={<WayTray {...{ options, way }} onPick={pick} />}
          />
        }
        play={{ mode: 'comment', onMode: () => undefined, off: COMPARING }}
      />
    </>
  );
}
