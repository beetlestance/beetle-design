/* A card's picture for a design: its first screen, drawn live at the card's width. Also which of its
   states do not load, checked in this browser once the card has come near the screen. */
import { useEffect, useState } from 'react';
import { useTheme } from '../../components/Theme.js';
import { useDesign, useDesignFiles } from '../design/data.js';
import { LiveFrame } from '../design/LiveFrame.js';
import type { Kept } from '../design/kept.js';
import { drawingOf, type Design } from '../design/model.js';
import { useLive, useOnScreen } from '../design/onScreen.js';
import { useCoverage } from '../design/useCoverage.js';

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

/** How many of the design's states do not load; `runner` is the hidden frame that finds out. */
function useBroken(design: Design | undefined) {
  const { results, combos, runner } = useCoverage(design);
  const failed = combos.filter((c) => results.get(c.key)?.ok === false);
  return { broken: new Set(failed.map((c) => `${c.screen.id}/${c.state.id}`)).size, runner };
}

/** The design's head, and once `wanted` its files; neither for a project that is not a design. */
function useHead(project: string, design: boolean, wanted: boolean) {
  const head = useDesign(project, design ? false : 'off');
  const files = useDesignFiles(project, wanted ? head.data?.head.id : undefined);
  const parsed = files.data?.parsed;
  const failed = head.isError || files.isError || parsed?.ok === false;
  return { answer: head.data, design: parsed?.ok ? parsed.design : undefined, failed };
}

/** The design's files are read once its card is near the screen (`wanted`); its screen is drawn
    while it is near or kept. `broken` counts the states that do not load; put `runner` on the card. */
export function useDesignShot(project: string, kept: Kept, isDesign: boolean) {
  const { ref: seenRef, seen } = useOnScreen(document);
  const [wanted, setWanted] = useState(false);
  if (seen && !wanted) setWanted(true);
  const live = useLive(seen && isDesign, kept, project);
  const { answer, design, failed } = useHead(project, isDesign, wanted && isDesign);
  const { broken, runner } = useBroken(design);
  const { ref: widthRef, width } = useWidth();
  const picture = failed ? (
    <span className="home-noshot">The design could not be shown</span>
  ) : (
    live && design && width > 0 && <Screen design={design} width={width} />
  );
  return { seenRef, widthRef, picture, runner, broken, answer };
}
