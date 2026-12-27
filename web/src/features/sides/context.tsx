/* The two sides of the project on screen: both the live design and the implementation, whichever
   one the page shows, and how they pair. A project with one side has only that one. */
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import type { DesignResponse } from '@beetle-design/contracts';
import { useDesign, useDrawnVersion } from '../design/data.js';
import type { Design } from '../design/model.js';
import { askedId, type Version } from '../design/versions.js';
import { askedVersion } from '../design/view.js';
import type { ReviewModel } from '../review/model.js';
import { useRevision } from '../review/useRevision.js';
import { useSidesAnswer } from './data.js';
import { pairSides, type Pairing } from './pairing.js';

export type Side = 'design' | 'implementation';

export interface Sides {
  project: string;
  /** The side on screen. */
  side: Side;
  /** The project has both; the rest may still be on its way. */
  both: boolean;
  answer?: DesignResponse | undefined;
  /** The design's version that the sides are paired by. */
  version?: Version | undefined;
  design?: Design | undefined;
  model?: ReviewModel | undefined;
  pairing?: Pairing | undefined;
  /** The other side could not be read, so nothing pairs. */
  failed: boolean;
  /** Still finding out what pairs. */
  pending: boolean;
  /** Set when it is not known which sides there are: asks again. */
  retry?: (() => void) | undefined;
}

const ONE: Sides = { project: '', side: 'implementation', both: false, failed: false, pending: false };
const Context = createContext<Sides>(ONE);

export const useSides = () => useContext(Context);

type Revision = ReturnType<typeof useRevision>;

/** The design's version in the link; else, for the implementation, the one its upload says it was built
    from, once that is known; else the newest named one, or the head. */
function versionIdFor(answer: DesignResponse | undefined, side: Side, asked: string | null, revision: Revision) {
  if (asked !== null || side === 'design') return askedId(answer, asked);
  if (revision.isPending) return undefined;
  return revision.data?.revision.design?.id ?? askedId(answer, asked);
}

function useDesignSide(side: Side, both: boolean, asked: string | null, at: { project: string; revision: Revision }) {
  const { project, revision } = at;
  const { data: answer, isError } = useDesign(project, both ? false : 'off');
  const read = useDrawnVersion(project, answer, both ? versionIdFor(answer, side, asked, revision) : undefined);
  return { ...read, answer, unread: isError || read.failed };
}

/** Whether the project has both sides, and whether that is known yet. */
function useBoth(project: string) {
  const { data, isPending, isError, refetch } = useSidesAnswer(project);
  const retry = useCallback(() => void refetch(), [refetch]);
  return {
    both: Boolean(data?.design && data.implementation),
    isPending,
    retry: isError && !data ? retry : undefined,
  };
}

export function SidesProvider(props: { project: string; side: Side; params: URLSearchParams; children: ReactNode }) {
  const { project, side, params, children } = props;
  const { both, isPending, retry } = useBoth(project);
  const revision = useRevision(project, params.get('revision') ?? 'latest', both);
  const { answer, version, design, unread } = useDesignSide(side, both, askedVersion(params), { project, revision });
  const model = revision.data;
  const failed = unread || revision.isError;
  const pairing = useMemo(() => (design && model ? pairSides(design, model) : undefined), [design, model]);
  const pending = isPending || (both && !failed && !pairing);
  const value = useMemo((): Sides => {
    if (!both) return { ...ONE, project, side, pending, retry };
    return { project, side, both, answer, version, design, model, pairing, failed, pending };
  }, [project, side, both, answer, version, design, model, pairing, failed, pending, retry]);
  return <Context value={value}>{children}</Context>;
}
