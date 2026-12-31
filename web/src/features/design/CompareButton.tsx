/* Compare, in the bar of a design's Review: what is on view can be held against an earlier version,
   the implementation (a screen) or the variants. A component or Stylesheet page of a design that has
   had no variant has only the earlier version, so there a press compares. Filled while comparing,
   and pressed again it stops. */
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { CompareControl } from '../../components/CompareControl.js';
import { CompareOff } from '../../components/DockParts.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { MenuButton, type MenuRow } from '../../components/Menu.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { useDirections } from '../directions/data.js';
import { changing } from '../directions/model.js';
import { linkedPart, partNamed } from '../directions/parts.js';
import { useParts } from '../directions/useParts.js';
import { useSeen } from '../directions/sameVariants.js';
import { useSides } from '../sides/context.js';
import { toImplementation, WITH_PARAM, type DesignPlace } from '../sides/links.js';
import { decisionFor } from './decision.js';
import { useDesignReview } from './reviewData.js';
import { lookOf, useQueryChange, withQuery } from './view.js';
import { DRAFT, earlierThan, labelOfId } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

/** What the menu is asked about. */
export interface Compared {
  screen: string;
  place: DesignPlace;
}

function useEarlierRow({ project, answer, version }: ReadyWorkspace, { screen, place }: Compared): MenuRow {
  const [, change] = useQueryChange();
  const review = useDesignReview(project).data;
  const other = earlierThan(answer.versions, version)?.id;
  const row = { id: 'version', name: 'An earlier version' };
  if (other === undefined) return { ...row, off: 'There is no earlier named version yet' };
  const [, state = ''] = place.key.split('/');
  const approved = decisionFor(review?.decisions, screen, state)?.version === other;
  return {
    ...row,
    status: [labelOfId(answer.versions, other), approved && 'approved'].filter(Boolean).join(' · '),
    onPick: () => change({ against: other, sel: undefined, panel: undefined }, false),
  };
}

/** Only a project that has both sides has this row. */
function useImplementationRow(place: DesignPlace): MenuRow[] {
  const sides = useSides();
  const [params] = useQueryChange();
  const navigate = useNavigate();
  if (!sides.both) return [];
  const row = { id: 'implementation', name: 'The implementation' };
  if (!sides.pairing?.unitOf(place.key)?.item) return [{ ...row, off: 'This state has no screenshot' }];
  const to = new URL(toImplementation(sides, 'review', params, place), window.location.origin);
  const query = withQuery(to.searchParams, { [WITH_PARAM]: 'beside' });
  return [{ ...row, onPick: () => void navigate(`${to.pathname}?${query.toString()}`) }];
}

/** The state Compare on variants opens on, when not the one on view: that one is kept where a
    variant is known to change it, and where nothing is known yet. */
function openingState({ design }: ReadyWorkspace, known: string[], { screen, place }: Compared): string | undefined {
  const [, state = ''] = place.key.split('/');
  if (known.includes(state)) return undefined;
  const own = design.screens.find((s) => s.id === screen)?.states ?? [];
  return own.find((s) => known.includes(s.id))?.id ?? known[0];
}

/** Only a design that has had variants has this row. */
function useVariantsRow(workspace: ReadyWorkspace, at: Compared): MenuRow[] {
  const { project, answer } = workspace;
  const [params, change] = useQueryChange();
  const directions = useDirections(project, { every: 10_000 }).data?.directions ?? [];
  const seen = useSeen(project, answer.head.id);
  if (directions.length === 0) return [];
  const { screen } = at;
  const here = changing(directions, screen, (d, id) => seen(d, id)?.same === true);
  const open = directions.filter((d) => d.state === 'open');
  const none = open.length > 0 ? 'none change this screen' : `${directions.length} closed`;
  const known = open.flatMap((d) => seen(d, screen)?.differs ?? []);
  return [
    {
      id: 'variants',
      name: 'Variants',
      status: here > 0 ? `${here} for this screen` : none,
      onPick: () => {
        const state = openingState(workspace, known, at);
        // Variants are held against the head: a draft followed is still followed on leaving them.
        const version = params.get('version') === DRAFT ? DRAFT : undefined;
        change({ compare: 'variants', version, ...(state === undefined ? {} : { state }) }, false);
      },
    },
  ];
}

function Choose({ workspace, screen, place }: { workspace: ReadyWorkspace } & Compared) {
  const earlier = useEarlierRow(workspace, { screen, place });
  const implementation = useImplementationRow(place);
  const variants = useVariantsRow(workspace, { screen, place });
  const entries = [earlier, ...implementation, ...variants];
  const [only] = entries;
  if (entries.length === 1 && only?.off !== undefined) return <CompareOff why={only.off.toLowerCase()} />;
  return (
    <CompareControl
      on={false}
      button={
        <MenuButton
          className="icon-btn dock-compare"
          aria-label="Compare"
          hover="Compare"
          menu={{ label: 'Compare with', entries, place: 'above' }}
        >
          <Icon name="board" />
          <ShortLabel text="Compare" />
        </MenuButton>
      }
    />
  );
}

/** The variants of the part on view, read once the menu is asked for. */
function usePartRow(workspace: ReadyWorkspace, asked: boolean): MenuRow[] {
  const { project, design } = workspace;
  const [params, change] = useQueryChange();
  const directions = useDirections(project, { every: 10_000 }).data?.directions ?? [];
  const open = directions.filter((d) => d.state === 'open');
  const look = lookOf(design, params, useTheme());
  const parts = useParts(workspace, asked ? open : [], look.skin.id);
  const linked = linkedPart(design, params);
  if (directions.length === 0 || !linked) return [];
  const part = partNamed(parts.lists, linked);
  const kind = linked.kind;
  const looks = asked ? open.map((d) => parts.looks(d, part)) : [];
  const counted = asked && !looks.includes('comparing');
  const here = looks.filter((is) => is === 'differs').length;
  const none = open.length > 0 ? `none change this ${kind}` : `${directions.length} closed`;
  const status = () => {
    if (open.length === 0) return none;
    if (!counted) return `${open.length} open`;
    return here > 0 ? `${here} for this ${kind}` : none;
  };
  return [
    {
      id: 'variants',
      name: 'Variants',
      status: status(),
      onPick: () => {
        const version = params.get('version') === DRAFT ? DRAFT : undefined;
        change({ compare: 'variants', version, comment: undefined }, false);
      },
    },
  ];
}

/** Compare on a component or Stylesheet page: with the named version before the one on view, or, in
    a design that has had variants, with them. */
export function ComparePart({ workspace }: { workspace: ReadyWorkspace }) {
  const { answer, version } = workspace;
  const [, change] = useQueryChange();
  const [asked, setAsked] = useState(false);
  const other = earlierThan(answer.versions, version)?.id;
  const variants = usePartRow(workspace, asked);
  const toVersion = () => change({ against: other, sel: undefined, panel: undefined }, false);
  if (variants.length > 0) {
    const row = { id: 'version', name: 'An earlier version' };
    const earlier: MenuRow =
      other === undefined
        ? { ...row, off: 'There is no earlier named version yet' }
        : { ...row, status: labelOfId(answer.versions, other), onPick: toVersion };
    return (
      <CompareControl
        on={false}
        button={
          <MenuButton
            className="icon-btn dock-compare"
            aria-label="Compare"
            hover="Compare"
            onPointerDown={() => setAsked(true)}
            onFocus={() => setAsked(true)}
            menu={{ label: 'Compare with', entries: [earlier, ...variants], place: 'above' }}
          >
            <Icon name="board" />
            <ShortLabel text="Compare" />
          </MenuButton>
        }
      />
    );
  }
  if (other === undefined) return <CompareOff why="there is no earlier named version yet" />;
  return (
    <CompareControl
      on={false}
      button={
        <button
          type="button"
          className="icon-btn dock-compare"
          aria-label="Compare"
          {...tip(`Compare with ${labelOfId(answer.versions, other)}`)}
          onClick={toVersion}
        >
          <Icon name="board" />
          <ShortLabel text="Compare" />
        </button>
      }
    />
  );
}

function Stop({ onStop, ways }: { onStop: () => void; ways?: ReactNode }) {
  return (
    <CompareControl
      on
      ways={ways}
      button={
        <button
          type="button"
          className="icon-btn dock-compare"
          aria-label="Stop comparing"
          aria-pressed
          {...tip('Stop comparing (Escape)')}
          onClick={onStop}
        >
          <Icon name="board" />
          <ShortLabel text="Compare" />
        </button>
      }
    />
  );
}

export function CompareButton(
  props: { workspace: ReadyWorkspace } & (
    { on: true; onStop: () => void; ways?: ReactNode } | ({ on?: false } & Compared)
  ),
) {
  if (props.on) return <Stop onStop={props.onStop} ways={props.ways} />;
  return <Choose {...props} />;
}
