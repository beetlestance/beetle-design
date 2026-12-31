/* One design's component or Stylesheet page in Compare on variants, drawn as on the part's own page.
   What was on view stays until the next is drawn. The one in focus shows its pins. */
import { useMemo } from 'react';
import type { Anchor, Hit } from '../../../frame/protocol.js';
import { useStagedPage } from '../design/ComponentCompare.js';
import { marksOn, presses } from '../design/ComponentReview.js';
import { ComponentStage, type Fitted } from '../design/ComponentStage.js';
import type { ComponentPage } from '../design/componentSheets.js';
import { FilledStage } from '../design/FilledStage.js';
import { screenUnder, type Design } from '../design/model.js';
import { changedIn, pagesOf } from '../design/stylesheet/pages.js';
import { marksOn as pageMarks, picked } from '../design/stylesheet/StylesheetReview.js';
import { StylesheetStage } from '../design/stylesheet/StylesheetStage.js';
import type { BoardZoom } from '../design/useBoardZoom.js';
import type { Reviewing } from '../design/useReviewing.js';
import type { ReviewView } from '../design/useReviewView.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { VariantPart } from './parts.js';

/** What only the column in focus has. */
export interface PartFocus {
  reviewing: Reviewing;
  /** The kind of a component a comment is drafted on. */
  kind: number;
  press: (kind: number) => void;
  /** Elements a comment can name, while one is being written. */
  onElements: (elements: Anchor[]) => void;
}

export interface PartStageProps {
  /** The design drawn: today's or a variant's. */
  workspace: ReadyWorkspace;
  today: Design;
  /** Of the version a variant began from, against which its changes are marked. */
  base: Design | undefined;
  part: VariantPart;
  look: ReviewView['look'];
  zoom: BoardZoom;
  focus: PartFocus | undefined;
  /** A press on the page places a comment. */
  takes: boolean;
  /** What the columns share, so that all have one scale and one height. */
  shared: { most: Fitted | undefined; onFit: (own: Fitted) => void };
}

const NOTHING: ReadonlySet<string> = new Set();
const NO_MARKS = { pins: [], draft: undefined, boxes: [] };
const nothing = () => undefined;

/** The component or sheet as a design draws it; `absent` where it has none of it. */
export function useStaged(design: Design | undefined, today: Design, part: VariantPart, profile: string) {
  const page = useMemo(
    (): ComponentPage => ({
      key: part.key.slice(part.ref.kind.length + 1),
      title: part.title,
      sheet: part.sheet,
      names: part.names,
    }),
    [part.key, part.title, part.sheet, part.names.join()],
  );
  const staged = useStagedPage(design, today, page, profile);
  return { page, staged };
}

function ComponentDrawing(props: PartStageProps) {
  const { workspace, part, look, zoom, focus, takes, shared } = props;
  const { page, staged } = useStaged(workspace.design, props.today, part, look.profile.id);
  if (typeof staged !== 'object') return null;
  const name = part.ref.name;
  const handlers = focus && presses({ staged, name, setElements: focus.onElements, ...focus });
  return (
    <FilledStage
      of={`${page.key} ${staged.design.versionId}`}
      anew={`${look.viewport.width}`}
      viewport={look.viewport}
      bare
    >
      {(fit) => (
        <ComponentStage
          {...{ workspace, staged, name, look, zoom, fit }}
          viewport={look.viewport}
          conditions={undefined}
          marks={focus ? marksOn(staged, focus.reviewing, focus.kind) : NO_MARKS}
          onPick={(hit: Hit | null) => takes && handlers?.onPick(hit)}
          onSelect={(id) => handlers?.onSelect(id)}
          onElements={handlers?.onElements}
          onScale={nothing}
          compared={{ what: '', note: undefined, ...shared }}
        />
      )}
    </FilledStage>
  );
}

function PageDrawing(props: PartStageProps) {
  const { workspace, base, part, look, zoom, focus, takes } = props;
  const find = (design: Design) => pagesOf(design, look.skin.id).find((p) => p.id === part.ref.name);
  const page = find(workspace.design);
  if (!page) return null;
  const changed = base ? changedIn(page, find(base)) : NOTHING;
  const select = (id: string) => {
    const pin = focus?.reviewing.mine.find((p) => p.comment.id === id);
    if (pin) focus?.reviewing.select(pin);
  };
  return (
    <FilledStage of={`${page.id} ${workspace.design.versionId}`} viewport={look.viewport} bare>
      {(fit) => (
        <StylesheetStage
          {...{ workspace, page, changed, look, zoom, fit }}
          screen={screenUnder(workspace.design)}
          marks={focus && pageMarks(workspace, page, focus.reviewing)}
          pin={takes && focus?.reviewing.pin === true}
          onPick={(hit) => takes && focus && picked(page, focus.reviewing, hit)}
          onSelect={select}
          onScale={nothing}
        />
      )}
    </FilledStage>
  );
}

export const PartStage = (props: PartStageProps) =>
  props.part.ref.kind === 'page' ? <PageDrawing {...props} /> : <ComponentDrawing {...props} />;
