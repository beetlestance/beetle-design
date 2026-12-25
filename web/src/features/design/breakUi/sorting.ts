/* Findings a person sorted into bug, expected or can't happen, kept by the installation. One is left
   out while it holds: until the same problem shows at a smaller size, the field's schema changes, or
   the comment of a bug is resolved. */
import { fingerprint, type DesignComment, type DesignSorted, type Schema } from '@beetle-design/contracts';
import type { Design } from '../model.js';
import type { Finding } from '../breaking/findings.js';
import { fromText, placesText } from './words.js';

export type Answer = DesignSorted['choice'];

export const ANSWERS: Record<Answer, string> = { bug: 'Bug', expected: 'Expected', never: 'Can’t happen' };

/** Why it no longer holds, whatever is found; undefined while it does. */
export function endedBy(
  entry: DesignSorted,
  schema: Schema | undefined,
  comments: DesignComment[],
): string | undefined {
  if (!schema) return 'The screen no longer shows this field.';
  if (entry.schema !== fingerprint(schema)) return 'Listed again: the field’s schema changed.';
  if (entry.choice !== 'bug') return undefined;
  const comment = comments.find((c) => c.id === entry.comment);
  return comment?.status === 'resolved' ? 'Listed again if it still breaks: its comment is resolved.' : undefined;
}

/** The run's names for what was called otherwise before Break UI; a name kept since is its own. */
const WAS: Record<string, string[]> = {
  'sideways-scroll': ['page-scrolls', 'scrolls-both'],
  'off-screen': ['out-of-reach'],
  'clipped-text': ['text-cut-off', 'cut-no-way'],
  'spilled-text': ['spills'],
  overlap: ['lies-over', 'touches'],
  squashed: ['squashed'],
};

/** Whether the kept rule and the finding's are the same, or the kept value and its own. */
function same({ problem }: DesignSorted, finding: Finding): boolean {
  const [rule = '', kind] = problem.split(':');
  if (kind !== undefined && finding.value !== kind) return false;
  return finding.problem === problem || (WAS[rule] ?? [rule]).some((r) => finding.rules.includes(r));
}

/** The same problem at the same length or longer. An answer kept before Break UI may name the old
    rule, and one of a value that has no length names the value: `overlap:missing`. */
function covers(entry: DesignSorted, finding: Finding): boolean {
  const size = finding.from?.size;
  const large = entry.size !== undefined && size !== undefined && size >= entry.size;
  // What cannot happen at one size cannot at a larger one either, whatever it breaks there.
  if (entry.choice === 'never' && large) return true;
  if (!same(entry, finding)) return false;
  return large || entry.problem.includes(':') || (entry.size === undefined && size === undefined);
}

export interface Sorting {
  entries: DesignSorted[];
  comments: DesignComment[];
}

export const sortedAs = (finding: Finding, screen: string, sorting: Sorting): DesignSorted | undefined =>
  sorting.entries.find(
    (e) =>
      e.screen === screen &&
      e.field === finding.field &&
      endedBy(e, finding.schema, sorting.comments) === undefined &&
      covers(e, finding),
  );

export const unsorted = (findings: readonly Finding[], screen: string, sorting: Sorting) =>
  findings.filter((f) => !sortedAs(f, screen, sorting));

const MOST = 4000;

/** The comment a bug starts with; the reader can change it. */
export function commentOf(design: Design, finding: Finding): string {
  const { name, field, happens, text, from, cause, fix } = finding;
  return [
    `${name} (${field}): ${happens}`,
    `Value: ${text.length > 200 ? `${text.slice(0, 199)}…` : text || 'nothing'}`,
    `Where: ${placesText(design, finding)}`,
    from ? `From: ${fromText(finding)}` : '',
    finding.if ? 'Only if this is translated.' : '',
    cause ? `Cause: ${cause}` : '',
    fix ? `Fix:\n${fix}` : '',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, MOST);
}

export const saysOf = (finding: Finding) => `${finding.name}: ${finding.message}.`.slice(0, 400);
