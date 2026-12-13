import type { Finding, ReviewModel, Shot } from '../model.js';

export type Impact = Finding['impact'];
/** Worst first, as axe orders them. */
export const IMPACTS: Impact[] = ['critical', 'serious', 'moderate', 'minor'];

export interface FindingEntry {
  /** The finding's index in the manifest, for ordering. */
  index: number;
  /** The finding's stable key: its id in links. */
  key: string;
  finding: Finding;
  /** Undefined when the manifest names a shot it does not list. */
  shot: Shot | undefined;
}

export interface RuleGroup {
  rule: string;
  worst: Impact;
  cases: number;
  entries: FindingEntry[];
}

const rank = (impact: Impact) => IMPACTS.indexOf(impact);

/** Findings grouped by rule, worst impact first, then the most findings, then by name. Within a
    rule, findings follow case order (the manifest's), so one case's findings sit together. */
export function findingGroups(model: ReviewModel): RuleGroup[] {
  const caseOrder = new Map(model.cases.map((c, i) => [c.id, i]));
  const order = (e: FindingEntry) => (e.shot ? (caseOrder.get(e.shot.case) ?? -1) : Number.MAX_SAFE_INTEGER);
  const byRule = new Map<string, FindingEntry[]>();
  model.findings.forEach((finding, index) => {
    const entry = { index, key: model.findingKey(finding), finding, shot: model.shotById(finding.shot) };
    const list = byRule.get(finding.rule);
    if (list) list.push(entry);
    else byRule.set(finding.rule, [entry]);
  });
  const groups = [...byRule].map(([rule, entries]): RuleGroup => {
    entries.sort((a, b) => order(a) - order(b) || a.index - b.index);
    const worst = IMPACTS.find((i) => entries.some((e) => e.finding.impact === i)) ?? 'minor';
    const cases = new Set(entries.map((e) => e.shot?.case ?? '')).size;
    return { rule, worst, cases, entries };
  });
  return groups.sort(
    (a, b) => rank(a.worst) - rank(b.worst) || b.entries.length - a.entries.length || a.rule.localeCompare(b.rule),
  );
}
