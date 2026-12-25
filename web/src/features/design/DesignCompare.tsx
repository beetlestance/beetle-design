/* Compare: an earlier version and the one on screen, live side by side, with a rail of what
   changed. Choosing a change shows its screen and state and outlines the element in both. */
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Segment } from '../../components/Segment.js';
import { bySize } from '../../components/ViewDock.js';
import { viewportIcon } from '../../components/Icon.js';
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { anchorKey } from '../../../frame/protocol.js';
import { changeItems, screenOf, stateOf, type ChangeItem } from './changes.js';
import { CompareFigure } from './CompareFigure.js';
import { useDesignFiles } from './data.js';
import { DesignDock } from './DesignDock.js';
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

function Rail({ changes }: { changes: Changes }) {
  const { files, before, index, select, failed } = changes;
  return (
    <aside className="dz-rail dz-changes" aria-label="Changes">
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

function Pair(props: {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  against: string;
  changes: Changes;
  look: ReturnType<typeof lookOf>;
  fit: ReturnType<typeof useFit>;
  zoom: BoardZoom;
}) {
  const { workspace, screen, against, changes, look, fit, zoom } = props;
  const { design, answer } = workspace;
  const { before, selected, state, looks } = changes;
  const side = (label: 'Before' | 'After', at: Design, id: string) => {
    const of = at.screens.find((s) => s.id === screen.id);
    const same = of?.states.find((s) => s.id === state.id) ?? of?.states[0];
    const version = answer.versions.find((v) => v.id === id);
    return (
      <CompareFigure
        key={`${screen.id} ${id}`}
        label={`${label} · ${labelOfId(answer.versions, id)} · ${screen.title} · ${stateName(state.id)}`}
        note={version?.message ?? undefined}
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
      className={zoom.panned ? 'rv-main dz-stage is-compare is-panned' : 'rv-main dz-stage is-compare'}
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
  file: Design['file'];
  look: ReturnType<typeof lookOf>;
  change: ReturnType<typeof useQueryChange>[1];
  zoom: BoardZoom;
  scale: number;
}) {
  const { file, look, change, zoom, scale } = props;
  const { viewport, skin } = look;
  return (
    <DesignDock
      groups={{
        look: (
          <Segment
            label="Skin"
            tray
            choices={file.skins.map((s) => ({
              key: s.id,
              label: s.label,
              title: `${s.label} skin`,
              pressed: s.id === skin.id,
              onPick: () => change({ skin: s.id }),
            }))}
          />
        ),
        size: (
          <>
            <Segment
              label="Viewport"
              tray
              choices={bySize(file.viewports).map((v) => ({
                key: v.id,
                label: v.label,
                icon: viewportIcon(v.width),
                title: `${v.label}: ${v.width} px`,
                pressed: v.id === viewport.id,
                onPick: () => change({ vp: v.id }),
              }))}
            />
            <span className="dz-dim">{viewport.width} px</span>
          </>
        ),
        zoom: <SizeGroup zoom={zoom} scale={scale} />,
      }}
    />
  );
}

export function DesignCompare(props: { workspace: ReadyWorkspace; screen: ScreenDef; against: string }) {
  const { workspace, screen, against } = props;
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const look = lookOf(workspace.design, params, theme);
  const { viewport } = look;
  const changes = useChanges(workspace, screen, against);
  // Two pages share the width; a narrow window stacks them.
  const narrow = window.matchMedia('(max-width: 760px)').matches;
  const fit = useFit(narrow ? viewport.width : viewport.width * 2 + GAP * 2, viewport.height);
  const stop = () => change({ against: undefined, sel: undefined });
  const zoom = useBoardZoom(`${screen.id}/${viewport.id}`);
  useReviewKeys({
    ...zoom.keys,
    j: () => changes.step(1),
    k: () => changes.step(-1),
    Escape: stop,
  });
  const { file } = workspace.design;
  const { versions } = workspace.answer;
  return (
    <>
      <DesignTop
        workspace={workspace}
        view="review"
        screen={screen.id}
        at={{ key: `${screen.id}/${changes.state.id}` }}
        versionText={`${labelOfId(versions, against)} → ${labelOfId(versions, workspace.design.versionId)}`}
      >
        <div className="rv-loop">
          <button type="button" className="btn ghost" onClick={stop}>
            Stop comparing
          </button>
        </div>
      </DesignTop>
      <Pair
        workspace={workspace}
        screen={screen}
        against={against}
        changes={changes}
        look={look}
        fit={fit}
        zoom={zoom}
      />
      <Rail changes={changes} />
      <CompareDock file={file} look={look} change={change} zoom={zoom} scale={zoom.scaleOf(fit)} />
    </>
  );
}
