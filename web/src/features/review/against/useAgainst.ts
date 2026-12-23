/* What Compare with design sets side by side: the case's screenshot, and the design's state it
   pairs with, in the version chosen. */
import { useSearchParams } from 'react-router-dom';
import type { DesignReviewResponse, DesignResponse } from '@beetle-design/contracts';
import { useDrawnVersion } from '../../design/data.js';
import type { Design, Look } from '../../design/model.js';
import { useDesignReview } from '../../design/reviewData.js';
import { versionLabel, type Version } from '../../design/versions.js';
import { versionFor, type Sides } from '../../sides/context.js';
import type { Pairing } from '../../sides/pairing.js';
import type { Case, ReviewModel, Shot } from '../model.js';
import { labelOf } from '../selection.js';

type DesignViewport = Design['file']['viewports'][number];

/** The version approved for this screen, else the newest named one, else the head. */
function defaultVersion(answer: DesignResponse, review: DesignReviewResponse | undefined, screen: string) {
  const approved = review?.decisions.find((d) => d.screen === screen && d.decision === 'approved')?.version;
  return answer.versions.find((v) => v.id === approved) ?? versionFor(answer, 'implementation');
}

export interface DesignSide {
  version: Version;
  label: string;
  viewport: DesignViewport;
  /** Undefined with the reason why the version has nothing to draw here. */
  look: Look | undefined;
  reason?: string;
}

interface Shown {
  model: ReviewModel;
  item: Case;
  shot: Shot;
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

/** What to draw of a version for the case, or why it cannot be. */
function lookIn(design: Design, pairing: Pairing, { model, item, shot }: Shown, profile: string | null) {
  const { skins, viewports } = design.file;
  const skin = skins.find((s) => s.id === pairing.skins.toDesign(shot.skin));
  const viewport = viewports.find((v) => v.id === pairing.viewports.toDesign(shot.viewport));
  const own = viewport ?? { id: '', label: '', width: shot.width, height: shot.height };
  const no = (reason: string) => ({ viewport: own, look: undefined, reason });
  const ref = pairing.refOf(item.id);
  const at = stateIn(design, ref);
  if (!at) return no(ref === undefined ? 'This case is not in the design' : 'This version does not have this state');
  if (!skin) return no(`The design has no skin for ${labelOf(model.skins, shot.skin)}`);
  if (!viewport) return no(`The design has no viewport for ${labelOf(model.viewports, shot.viewport)}`);
  return { viewport, look: { ...at, profile: profileOf(at.screen.profiles, profile), skin: skin.id } };
}

/** The version the link names, else the usual one for the screen, as it was read. */
function useChosen({ project, answer }: Sides, screen: string) {
  const [params] = useSearchParams();
  const review = useDesignReview(project).data;
  const usual = answer && defaultVersion(answer, review, screen);
  return { review, usual, ...useDrawnVersion(project, answer, params.get('version') ?? usual?.id) };
}

/** The design's side once everything it needs has arrived. */
function sideOf(
  { answer, pairing }: Sides,
  { version, design }: { version: Version | undefined; design: Design | undefined },
  shown: Shown | undefined,
  profile: string | null,
): DesignSide | undefined {
  if (!answer || !version || !design || !pairing || !shown) return undefined;
  return { version, label: versionLabel(answer.versions, version), ...lookIn(design, pairing, shown, profile) };
}

export function useAgainst(sides: Sides, model: ReviewModel, item: Case | undefined, shot: Shot | undefined) {
  const [params] = useSearchParams();
  const screen = item && sides.pairing?.refOf(item.id)?.split('/')[0];
  const { failed, ...chosen } = useChosen(sides, screen ?? '');
  const shown = item && shot && { model, item, shot };
  const side = sideOf(sides, chosen, shown, params.get('profile'));
  return { ...chosen, answer: sides.answer, side, failed: sides.failed || failed, screen };
}

export type Against = ReturnType<typeof useAgainst>;
