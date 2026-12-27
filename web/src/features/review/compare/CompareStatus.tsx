/* What the comparison says: the dock's last chip has the capture's kind and one short fact (where
   it changed, which side has no capture, sizes that differ); why regions are missing is said on
   the stage, with Retry; an ambiguous slot's choice of capture stands above its picture. None of
   it names what the path ("vs <revision>" is Before) or the dock (skin, viewport, mode) shows. */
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
  if (r.outcome === 'refused') return 'regions unknown';
  if (r.visible === false) return 'no visible difference';
  if (r.mostDiffers) return 'most of the image differs';
  const n = r.regions.length;
  if (n === 0) return 'only the size differs';
  return (
    <>
      {n} {n === 1 ? 'region' : 'regions'}
    </>
  );
}

function regionsSaid({ data, isError }: Comparing['regions']): ReactNode {
  if (data) return compared(data);
  return isError ? 'regions unknown' : 'finding regions';
}

function whyNoRegions({ data, isError, error, failureReason }: Comparing['regions']): string | undefined {
  if (data)
    return data.outcome === 'refused' ? `Its regions were not found: ${data.reason?.message ?? 'refused'}` : undefined;
  if (isError) return `Its regions could not be found: ${(error as Error).message}`;
  const wait = busyFor(failureReason);
  return wait === undefined ? undefined : `The installation is busy; asking again in ${wait} s`;
}

/** Why there are no regions to outline, or not yet: a full sentence, on the stage. */
export function RegionsNote({ regions }: { regions: Comparing['regions'] }) {
  const { isError } = regions;
  const text = whyNoRegions(regions);
  if (text === undefined) return null;
  return (
    <div className="cmp-note" role="status">
      <span>{text}</span>
      {isError && (
        <button type="button" className="btn ghost cmp-mini" onClick={() => void regions.refetch()}>
          Retry
        </button>
      )}
    </div>
  );
}

/** Buttons that pick one of an ambiguous slot's captures. */
function Pick(props: { label: string; count: number; at: number; onPick: (i: number) => void }) {
  return (
    <span className="seg cmp-capture" role="group" aria-label={props.label}>
      {Array.from({ length: props.count }, (_, i) => (
        <button key={i} type="button" aria-pressed={i === props.at} onClick={() => props.onPick(i)}>
          Capture {i + 1}
        </button>
      ))}
    </span>
  );
}

/** The choice of capture for one side of the pair, when that side has more than one. */
export function capturePick(side: 'Before' | 'After', cmp: Comparing, pair: Pair, onShot: (id: string) => void) {
  const count = side === 'After' ? pair.afters.length : pair.befores.length;
  if (pair.kind !== 'ambiguous' || count < 2) return null;
  if (side === 'Before') return <Pick label="Which Before capture" count={count} at={cmp.pick} onPick={cmp.setPick} />;
  const at = Math.max(0, pair.afters.indexOf(pair.after.id));
  return <Pick label="Which After capture" count={count} at={at} onPick={(i) => onShot(pair.afters[i] ?? '')} />;
}

/** The changed line: the regions, then sizes that differ (Beside puts each on its own panel). */
function changedSaid(cmp: Comparing, pair: Pair): ReactNode {
  const { before, after } = pair;
  const sized = before && dims(before) !== dims(after) && cmp.mode !== 'beside';
  return (
    <>
      {regionsSaid(cmp.regions)}
      {sized && ` · ${dims(before)} → ${dims(after)}`}
    </>
  );
}

const captures = (n: number) => `${n} capture${n === 1 ? '' : 's'}`;

function detailOf(cmp: Comparing, pair: Pair): ReactNode {
  if (pair.kind === 'changed') return changedSaid(cmp, pair);
  if (pair.kind === 'unchanged') return null;
  if (pair.kind === 'added') return 'no Before capture';
  return `${captures(pair.befores.length)} in Before, ${pair.afters.length} in After`;
}

/** In After's caption: what differs in the pair on view, or that the capture is removed. */
export function CompareChip({ cmp, removed }: { cmp: Comparing; removed: boolean }) {
  const pair = removed ? undefined : cmp.pair;
  const kind = removed ? (cmp.removed ? 'removed' : undefined) : pair?.kind;
  if (!kind) return null;
  const detail = pair ? detailOf(cmp, pair) : 'no After capture';
  return (
    <span className="cmp-chip" role="status">
      <KindChip kind={kind} />
      {detail && (
        <span>
          · <b>{detail}</b>
        </span>
      )}
    </span>
  );
}
