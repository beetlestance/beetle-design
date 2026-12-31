/* Findings a person sorted into bug, expected or can't happen, kept by the installation. One is left
   out while its answer holds for every field it stands for: until the same problem shows at a smaller
   size, a field's schema changes, another field breaks the same way, or the comment of a bug is
   resolved. */
import { fingerprint, type DesignComment, type DesignSorted, type Schema } from '@beetle-design/contracts';
import type { Design } from '../model.js';
import type { Finding } from '../breaking/findings.js';
import { fromText, placesText } from './words.js';

export type Answer = DesignSorted['choice'];

export const ANSWERS: Record<Answer, string> = { bug: 'Bug', expected: 'Expected', never: 'Can’t happen' };

const resolvedBug = (entry: DesignSorted, comments: DesignComment[]) =>
  entry.choice === 'bug' && comments.find((c) => c.id === entry.comment)?.status === 'resolved';

/** Why it no longer holds, whatever is found; undefined while it does. `schemaOf` reads a field's
    schema as the screen shows it now. */
export function endedBy(
  entry: DesignSorted,
  schemaOf: (field: string) => Schema | undefined,
  comments: DesignComment[],
): string | undefined {
  for (const { field, schema } of [entry, ...(entry.also ?? [])]) {
    const now = schemaOf(field);
    if (!now) return `The screen no longer shows ${field}.`;
    if (schema !== fingerprint(now)) return `Listed again: the schema of ${field} changed.`;
  }
  return resolvedBug(entry, comments) ? 'Listed again if it still breaks: its comment is resolved.' : undefined;
}

/** Whether the kept rule and the finding's are the same, or the kept value and its own. */
function same({ problem }: DesignSorted, finding: Finding): boolean {
  const [rule = '', kind] = problem.split(':');
  if (kind !== undefined && finding.value !== kind) return false;
  return finding.problem === problem || finding.rules.includes(rule);
}

/** The same problem at the same length or longer. An answer kept before Break UI of a value
    that has no length names the value too: `touches-neighbour:missing`. */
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

/** A field a finding stands for. */
type Field = NonNullable<Finding['also']>[number];

/** The finding's own field, then the others it stands for. */
export const fieldsOf = ({ field, name, schema, also = [] }: Finding): Field[] => [{ field, name, schema }, ...also];

/** Whether the answer was given for this field, with the schema the field has now. */
function answers(entry: DesignSorted, { field, schema }: Field): boolean {
  const kept = entry.field === field ? entry.schema : entry.also?.find((a) => a.field === field)?.schema;
  return kept === fingerprint(schema);
}

/** The answers on this screen that hold for what the finding does now. */
const holding = (finding: Finding, screen: string, { entries, comments }: Sorting) =>
  entries.filter(
    (e) =>
      e.screen === screen &&
      !resolvedBug(e, comments) &&
      // A finding still being measured has no length yet: an answer for its problem holds until then.
      (finding.measuring ? same(e, finding) : covers(e, finding)),
  );

/** Each field of the finding with the answer that holds for it, if one does. */
export function answeredFields(finding: Finding, screen: string, sorting: Sorting) {
  const found = holding(finding, screen, sorting);
  return fieldsOf(finding).map((f) => ({ ...f, entry: found.find((e) => answers(e, f)) }));
}

/** The answer that leaves the finding out: one that holds for every field it stands for. An answer
    from before answers named their fields (no `also`) holds for the whole finding of its field, as
    it did then. */
export function sortedAs(finding: Finding, screen: string, sorting: Sorting): DesignSorted | undefined {
  const [own] = fieldsOf(finding) as [Field, ...Field[]];
  const old = holding(finding, screen, sorting).find((e) => e.also === undefined && answers(e, own));
  if (old) return old;
  const fields = answeredFields(finding, screen, sorting);
  return fields.every((f) => f.entry) ? fields[0]?.entry : undefined;
}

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
