/* What Compare with design sets side by side: the design's state on view, in the version chosen,
   and the case's screenshot when there is one. */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { DesignReviewResponse, DesignResponse } from '@beetle-design/contracts';
import { useTheme, type Theme } from '../../../components/Theme.js';
import { useDrawnVersion } from '../../design/data.js';
import type { Design, Look } from '../../design/model.js';
import { decisionFor } from '../../design/decision.js';
import { useDesignReview } from '../../design/reviewData.js';
import { askedId, openedAt, versionLabel, type Version } from '../../design/versions.js';
import type { Sides } from '../../sides/context.js';
import { unmatched, type Pairing } from '../../sides/pairing.js';
import type { ReviewModel } from '../model.js';
import type { Selection } from '../useSelection.js';

type DesignViewport = Design['file']['viewports'][number];

type Built = NonNullable<ReviewModel['revision']['design']>;

/** The version this state is approved at, while it is among those listed. */
function approvedFor(answer: DesignResponse, review: DesignReviewResponse | undefined, ref: string | undefined) {
  const [screen = '', state = ''] = ref?.split('/') ?? [];
  const found = decisionFor(review?.decisions, screen, state);
  return found?.decision === 'approved' ? answer.versions.find((v) => v.id === found.version) : undefined;
}

/** The version the screenshots say they were built from, else the one approved for this state, else the
    newest named one, else the head. */
const defaultVersion = (answer: DesignResponse, built: Built | undefined, approved: Version | undefined) =>
  built ?? approved ?? openedAt(answer);

const numberOf = (name: string) => Number(name.slice(1));

/** The state's approval on a version after the one it was built from. */
const newerThan = (built: Built | undefined, approved: Version | undefined) =>
  built && approved?.name && numberOf(approved.name) > numberOf(built.name) ? approved.name : undefined;

export interface DesignSide {
  version: Version;
  label: string;
  viewport: DesignViewport;
  /** Undefined with the reason why the version has nothing to draw here. */
  look: Look | undefined;
  reason?: string;
  /** What the reason rests on, where the reason itself is the heading. */
  detail?: string;
  /** The version has no such state: the stage says so in place of both sides. */
  absent?: boolean;
}

/** The pair's screen and state in this version. */
function stateIn(design: Design, ref: string | undefined) {
  const [screenId, stateId] = ref?.split('/') ?? [];
  const screen = design.screens.find((s) => s.id === screenId);
  const state = screen?.states.find((s) => s.id === stateId);
  return screen && state ? { screen, state } : undefined;
}

/** The profile the link names when the screen claims it, else the ideal one. */
const profileOf = (claimed: string[], asked: string | null) =>
  [asked, 'ideal'].find((p) => p !== null && claimed.includes(p)) ?? claimed[0] ?? '';

/** The state on view as the design names it: its pair, skin and viewport. */
interface Shown {
  ref: string | undefined;
  skin: string | undefined;
  viewport: string | undefined;
  /** The case on view, and the skin and viewport as their side names them. */
  id: string;
  ids: { skin: string; viewport: string };
  /** The screenshot's size, when there is one. */
  size: { width: number; height: number };
}

const UNSIZED = { width: 1280, height: 800 };

/** What a link that names no skin or viewport is drawn for: this reader. */
interface Reader {
  /** The window's width when Compare opened: resizing it later does not move the page. */
  width: number;
  theme: Theme;
}

/** The design's skin named like the app's theme, else its first; the viewport nearest the window. */
function lookFor({ file }: Design, { width, theme }: Reader) {
  const off = (viewport: DesignViewport) => Math.abs(viewport.width - width);
  return {
    skin: (file.skins.find((s) => s.id === theme) ?? file.skins[0])?.id ?? '',
    viewport: [...file.viewports].sort((a, b) => off(a) - off(b))[0]?.id ?? '',
  };
}

/** A screenshot's skin and viewport; without one, those the link asks for (in the design's ids),
    else the reader's. */
function lookAsked(design: Design, pairing: Pairing, { sel, reader }: On) {
  const { shot, uncaptured } = sel;
  if (shot)
    return {
      skin: pairing.skins.toDesign(shot.skin),
      viewport: pairing.viewports.toDesign(shot.viewport),
      ids: { skin: shot.skin, viewport: shot.viewport },
      size: shot,
    };
  const own = lookFor(design, reader);
  const [skin = own.skin, viewport = own.viewport] = uncaptured?.split(',') ?? [];
  return { skin, viewport, ids: { skin, viewport }, size: UNSIZED };
}

/** What to draw of a version for the state on view, or why it cannot be. */
function lookIn(design: Design, shown: Shown, profile: string | null) {
  const { ref, ids } = shown;
  const skin = design.file.skins.find((s) => s.id === shown.skin);
  const viewport = design.file.viewports.find((v) => v.id === shown.viewport);
  const own = viewport ?? { id: '', label: '', width: shown.size.width, height: shown.size.height };
  const no = (reason: string, detail?: string) => ({
    viewport: own,
    look: undefined,
    reason,
    ...(detail && { detail }),
  });
  const at = stateIn(design, ref);
  if (!at) {
    const why = ref === undefined ? unmatched(shown.id) : `No state of the design is named “${ref}”.`;
    return { ...no('This version does not have this state', why), absent: true };
  }
  const none = (axis: 'skin' | 'viewport') =>
    `No ${axis} of the design has the id “${ids[axis]}”. Use the design’s ${axis} ids and upload again.`;
  if (!skin) return no(none('skin'));
  if (!viewport) return no(none('viewport'));
  return { viewport, look: { ...at, profile: profileOf(at.screen.profiles, profile), skin: skin.id } };
}

/** The design's state for the case, or the one no case implements. */
const refOn = (pairing: Pairing | undefined, { item, absent }: Selection) =>
  absent ? absent.ref : item && pairing?.refOf(item.id);

/** The version the link asks for, else the usual one for the screen, as it was read. */
function useChosen({ project, answer }: Sides, ref: string | undefined, built: Built | undefined) {
  const [params] = useSearchParams();
  const review = useDesignReview(project).data;
  const approved = answer && approvedFor(answer, review, ref);
  const usual = answer && defaultVersion(answer, built, approved);
  const newer = newerThan(built, approved);
  const asked = params.get('version');
  const id = asked === null ? usual?.id : askedId(answer, asked);
  return { review, usual, built, newer, ...useDrawnVersion(project, answer, id) };
}

interface On {
  model: ReviewModel;
  sel: Selection;
  reader: Reader;
}

/** The design's side once everything it needs has arrived. */
function sideOf(
  { answer, pairing }: Sides,
  { version, design }: { version: Version | undefined; design: Design | undefined },
  on: On,
  profile: string | null,
): DesignSide | undefined {
  const { sel } = on;
  if (!answer || !version || !design || !pairing || !(sel.item || sel.absent)) return undefined;
  const shown = { id: sel.item?.id ?? '', ref: refOn(pairing, sel), ...lookAsked(design, pairing, on) };
  return { version, label: versionLabel(answer.versions, version), ...lookIn(design, shown, profile) };
}

export function useAgainst(sides: Sides, model: ReviewModel, sel: Selection) {
  const [params] = useSearchParams();
  const [width] = useState(() => window.innerWidth);
  const reader = { width, theme: useTheme() };
  const ref = refOn(sides.pairing, sel);
  const { failed, ...chosen } = useChosen(sides, ref, model.revision.design);
  const side = sideOf(sides, chosen, { model, sel, reader }, params.get('profile'));
  return { ...chosen, answer: sides.answer, side, failed: sides.failed || failed, ref };
}

export type Against = ReturnType<typeof useAgainst>;
