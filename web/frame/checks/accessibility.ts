/* axe-core over the rendered page: the WCAG 2.2 A and AA rules. */
import axe from 'axe-core';
import type { Severity } from '../protocol.js';
import type { Problem } from './problem.js';

const SEVERITY: Record<string, Severity> = {
  critical: 'error',
  serious: 'error',
  moderate: 'warning',
  minor: 'notice',
};

const RULES: axe.RunOptions = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
};
const COLOUR: axe.RunOptions = { runOnly: { type: 'rule', values: ['color-contrast'] } };

interface Contrast {
  contrastRatio: number;
  expectedContrastRatio: string;
  fgColor: string;
  bgColor: string;
}

const isContrast = (data: unknown): data is Contrast =>
  typeof data === 'object' && data !== null && 'contrastRatio' in data && 'expectedContrastRatio' in data;

/** What was measured, in our words where axe gives numbers, else in axe's. */
function said(rule: axe.Result, node: axe.NodeResult): { message: string; found: string } {
  const data: unknown = node.any[0]?.data;
  if (rule.id === 'color-contrast' && isContrast(data))
    return {
      message: `Text contrast is ${data.contrastRatio}:1; it needs ${data.expectedContrastRatio}.`,
      found: `${data.fgColor} on ${data.bgColor}`,
    };
  const checks = [...node.all, ...node.any, ...node.none].map((c) => c.message);
  return { message: `${rule.help}.`, found: checks[0] ?? node.html };
}

function elementOf(node: axe.NodeResult): Element {
  const target = node.target[0];
  return (typeof target === 'string' && document.querySelector(target)) || document.body;
}

export async function accessibility(colourOnly: boolean): Promise<Problem[]> {
  const result = await axe.run(document, {
    ...(colourOnly ? COLOUR : RULES),
    resultTypes: ['violations'],
    iframes: false,
  });
  return result.violations.flatMap((rule) =>
    rule.nodes.map((node) => ({
      check: 'Accessibility' as const,
      rule: rule.id,
      severity: SEVERITY[node.impact ?? rule.impact ?? ''] ?? 'warning',
      element: elementOf(node),
      ...said(rule, node),
    })),
  );
}
