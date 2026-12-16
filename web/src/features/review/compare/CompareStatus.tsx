/* The line above the pair while comparing: the capture's status in words (changed with its
   region count, unchanged, added, removed or ambiguous), what Before lacks, dimensions that
   differ, and for an ambiguous slot the choice of capture. */
import type { ReactNode } from 'react';
import { ApiError } from '../../../app/api.js';
import type { ReviewModel } from '../model.js';
import { labelOf } from '../selection.js';
import type { Regions } from './data.js';
import { dims, KIND_WORD, type ChangeKind, type Pair } from './matching.js';
import type { Comparing } from './useComparing.js';

export function KindChip({ kind }: { kind: ChangeKind }) {
  return (
    <span className={`cmp-kind k-${kind}`}>
      <span className="cmp-dot" aria-hidden="true" />
      {KIND_WORD[kind]}
    </span>
  );
}

/** "Light · Desktop", with the variant when there is one. */
export function slotName(model: ReviewModel, at: { skin: string; viewport: string; variant: string }): string {
  return [labelOf(model.skins, at.skin), labelOf(model.viewports, at.viewport), at.variant].filter(Boolean).join(' · ');
}

function busyFor(error: unknown): number | undefined {
  return error instanceof ApiError && error.code === 'regions_busy' ? (error.retryAfter ?? 2) : undefined;
}

function compared(r: Regions): ReactNode {
  if (r.outcome === 'refused') return <span>Its regions were not found: {r.reason?.message ?? 'refused'}</span>;
  if (r.visible === false) return <span>no visible difference</span>;
  if (r.mostDiffers) return <span>most of the image differs</span>;
  const n = r.regions.length;
  if (n === 0) return <span>only the size differs</span>;
  return <b>{`${n} region${n === 1 ? '' : 's'}`}</b>;
}

/** Where a changed capture differs, as the installation found it. */
function RegionsText({ regions }: { regions: Comparing['regions'] }) {
  if (regions.data) return compared(regions.data);
  if (regions.isError)
    return (
      <>
        <span>Its regions could not be found: {(regions.error as Error).message}</span>
        <button type="button" className="btn ghost cmp-mini" onClick={() => void regions.refetch()}>
          Retry
        </button>
      </>
    );
  const wait = busyFor(regions.failureReason);
  if (wait !== undefined) return <span>The installation is busy; asking again in {wait} s</span>;
  return <span>finding where it changed</span>;
}

function ChangedLine({ cmp, pair }: { cmp: Comparing; pair: Pair }) {
  const before = pair.before;
  const sized = before && dims(before) !== dims(pair.after);
  const aligned = cmp.mode === 'swipe' || cmp.mode === 'diff' ? ': aligned at the top' : '';
  const hidden = cmp.mode === 'alone' ? `Before ${cmp.labels.before} hidden: Beside or Swipe shows it` : '';
  return (
    <>
      <RegionsText regions={cmp.regions} />
      <span className="dim">· since {cmp.labels.before}</span>
      {sized && <b>{`Dimensions ${dims(before)} → ${dims(pair.after)}${aligned}`}</b>}
      {hidden && <span className="dim">· {hidden}</span>}
    </>
  );
}

/** Buttons that pick one of an ambiguous slot's captures. */
function Pick(props: { label: string; count: number; at: number; onPick: (i: number) => void }) {
  return (
    <div className="seg cmp-pick" role="group" aria-label={props.label}>
      {Array.from({ length: props.count }, (_, i) => (
        <button key={i} type="button" aria-pressed={i === props.at} onClick={() => props.onPick(i)}>
          Capture {i + 1}
        </button>
      ))}
    </div>
  );
}

function AmbiguousLine({ cmp, pair, onShot }: { cmp: Comparing; pair: Pair; onShot: (id: string) => void }) {
  const { before, after } = cmp.labels;
  const at = Math.max(0, pair.afters.indexOf(pair.after.id));
  return (
    <>
      <span>
        {pair.befores.length} in {before}, {pair.afters.length} in {after}: they cannot be paired.
      </span>
      {pair.afters.length > 1 && (
        <Pick
          label="Which After capture"
          count={pair.afters.length}
          at={at}
          onPick={(i) => onShot(pair.afters[i] ?? '')}
        />
      )}
      {pair.befores.length > 1 && (
        <Pick label="Which Before capture" count={pair.befores.length} at={cmp.pick} onPick={cmp.setPick} />
      )}
    </>
  );
}

function Detail({
  model,
  cmp,
  pair,
  onShot,
}: {
  model: ReviewModel;
  cmp: Comparing;
  pair: Pair;
  onShot: (id: string) => void;
}) {
  const { before, after } = cmp.labels;
  if (pair.kind === 'changed') return <ChangedLine cmp={cmp} pair={pair} />;
  if (pair.kind === 'unchanged') return <span>since {before} · Same bytes in both revisions</span>;
  if (pair.kind === 'added')
    return (
      <span>
        in {after} · {before} has no {slotName(model, pair.after)} capture of this case
      </span>
    );
  return <AmbiguousLine cmp={cmp} pair={pair} onShot={onShot} />;
}

export function CompareStatus(props: { model: ReviewModel; cmp: Comparing; pair: Pair; onShot: (id: string) => void }) {
  return (
    <div className="cmp-status" role="status">
      <KindChip kind={props.pair.kind} />
      <Detail {...props} />
    </div>
  );
}
