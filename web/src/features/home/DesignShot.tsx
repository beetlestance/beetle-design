/* A card's picture for a design: its first screen, drawn live at the card's width. The last completed coverage pass supplies the failure count. */
import { useEffect, useState } from 'react';
import { previewRead } from '../design/backgroundReads.js';
import { useTheme } from '../../components/Theme.js';
import { useQuery } from '@tanstack/react-query';
import { checkDesignFilesResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import { pathOf, useDesign } from '../design/data.js';
import { LiveFrame } from '../design/LiveFrame.js';
import { askedId, openedAt, versionLabel } from '../design/versions.js';
import { drawingOf, parseDesign, type Design } from '../design/model.js';
import { knownFailures } from '../design/coverageSummary.js';

function useWidth() {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return undefined;
    const watch = new ResizeObserver(() => setWidth(element.clientWidth));
    watch.observe(element);
    return () => watch.disconnect();
  }, [element]);
  return { ref: setElement, width };
}

/** The first screen as it opens: on the desktop, in the skin named like the app's theme. */
function firstLook(design: Design, theme: string) {
  const { file } = design;
  const screen = design.screens[0];
  if (!screen) return undefined;
  const viewport = file.viewports.find((v) => v.id === 'desktop') ?? file.viewports[0];
  const skin = file.skins.find((s) => s.id === theme) ?? file.skins[0];
  const state = screen.states.find((s) => s.open === null) ?? screen.states[0];
  const profile = screen.profiles[0];
  if (!viewport || !skin || !state || !profile) return undefined;
  return { viewport, at: { screen, state, profile, skin: skin.id } };
}

function Screen({ design, width }: { design: Design; width: number }) {
  const look = firstLook(design, useTheme());
  if (!look) return null;
  const drawing = drawingOf(design, look.at);
  if (!drawing.ok) return <span className="home-noshot">Cannot be drawn</span>;
  return (
    <LiveFrame
      payload={drawing.payload}
      width={look.viewport.width}
      height={look.viewport.height}
      scale={width / look.viewport.width}
      title={`${look.at.screen.title}, live`}
      inert
      still
    />
  );
}

/** A separate cache keeps partial previews out of the editor. */
function useOpened(project: string, listed: string | undefined) {
  const head = useDesign(project, listed ? 'off' : false);
  const version = listed ?? askedId(head.data, null);
  const files = useQuery({
    queryKey: ['design-preview', project, version],
    enabled: version !== undefined,
    queryFn: ({ signal }) =>
      previewRead(signal, async () =>
        parseDesign(
          await getJson(`${pathOf(project)}/versions/${version}/files?preview=first`, checkDesignFilesResponse, signal),
        ),
      ),
    staleTime: Infinity,
    gcTime: 15_000,
  });
  const parsed = files.data;
  return {
    answer: head.data,
    design: parsed?.ok ? parsed.design : undefined,
    failed: head.isError || files.isError || parsed?.ok === false,
  };
}

export interface CardHead {
  version: string;
  label: string;
  createdAt: string;
  broken: number | undefined;
}

/** Only the small caption survives the preview leaving the viewport. */
export function DesignShot({
  project,
  listed,
  onHead,
}: {
  project: string;
  listed: string | undefined;
  onHead: (head: CardHead) => void;
}) {
  const { answer, design, failed } = useOpened(project, listed);
  const { ref, width } = useWidth();
  useEffect(() => {
    if (!answer) return;
    const opened = openedAt(answer);
    onHead({
      version: opened.id,
      label: versionLabel(answer.versions, opened),
      createdAt: opened.createdAt,
      broken: knownFailures(opened.id),
    });
  }, [answer, onHead]);
  return (
    <div className="home-shot" ref={ref}>
      {failed ? (
        <span className="home-noshot">The design could not be shown</span>
      ) : (
        design && width > 0 && <Screen design={design} width={width} />
      )}
    </div>
  );
}
