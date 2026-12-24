/* A design's row on Home: three of its screens live, the version, and how many of its claimed
   combinations load, checked in this browser. */
import { useState } from 'react';
import { useTheme } from '../../components/Theme.js';
import { when } from '../home/when.js';
import { LiveFrame } from './LiveFrame.js';
import { useDesign, useDesignFiles } from './data.js';
import type { Kept } from './kept.js';
import { useLive, useOnScreen } from './onScreen.js';
import { drawingOf, type Design, type ScreenDef } from './model.js';
import { useCoverage } from './useCoverage.js';
import { versionLabel } from './versions.js';

const THUMBS = 3;
const WIDTH = 96;

/** A design's row on Home: its files are read once it has come near the screen (`wanted`), and its
    frames are drawn while it is near or kept (`live`). `design` is false for any other row. */
export function useDesignRow(project: string, kept: Kept, design: boolean) {
  const { ref, seen } = useOnScreen(document);
  const [wanted, setWanted] = useState(false);
  if (seen && !wanted) setWanted(true);
  const live = useLive(seen && design, kept, project);
  return { ref, wanted, live };
}

/** The design's head, and with `wanted` its files too. */
function useHead(project: string, wanted: boolean) {
  const design = useDesign(project, false);
  const files = useDesignFiles(project, wanted ? design.data?.head.id : undefined);
  const parsed = files.data?.parsed;
  return { answer: design.data, parsed, failed: design.isError || files.isError || parsed?.ok === false };
}

function Thumb({ design, screen }: { design: Design; screen: ScreenDef }) {
  const theme = useTheme();
  const { file } = design;
  const viewport = file.viewports.find((v) => v.id === 'desktop') ?? file.viewports[0];
  const skin = file.skins.find((s) => s.id === theme) ?? file.skins[0];
  const state = screen.states.find((s) => s.open === null) ?? screen.states[0];
  const profile = screen.profiles[0];
  if (!viewport || !skin || !state || !profile) return <span className="hp-thumb is-empty" />;
  const drawing = drawingOf(design, { screen, state, profile, skin: skin.id });
  if (!drawing.ok) return <span className="hp-thumb is-broken">Cannot be drawn</span>;
  return (
    <span className="hp-thumb dz-thumb">
      <LiveFrame
        payload={drawing.payload}
        width={viewport.width}
        height={viewport.height}
        scale={WIDTH / viewport.width}
        title={`${screen.title}, live`}
        inert
        still
      />
    </span>
  );
}

export function DesignThumbs({ project, wanted, live }: { project: string; wanted: boolean; live: boolean }) {
  const { parsed, failed } = useHead(project, wanted);
  if (failed) return <div className="hp-thumbs is-failed">The design could not be shown</div>;
  const screens = live && parsed?.ok ? parsed.design.screens.slice(0, THUMBS) : [];
  return (
    <div className="hp-thumbs">
      {parsed?.ok && screens.map((screen) => <Thumb key={screen.id} design={parsed.design} screen={screen} />)}
      {Array.from({ length: THUMBS - screens.length }, (_, i) => (
        <span key={i} className="hp-thumb is-empty" />
      ))}
    </div>
  );
}

/** The design's version, and the newest revision of the implementation when the project has one. */
export function DesignMeta({ project, revision }: { project: string; revision?: string | undefined }) {
  const { answer } = useHead(project, false);
  if (!answer) return <div className="hp-meta">Design</div>;
  const { head, versions } = answer;
  return (
    <div className="hp-meta">
      Version {versionLabel(versions, head)} · updated{' '}
      <time dateTime={head.createdAt}>{when.format(new Date(head.createdAt))}</time>
      {revision !== undefined && ` · implementation ${revision}`}
    </div>
  );
}

/** Put it on a row once that is wanted: it reads the files. */
export function DesignStatus({ project }: { project: string }) {
  const { parsed } = useHead(project, true);
  const { combos, results, runner } = useCoverage(parsed?.ok ? parsed.design : undefined);
  if (parsed?.ok === false) return <div className="hp-status">{parsed.problems[0]?.file} is not valid</div>;
  const checked = combos.filter((c) => results.has(c.key));
  const fails = checked.filter((c) => results.get(c.key)?.ok === false).length;
  const loads = checked.length - fails;
  const label = `${loads} of ${combos.length} claimed combinations load, ${fails} fail`;
  return (
    <div className="hp-status">
      {runner}
      <div className="pb" role="img" aria-label={label}>
        {loads > 0 && <span className="pb-approved" style={{ flexGrow: loads }} />}
        {fails > 0 && <span className="pb-changes" style={{ flexGrow: fails }} />}
        {combos.length > checked.length && (
          <span className="pb-none" style={{ flexGrow: combos.length - checked.length }} />
        )}
      </div>
      <div className="hp-nums">
        <span>
          <b>{combos.length}</b> claimed
        </span>
        <span>
          <b>{loads}</b> load
        </span>
        <span>
          <b>{fails}</b> {fails === 1 ? 'fails' : 'fail'}
        </span>
      </div>
    </div>
  );
}
