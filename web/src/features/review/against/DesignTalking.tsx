/* The design's side of Compare with design: a press on its page comments on the design as in the
   design's own Review, at the version on view, and a pin opens the design's comments at it. */
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { DesignResponse } from '@beetle-design/contracts';
import type { Anchor } from '../../../../frame/protocol.js';
import { READ_ONLY_SAID } from '../../../components/words.js';
import { DesignComments } from '../../design/DesignComments.js';
import { DesignComposer } from '../../design/DesignComposer.js';
import type { Design, Look } from '../../design/model.js';
import { useCoverage } from '../../design/useCoverage.js';
import { useReviewing, type Host } from '../../design/useReviewing.js';
import { isOlder, type Version } from '../../design/versions.js';
import type { ReadyWorkspace } from '../../design/workspace.js';
import type { ScreenState } from '../ReviewBody.js';
import type { Panel } from '../useLayers.js';
import type { PageTalk } from './AgainstStage.js';
import type { DesignSide } from './useAgainst.js';

/** What Review's keys and the screenshot's side ask of the design's. */
export interface DesignHand {
  /** A comment box or card of the design is open. */
  busy: () => boolean;
  composing: () => boolean;
  closeCard: () => void;
  closeDraft: () => void;
  newComment: () => void;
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

/** The design's comment chosen by its pin, shown in the design's panel in place of Review's, which
    comes back when that panel is closed. */
function useCard({ layers }: ScreenState) {
  const [picked, setPicked] = useState<string>();
  const { panel, setPanel } = layers;
  useEffect(() => {
    if (panel) setPicked(undefined);
  }, [panel]);
  const open = panel === undefined && picked !== undefined;
  const replaced = useRef<Panel>(undefined);
  const close = () => setPicked(undefined);
  const host: Host = {
    panel: open ? 'comments' : 'none',
    setPanel: (next) => {
      if (next !== 'none') return;
      close();
      setPanel(replaced.current);
    },
    goTo: () => undefined,
    selection: {
      selected: picked,
      select: ({ comment }, to) => {
        if (to === 'none') return;
        if (!open) replaced.current = panel;
        setPanel(undefined);
        setPicked(comment.id);
      },
    },
  };
  return { host, open, close };
}

/** The design's Review of the state on view, without its stage. */
function useDesignReviewing(props: Props) {
  const { state, side, look } = props;
  const workspace = workspaceOf(props, useCoverage(undefined, false));
  const card = useCard(state);
  const { screen, state: at, profile, skin } = look;
  const looked = { skin: { id: skin }, viewport: { id: side.viewport.id }, profile: { id: profile } };
  const reviewing = useReviewing(workspace, { screen, state: at, run: false, look: looked }, card.host);
  return { workspace, reviewing, card };
}

export function DesignTalking(props: Props) {
  const { state, slot, design, children } = props;
  const { work, designHand, unsent } = state;
  const { workspace, reviewing, card } = useDesignReviewing(props);
  const [elements, setElements] = useState<Anchor[]>([]);
  const { draft, pick, close } = reviewing.writing;
  const refused = () => work.say(READ_ONLY_SAID);
  useImperativeHandle(designHand, () => ({
    busy: () => card.open || draft !== undefined,
    composing: () => draft !== undefined,
    closeCard: card.close,
    closeDraft: close,
    newComment: () => (reviewing.readOnly ? refused() : reviewing.newComment()),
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
      {slot &&
        createPortal(
          <>
            {card.open && <DesignComments workspace={workspace} reviewing={reviewing} />}
            {draft && <DesignComposer {...{ design, reviewing, elements }} kept={unsent} />}
          </>,
          slot,
        )}
    </>
  );
}
