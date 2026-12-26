/* A state's approval: which decision covers it, and it as one line. */
import type { DesignDecision } from '@beetle-design/contracts';
import { personOf, type People } from '../../app/people.js';
import { when } from '../home/when.js';
import { labelOfId, type Version } from './versions.js';

/** A state's own decision, else the whole screen's. */
export const decisionFor = (
  decisions: readonly DesignDecision[] | undefined,
  screen: string,
  state: string,
): DesignDecision | undefined =>
  decisions?.find((d) => d.screen === screen && d.state === state) ??
  decisions?.find((d) => d.screen === screen && d.state === undefined);

export function approvalLine(
  decision: DesignDecision,
  versions: readonly Version[],
  people: People | undefined,
  /** It was approved at an earlier version and holds here. */
  unchanged = false,
): string {
  const by = personOf(people, decision.decidedBy).name;
  const at = when.format(new Date(decision.decidedAt));
  const line = `Approved · ${by} · ${at} · ${labelOfId(versions, decision.version)}`;
  return unchanged ? `${line} · unchanged` : line;
}
