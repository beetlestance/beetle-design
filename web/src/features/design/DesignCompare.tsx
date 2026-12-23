/* Compare: an earlier version and the one on screen, live side by side, with a rail of what
   changed. Choosing a change shows its screen and state and outlines the element in both. */
import { useNavigate } from 'react-router-dom';
import { Segment, Sep } from '../../components/Segment.js';
import { viewportIcon } from '../../components/Icon.js';
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { changeItems, screenOf, stateOf, type ChangeItem } from './changes.js';
import { CompareFigure } from './CompareFigure.js';
import { useDesignFiles } from './data.js';
import { DesignDock } from './DesignDock.js';
import { DesignTop } from './DesignTop.js';
import { stateName, type Design, type ScreenDef } from './model.js';
import { useDesignChanges } from './reviewData.js';
import { useFit } from './useFit.js';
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
  const navigate = useNavigate();
  const { project, design } = workspace;
  const compared = useCompared(workspace, against);
  const { items } = compared;
  const last = Math.max(0, (items?.length ?? 1) - 1);
  const sel = Math.min(Math.max(0, Number(params.get('sel')) || 0), last);
  const select = (index: number) => {
    const item = items?.[index];
    if (!item) return;
    const to = screenOf(item, design, screen);
    const next = { against, sel: String(index), ...(item.skin ? { skin: item.skin } : {}) };
    void navigate(screenPath(project, to.id) + carried(params, next), { replace: true });
  };
  return { ...compared, sel, selected: items?.[sel], select };
}

type Changes = ReturnType<typeof useChanges>;

function Rail({ changes }: { changes: Changes }) {
  const { items, sel, select, failed } = changes;
  const count = items && new Set(items.map((i) => i.file)).size;
  return (
    <aside className="dz-rail dz-changes" aria-label="Changes">
      <h2>{items ? `Changed · ${items.length}` : 'Changes'}</h2>
      {!items && <p role="status">{failed ? 'The changes could not be read.' : 'Comparing'}</p>}
      {items && <p>{items.length ? `${count} ${count === 1 ? 'file' : 'files'}` : 'Nothing differs.'}</p>}
      <ul>
        {items?.map((item: ChangeItem, i) => (
          <li key={`${item.file} ${item.title}`}>
            <button type="button" className="dz-ch" aria-current={i === sel} onClick={() => select(i)}>
              <span className="dz-chkind">{item.kind}</span>
              <span className="dz-chtitle">{item.title}</span>
              <span className="dz-chdetail">{item.detail}</span>
              <span className="dz-chfile">{item.file}</span>
            </button>
          </li>
        ))}
      </ul>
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
}) {
  const { workspace, screen, against, changes, look, fit } = props;
  const { design, answer } = workspace;
  const { before, selected } = changes;
  const state = stateOf(selected, design, screen);
  const side = (label: string, at: Design, id: string) => {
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
        scale={fit.scale}
        anchor={selected?.anchor}
      />
    );
  };
  return (
    <main id="design-main" className="rv-main dz-stage is-compare">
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

export function DesignCompare(props: { workspace: ReadyWorkspace; screen: ScreenDef; against: string }) {
  const { workspace, screen, against } = props;
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const look = lookOf(workspace.design, params, theme);
  const { viewport, skin } = look;
  const changes = useChanges(workspace, screen, against);
  // Two pages share the width; a narrow window stacks them.
  const narrow = window.matchMedia('(max-width: 760px)').matches;
  const fit = useFit(narrow ? viewport.width : viewport.width * 2 + GAP * 2, viewport.height);
  const stop = () => change({ against: undefined, sel: undefined });
  useReviewKeys({
    j: () => changes.select(changes.sel + 1),
    k: () => changes.select(changes.sel - 1),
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
        at={{ key: `${screen.id}/${stateOf(changes.selected, workspace.design, screen).id}` }}
        versionText={`${labelOfId(versions, against)} → ${labelOfId(versions, workspace.design.versionId)}`}
      >
        <div className="rv-loop">
          <button type="button" className="btn" onClick={stop}>
            Stop comparing
          </button>
        </div>
      </DesignTop>
      <Pair workspace={workspace} screen={screen} against={against} changes={changes} look={look} fit={fit} />
      <Rail changes={changes} />
      <DesignDock>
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
        <Sep />
        <Segment
          label="Viewport"
          tray
          choices={file.viewports.map((v) => ({
            key: v.id,
            label: v.label,
            icon: viewportIcon(v.width),
            title: `${v.label}: ${v.width} px`,
            pressed: v.id === viewport.id,
            onPick: () => change({ vp: v.id }),
          }))}
        />
        <span className="dz-dim">{viewport.width} px</span>
        <Sep />
        <span className="dz-dim">Fit {Math.round(fit.scale * 100)} %</span>
      </DesignDock>
    </>
  );
}
