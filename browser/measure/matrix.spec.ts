/* The acceptance measurement: Matrix with the 20,000-shot bundle (tools/acceptance), then the
   time each other screen takes to open on it. Run by `npm run measure:matrix`, never in CI. */
import { writeFile } from 'node:fs/promises';
import { cpus, arch, totalmem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { domCount, observeLongTasks, scrollThrough, timeTo } from './probe.js';

const PROJECT = '/projects/acceptance-matrix/review';
const OUT = fileURLToPath(new URL('../../dist/browser/measure.json', import.meta.url));
const results: Record<string, unknown> = {
  machine: { arch: arch(), cores: cpus().length, memoryGiB: Math.round(totalmem() / 2 ** 30) },
};

/** The JavaScript heap in use, from the Chrome DevTools Protocol, in MiB. */
async function heapMiB(page: Page): Promise<number> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const used = metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0;
  return Math.round(used / 2 ** 20);
}

test.afterAll(async () => {
  await writeFile(OUT, `${JSON.stringify(results, null, 2)}\n`);
});

test('Matrix: first cells, a scroll through every row, DOM size and memory', async ({ page }) => {
  await observeLongTasks(page);
  await page.goto(`${PROJECT}?view=matrix`);
  const firstCell = await timeTo(page, '[role="gridcell"]');
  const firstThumbnail = await timeTo(page, '[role="gridcell"] img', true);
  const opened = { firstCellMs: firstCell, firstThumbnailMs: firstThumbnail, ...(await domCount(page)) };
  const heapOpenMiB = await heapMiB(page);
  const scroll = await scrollThrough(page, 600);
  results.matrix = { ...opened, heapOpenMiB, scroll, heapAfterScrollMiB: await heapMiB(page) };
  console.log(JSON.stringify(results.matrix, null, 2));
  // The grid is windowed: a whole scroll never holds more than a few screens of cells.
  expect(scroll.maxCells).toBeLessThan(400);
});

const OPENS: [string, string, string, boolean][] = [
  ['review', `${PROJECT}?case=case-1250`, '[role="main"] img, main img', true],
  ['coverage', `${PROJECT}?view=coverage`, '.ls-row', false],
  ['findings', `${PROJECT}?view=findings`, '.ls-row', false],
];

for (const [name, path, ready, image] of OPENS) {
  test(`${name}: time to open`, async ({ page }) => {
    await page.goto(path);
    const openMs = await timeTo(page, ready, image);
    results[name] = { openMs, ...(await domCount(page)), heapMiB: await heapMiB(page) };
    console.log(name, JSON.stringify(results[name]));
  });
}
