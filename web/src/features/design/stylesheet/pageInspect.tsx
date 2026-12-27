/* Inspect on a Stylesheet page. Its parts are the items, said as the design's files have them, and,
   on Icons and Artwork, the elements of their drawings, read as a screen's are. */
import { useMemo } from 'react';
import type { PartDetail, PartRef, PartRow } from '../../../../frame/parts-protocol.js';
import { componentAt } from '../inspectContent.js';
import { screenSubject, shownId, type Subject } from '../inspectSubject.js';
import type { Design } from '../model.js';
import { UsedBy } from '../UsedBy.js';
import { holding } from '../useInspect.js';
import { usePartInspect } from '../usePartInspect.js';
import type { Reviewing } from '../useReviewing.js';
import type { ReviewView } from '../useReviewView.js';
import { BOARD, boardOf } from './board.js';
import { namedOn } from './comments.js';
import { ICON, type Item, type Page } from './pages.js';

/** An item, or an element of its drawing: not the page around them, nor a motion's Play. */
const HELD = /^bd[as](\d+)(\/|$)/;

const itemOf = (page: Page, part: PartRef): Item | undefined => page.items[Number(HELD.exec(part.id)?.[1])];

const row = (group: PartRow['group'], label: string, value: string, more: Partial<PartRow> = {}): PartRow => ({
  group,
  label,
  value,
  token: null,
  swatch: null,
  loose: false,
  ...more,
});

/** What a token or a motion is; the card drawn around it is the viewer's own, and says nothing. */
function itemRows({ name, value = '', used = 0, motion }: Item): PartRow[] {
  const said = name.replaceAll('.', '-');
  if (motion) return [row('Behaviour', 'Motion', said), row('Behaviour', 'Animation', motion.as ?? 'not used')];
  const swatch = /^#[0-9a-f]{6}/i.exec(value)?.[0].toLowerCase() ?? null;
  return [
    row('Look', 'Value', value, { token: said, swatch }),
    row('Content', 'Used', `${used} ${used === 1 ? 'time' : 'times'}`),
  ];
}

const isDrawing = ({ id }: Page) => id === 'icons' || id === 'artwork';

function subjectOf(design: Design, page: Page, profile: string): Subject {
  // The elements' ids are the same whatever has changed and however the artworks are scaled.
  const html = boardOf(page, new Set(), { zooms: {}, blank: new Set() });
  const board = { ...design, html: { ...design.html, [BOARD]: html } };
  const drawn = screenSubject(board, { id: BOARD, title: page.title }, profile);
  const inDrawing = (part: PartRef) => part.id.includes('/');
  const itemName = (part: PartRef) => {
    const { name, id: kind } = namedOn(page, part);
    return `${name} ${kind}`;
  };
  const name = (part: PartRef) => (inDrawing(part) ? drawn.name(part) : itemName(part));
  return {
    ...drawn,
    name,
    label: (part) =>
      inDrawing(part)
        ? `${name(part) ?? `el:${shownId(part.id)}`} (${itemName(part)}, el:${shownId(part.id)})`
        : itemName(part),
    rows: (detail) => {
      const item = itemOf(page, detail);
      if (inDrawing(detail) || !item) return drawn.rows(detail);
      return isDrawing(page) ? [] : itemRows(item);
    },
    uses: (detail) => <Uses {...{ design, board, page, detail, profile }} />,
  };
}

/** For an icon or an artwork, the screens that use it; in a drawing, another component it places. */
function Uses(props: { design: Design; board: Design; page: Page; detail: PartDetail; profile: string }) {
  const { design, board, page, detail, profile } = props;
  const item = itemOf(page, detail);
  if (!isDrawing(page) || !item) return null;
  const own = page.id === 'icons' ? ICON : item.name;
  const component = (detail.id.includes('/') && componentAt(board, detail)?.name) || own;
  const shown = component === own;
  const kind = shown && page.id === 'icons' ? item.name : undefined;
  return <UsedBy key={`${component} ${kind}`} {...{ design, component, profile, shown, kind }} />;
}

export function usePageInspect(design: Design, view: ReviewView, page: Page, reviewing: Reviewing) {
  const profile = view.look.profile.id;
  const inspect = usePartInspect(view, `style ${page.id}`);
  const subject = useMemo(() => subjectOf(design, page, profile), [design, page, profile]);
  return {
    inspect: holding(inspect, (part) => HELD.test(part.id)),
    subject,
    onComment: reviewing.readOnly ? undefined : reviewing.commentOn,
  };
}
