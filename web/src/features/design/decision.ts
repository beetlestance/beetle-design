/* A screen's approval as one line. */
import type { DesignDecision } from '@beetle-design/contracts';
import { personOf, type People } from '../../app/people.js';
import { when } from '../home/when.js';
import { labelOfId, type Version } from './versions.js';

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
