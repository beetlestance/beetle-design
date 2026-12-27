/* The design's side of Compare with design: a press on its page comments on the design as in the
   design's own Review, at the version on view. Its comments are listed in Review's Comments tab, over
   the implementation's, and a pin opens its own there. */
import { useEffect, useImperativeHandle, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import type { DesignResponse } from '@beetle-design/contracts';
import type { Anchor } from '../../../../frame/protocol.js';
import { READ_ONLY_SAID } from '../../../components/words.js';
import { numbered } from '../../design/commentsHere.js';
import { DesignPart } from '../../design/DesignComments.js';
import { statesOf } from '../../design/places-named.js';
import { isUnfixed } from '../../design/places.js';
import { DesignComposer } from '../../design/DesignComposer.js';
import type { Design, Look } from '../../design/model.js';
import { useCoverage } from '../../design/useCoverage.js';
import { useReviewing, type Host } from '../../design/useReviewing.js';
import { isOlder, versionLabel, type Version } from '../../design/versions.js';
import type { ReadyWorkspace } from '../../design/workspace.js';
import type { ScreenState } from '../ReviewBody.js';
import type { PageTalk } from './AgainstStage.js';
import type { DesignStand } from './useApproveBoth.js';
import type { DesignSide } from './useAgainst.js';

/** What Review's keys and the screenshot's side ask of the design's. */
export interface DesignHand {
  /** A comment box of the design is open. */
  composing: () => boolean;
  closeDraft: () => void;
  newComment: () => void;
  /** Approves the state at the version on view; false when it was not saved. */
  approve: () => Promise<boolean>;
  undo: () => void;
}

interface Props {
  state: ScreenState;
  slot: HTMLElement | null;
  answer: DesignResponse;
  version: Version;
  design: Design;
  side: DesignSide;
  look: Look;
  children: (talk: PageTalk) => ReactNode;
}

function workspaceOf({ state, answer, version, design }: Props, coverage: ReadyWorkspace['coverage']): ReadyWorkspace {
  const older = isOlder(answer, version);
  const project = state.model.project.id;
  return { project, answer, version, older, updated: false, design, problems: undefined, failed: false, coverage };
}

/** The design's comment chosen by its pin or in the list, until the Comments tab closes or one of the
    implementation's is chosen. */
function useHost({ layers, links }: ScreenState): Host {
  const [picked, setPicked] = useState<string>();
  const { panel, setPanel } = layers;
  const open = panel === 'comments';
  const { target, unpick } = links;
  useEffect(() => {
    if (!open || target !== undefined) setPicked(undefined);
  }, [open, target]);
  return {
    panel: open ? 'comments' : 'none',
    setPanel: (next) => setPanel(next === 'comments' ? 'comments' : undefined),
    goTo: () => undefined,
    selection: {
      selected: picked,
      select: ({ comment }, to) => {
        if (to === 'none') return;
        unpick();
        setPanel('comments');
        setPicked(comment.id);
      },
    },
  };
}

/** The design's Review of the state on view, without its stage. */
function useDesignReviewing(props: Props) {
  const { state, side, look } = props;
  const workspace = workspaceOf(props, useCoverage(undefined, false));
  const host = useHost(state);
  const { screen, state: at, profile, skin } = look;
  const looked = { skin: { id: skin }, viewport: { id: side.viewport.id }, profile: { id: profile } };
  const reviewing = useReviewing(workspace, { screen, state: at, run: false, look: looked }, host);
  return { workspace, reviewing };
}

type Reviewing = ReturnType<typeof useDesignReviewing>['reviewing'];

/** Tells Review's Approve how the design's side stands. */
function useSaysStand({ state, answer, version }: Props, reviewing: Reviewing) {
  const { setDesignStand } = state;
  const { approved, why, said } = reviewing;
  const label = versionLabel(answer.versions, version);
  const open = said.filter((p) => isUnfixed(p.comment)).length;
  useEffect(() => {
    const stand: DesignStand = { label, approved, why, open };
    setDesignStand(stand);
    return () => setDesignStand(undefined);
  }, [setDesignStand, label, approved, why, open]);
}

/** Saves the design's approval. It answers as soon as it is saved, before the review is read again. */
function approveDesign({ state, version, look }: Props, { writes }: Reviewing): Promise<boolean> {
  const request = { decision: 'approved' as const, version: version.id, state: look.state.id };
  return new Promise((done) => {
    writes.decide
      .mutateAsync({ screen: look.screen.id, state: look.state.id, request, then: () => done(true) })
      .catch((error: Error) => {
        state.work.say(`Nothing was approved. ${error.message}`);
        done(false);
      });
  });
}

/** The design's comments on the whole screen, while the panel is about the screen. */
function useWhole({ look }: Props, { own }: Reviewing) {
  const [params] = useSearchParams();
  if (params.get('scope') !== 'screen') return undefined;
  return { items: numbered(own, look.screen.id, statesOf(look.screen)) };
}

export function DesignTalking(props: Props) {
  const { state, slot, design, children } = props;
  const { work, designHand, designList, unsent } = state;
  const { workspace, reviewing } = useDesignReviewing(props);
  const whole = useWhole(props, reviewing);
  const [elements, setElements] = useState<Anchor[]>([]);
  const { draft, pick, close } = reviewing.writing;
  useSaysStand(props, reviewing);
  const refused = () => work.say(READ_ONLY_SAID);
  useImperativeHandle(designHand, () => ({
    composing: () => draft !== undefined,
    closeDraft: close,
    newComment: () => (reviewing.readOnly ? refused() : reviewing.newComment()),
    approve: () => approveDesign(props, reviewing),
    undo: reviewing.undo,
  }));
  const idle = !work.composer && !draft;
  useEffect(() => {
    if (idle) unsent.current = '';
  }, [idle, unsent]);
  const talk: PageTalk = {
    marks: reviewing.marks,
    onPick: (hit) => {
      if (reviewing.readOnly) return refused();
      work.closeComposer();
      pick(hit);
    },
    onSelect: (id) => {
      const found = reviewing.mine.find((p) => p.comment.id === id);
      if (found) reviewing.select(found);
    },
    onElements: draft ? setElements : undefined,
  };
  return (
    <>
      {children(talk)}
      {designList && createPortal(<DesignPart {...{ workspace, reviewing, whole }} />, designList)}
      {slot && draft && createPortal(<DesignComposer {...{ design, reviewing, elements }} kept={unsent} />, slot)}
    </>
  );
}
