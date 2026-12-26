/* A state's approval: its decision, and it as one line. */
import type { DesignDecision } from '@beetle-design/contracts';
import { personOf, type People } from '../../app/people.js';
import { when } from '../home/when.js';
import { labelOfId, type Version } from './versions.js';

/** The state's decision; the installation answers one for each state it covers. */
export const decisionFor = (
  decisions: readonly DesignDecision[] | undefined,
  screen: string,
  state: string,
): DesignDecision | undefined => decisions?.find((d) => d.screen === screen && d.state === state);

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
