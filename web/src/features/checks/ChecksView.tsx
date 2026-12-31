/* Checks, on both sides: what is wrong, how bad, where, and show me. The screens at the left,
   worst first; the distinct problems in the middle; the chosen one with its picture at the right.
   The screen (`of`), the severity (`show`) and the problem (`problem`) are in the link.
   Styles: styles/checks.css and checks-notes.css. */
import { useEffect, type ReactNode } from 'react';
import { Message } from '../../components/Message.js';
import { useQueryChange, type Change } from '../design/view.js';
import { Detail, type Shown } from './Detail.js';
import { ProblemList } from './ProblemList.js';
import { SEVERITIES, worstProblems, type Problem, type ScreenRef, type Severity } from './problems.js';
import { ScreenRail } from './ScreenRail.js';

/** What a link made before Checks was one list asks for; undefined for one made since. */
export type Former = (params: URLSearchParams) => Change | undefined;

/** A `show=` of the former table says the nearest severity. */
const FORMER_SHOWN: Record<string, Severity> = {
  missing: 'broken',
  unloadable: 'broken',
  errors: 'error',
  warnings: 'warning',
};

const severityOf = (asked: string | null) => SEVERITIES.find((s) => s === asked) ?? FORMER_SHOWN[asked ?? ''];

export interface ChecksProps<P extends Problem> {
  screens: ScreenRef[];
  problems: P[];
  /** States there are, for "4 problems in 5 states". */
  states: number;
  /** And components with a problem of their own, for "… and 1 component". */
  components?: number | undefined;
  /** Components drawn on their own pages, said where there are no states. */
  pages?: number | undefined;
  /** Not everything was looked at yet. */
  pending?: boolean | undefined;
  /** Break UI is still finding more of them. */
  soFar?: boolean | undefined;
  /** The heading in place of "No problems", where not everything was looked at. */
  unread?: ((screen: ScreenRef | undefined) => string | undefined) | undefined;
  /** Break UI's run, above the list. */
  run: ReactNode;
  /** Above the list: how far the checks are, and what they could not do. */
  notes?: ReactNode;
  /** Under the list. */
  foot?: ReactNode;
  /** In place of the detail when nothing was found. */
  nothing: ReactNode;
  /** In place of the detail for a screen chosen with no problem. */
  onScreen: (screen: ScreenRef) => ReactNode;
  show: (problem: P, place: string) => Shown;
  former: Former;
  /** A page of its own, listed above the screens; `shown` while the link asks for it. */
  other?: { label: string; shown: boolean; onPick: () => void; page: ReactNode } | undefined;
}

/** Rewrites a former link once its place is known. */
function useFormer(former: Former) {
  const [params, change] = useQueryChange();
  const next = former(params);
  useEffect(() => {
    if (next) change(next);
  }, [next, change]);
}

/** The screens at the left, under the entry of the other page where there is one. */
function Rail(props: {
  screens: ScreenRef[];
  problems: Problem[];
  pending: boolean | undefined;
  other: ChecksProps<Problem>['other'];
  chosen: string | undefined;
  onPick: (screen: string | undefined) => void;
}) {
  const { other, chosen, ...rail } = props;
  const top = other && { label: other.label, current: other.shown, onPick: other.onPick };
  return <ScreenRail {...rail} chosen={other?.shown ? undefined : chosen} top={top} />;
}

const withRail = (rail: ReactNode, page: ReactNode) => (
  <>
    {rail}
    {page}
  </>
);

/** What a link to a screen or a problem takes out of one to the other page. */
const NO_PAGE = { page: undefined, value: undefined };

/** Nothing is listed yet, and more is on its way. */
const filling = (pending: boolean | undefined, problems: readonly unknown[]) =>
  (pending && problems.length === 0) || undefined;

export function ChecksView<P extends Problem>(props: ChecksProps<P>) {
  const { screens, problems, states, components, pages, pending, run, notes, foot, nothing, onScreen, show, former } =
    props;
  const [params, change] = useQueryChange();
  useFormer(former);
  const of = screens.find((s) => s.id === params.get('of'));
  const here = worstProblems(of ? problems.filter((p) => p.screen === of.id) : problems);
  const shown = severityOf(params.get('show'));
  const list = shown ? here.filter((p) => p.severity === shown) : here;
  const chosen = list.find((p) => p.key === params.get('problem')) ?? list[0];
  const empty = () => {
    if (of && here.length === 0) return onScreen(of);
    if (problems.length === 0 && !pending) return nothing;
    return (
      <Message small role="status">
        <p>{pending ? 'Checking…' : 'No problem of this severity.'}</p>
      </Message>
    );
  };
  const rail = (
    <Rail
      {...{ screens, problems, pending }}
      other={props.other}
      chosen={of?.id}
      onPick={(id) => change({ of: id, problem: undefined, ...NO_PAGE })}
    />
  );
  if (props.other?.shown) return withRail(rail, props.other.page);
  return (
    <>
      {rail}
      <ProblemList
        {...{ here, list, states, components, pages, pending, run, notes, foot, shown }}
        screen={of}
        soFar={props.soFar}
        unread={props.unread}
        chosen={chosen?.key}
        onShow={(severity) => change({ show: severity, problem: undefined })}
        onPick={(key) => change({ problem: key })}
      />
      <section className="ck-detail" aria-label="Problem" data-pending={filling(pending, problems)}>
        {chosen ? <Detail problem={chosen} show={(place) => show(chosen, place)} /> : empty()}
      </section>
    </>
  );
}
