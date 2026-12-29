/* A finding of Break UI in Checks: the page it breaks, with the numbers of every finding on that
   page. The open one is lit; pressing another opens it. Worst case's page serves each finding it
   shows, so going between those draws nothing again. */
import type { Anchor } from '../../../../frame/protocol.js';
import { PartName } from '../../../components/PartName.js';
import type { Shown } from '../../checks/Detail.js';
import { partsOfPlace, type Finding } from '../breaking/findings.js';
import { profileOf, screenContent } from '../breaking/screen.js';
import { pageOf } from '../breaking/store.js';
import { worstWith } from '../breaking/worst.js';
import { LivePicture } from '../LivePicture.js';
import { drawingOf, stateName, type Design, type Drawing } from '../model.js';
import { onPart, partName } from '../partName.js';
import { reviewAt, type At } from '../problemAt.js';
import { useQueryChange } from '../view.js';
import { BreakMarks } from './BreakMarks.js';
import { ALL_SIZES, type BreakProblem } from './breakProblems.js';
import { drawnAt, findingLink } from './link.js';
import type { NumberedMark } from './marks.js';

type Viewport = Design['file']['viewports'][number];

/** Worst case's page where it shows the finding at this place, else the finding's own. */
function contentAt(design: Design, { at: screen, finding, result }: BreakProblem, place: string) {
  const broke = result.worst[place];
  if (broke && finding.worst.includes(place)) {
    const content = screenContent(design, screen, profileOf(screen)).in(finding.state);
    return { worst: true, fixture: worstWith(content, broke) };
  }
  const page = pageOf(design, screen, finding, place);
  return { worst: false, fixture: 'fixture' in page ? page.fixture : undefined };
}

/** The other findings that page shows there: Worst case's, or those the same values break. */
function onPage({ left, finding }: BreakProblem, place: string, worst: boolean): Finding[] {
  const uses = (f: Finding) => JSON.stringify(f.at[place]?.uses ?? f.uses);
  return left.filter(
    (f) =>
      f === finding ||
      // "No limit" is not a break to see.
      (f.problem !== 'no-limit' &&
        f.places.includes(place) &&
        (worst ? f.worst.includes(place) : uses(f) === uses(finding))),
  );
}

/** Numbered as in the list, the open one first so that it gets the best place. */
function numbered(problem: BreakProblem, shown: Finding[]): NumberedMark[] {
  const { left, finding: open } = problem;
  return [open, ...shown.filter((f) => f !== open)].map((finding) => ({
    finding,
    n: left.indexOf(finding) + 1,
    selected: finding === open,
    spots: finding.anchors.map((anchor, i) => ({ anchor, copy: i === 0 ? finding.row : undefined })),
  }));
}

interface PictureProps {
  problem: BreakProblem;
  marks: NumberedMark[];
  anchors: Anchor[];
  drawing: Drawing;
  viewport: Viewport;
}

function BreakPicture({ problem, marks, anchors, drawing, viewport }: PictureProps) {
  const [, change] = useQueryChange();
  const { at: screen, finding } = problem;
  const reveal = finding.anchors[0];
  return (
    <LivePicture
      drawing={drawing}
      viewport={viewport}
      anchor={reveal}
      row={finding.row}
      anchors={anchors}
      title={`${screen.title} with the content that breaks it`}
      over={(rects, scale) => (
        <div className="dz-overlay">
          <BreakMarks
            marks={marks}
            rects={rects}
            scale={scale}
            width={viewport.width}
            height={viewport.height}
            // The severity chosen may not be the other one's.
            onSelect={(other) => change({ problem: `${screen.id}|break:${other.key}`, show: undefined })}
          />
        </div>
      )}
    />
  );
}

/** The page the finding is looked at on, at a place. */
function drawnFor(design: Design, problem: BreakProblem, place: string) {
  const { finding, at: screen } = problem;
  const state = screen.states.find((s) => s.id === finding.state) ?? (screen.states[0] as (typeof screen.states)[0]);
  const widest = [...design.file.viewports].sort((a, b) => b.width - a.width)[0] as Viewport;
  const { condition, viewport: sizeId } = partsOfPlace(place);
  const under = condition ? [condition] : [];
  const picked = design.file.viewports.find((v) => v.id === sizeId) ?? widest;
  const { viewport, conditions } = drawnAt(design, picked, under);
  const { worst, fixture } = contentAt(design, problem, place);
  const drawing = drawingOf(design, {
    screen,
    state,
    profile: profileOf(screen),
    skin: design.file.skins[0]?.id ?? '',
    fixture,
    conditions,
  });
  return { state, under, picked, viewport, worst, drawing };
}

export function showBreak(at: At, problem: BreakProblem, asked: string): Shown {
  const { design } = at.workspace;
  const { finding, at: screen } = problem;
  const place = asked === ALL_SIZES ? (finding.places[0] ?? '') : asked;
  const { state, under, picked, viewport, worst, drawing } = drawnFor(design, problem, place);
  const shown = onPage(problem, place, worst);
  // In the list's order whichever is open, so the page is asked for the same parts.
  const anchors = problem.left.filter((f) => shown.includes(f)).flatMap((f) => f.anchors);
  const link = findingLink(design, finding, pageOf(design, screen, finding, place), at.params);
  return {
    at: `${screen.title} · ${stateName(state.id)}`,
    picture: (
      <BreakPicture
        // Another page is another frame.
        key={worst ? `worst:${place}` : `${finding.key}:${place}`}
        {...{ problem, anchors, drawing, viewport }}
        marks={numbered(problem, shown)}
      />
    ),
    on: finding.anchors[0] && (
      <PartName
        said={onPart(partName(design, finding.anchors[0], profileOf(screen), screen.id), finding.anchors[0].id)}
        id={finding.anchors[0].id}
      />
    ),
    more: <p className="ck-more">{finding.happens}</p>,
    to: reviewAt(at, screen.id, {
      ...link,
      profile: profileOf(screen),
      // The size or condition chosen here, not the one Review would pick.
      vp: picked.id,
      at: under.join(',') || undefined,
    }),
  };
}
