/* axe on every screen and open state, in both themes: no WCAG 2.2 A or AA violation of any
   impact (viewer plan acceptance; docs/plans/proposed/viewer-accessibility.md). */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { A11Y_SCREENS, open, SCREENS } from '../screens.js';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

interface Violation {
  id: string;
  impact?: string | null;
  help: string;
  nodes: { target: unknown; failureSummary?: string }[];
}

/** One line per failing element, so the CI log says what to fix without opening the report. */
const describe = (violations: Violation[]) =>
  violations.flatMap((v) =>
    v.nodes.map((n) => `${v.impact ?? 'unknown'} ${v.id} (${v.help}) at ${JSON.stringify(n.target)}`),
  );

for (const scheme of ['dark', 'light'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme });
    for (const screen of [...SCREENS, ...A11Y_SCREENS]) {
      test(`axe: ${screen.name}`, async ({ page }, info) => {
        await open(page, screen);
        const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
        await info.attach('axe.json', {
          body: JSON.stringify(results.violations, null, 2),
          contentType: 'application/json',
        });
        expect(describe(results.violations)).toEqual([]);
      });
    }
  });
}
