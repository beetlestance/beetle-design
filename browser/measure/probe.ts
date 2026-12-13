/* In-page probes for the acceptance measurement. Each runs inside the browser and returns plain
   numbers; times are milliseconds from the start of the page's navigation. */
import type { Page } from '@playwright/test';

/** Waits (polling every frame) until `selector` matches, and returns when it did. */
export async function timeTo(page: Page, selector: string, loadedImage = false): Promise<number> {
  const handle = await page.waitForFunction(
    ({ selector, loadedImage }) => {
      const el = document.querySelector(selector);
      if (!el) return 0;
      if (loadedImage && !(el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0)) return 0;
      return performance.now();
    },
    { selector, loadedImage },
    { polling: 'raf', timeout: 120_000 },
  );
  return Math.round(Number(await handle.jsonValue()));
}

/** Elements in the document, and Matrix cells among them. */
export const domCount = (page: Page) =>
  page.evaluate(() => ({
    nodes: document.getElementsByTagName('*').length,
    cells: document.querySelectorAll('[role="gridcell"]').length,
  }));

/** Collects long tasks from the start of the page; read them with `longTasks`. */
export const observeLongTasks = (page: Page) =>
  page.addInitScript(() => {
    const seen: number[] = [];
    (window as unknown as { __longTasks: number[] }).__longTasks = seen;
    new PerformanceObserver((list) => list.getEntries().forEach((e) => seen.push(e.duration))).observe({
      type: 'longtask',
      buffered: true,
    });
  });

export interface ScrollResult {
  scrollHeight: number;
  frames: number;
  durationMs: number;
  frameP50: number;
  frameP95: number;
  frameMax: number;
  framesOver50ms: number;
  longTasks: number;
  longTaskTotalMs: number;
  longTaskMaxMs: number;
  maxNodes: number;
  maxCells: number;
}

/** Scrolls the Matrix from top to bottom, one step per animation frame, and records every frame's
    length, the long tasks during the scroll and the most elements the DOM held at once. */
export const scrollThrough = (page: Page, step: number) =>
  page.evaluate(async (step): Promise<ScrollResult> => {
    const grid = document.querySelector<HTMLElement>('[role="grid"]');
    if (!grid || grid.scrollHeight <= grid.clientHeight) throw new Error('The Matrix grid does not scroll');
    const tasks = (window as unknown as { __longTasks: number[] }).__longTasks;
    const tasksBefore = tasks.length;
    const frames: number[] = [];
    let maxNodes = 0;
    let maxCells = 0;
    const started = performance.now();
    let last = started;
    while (grid.scrollTop + grid.clientHeight < grid.scrollHeight - 1) {
      grid.scrollTop += step;
      const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
      frames.push(now - last);
      last = now;
      maxNodes = Math.max(maxNodes, document.getElementsByTagName('*').length);
      maxCells = Math.max(maxCells, grid.querySelectorAll('[role="gridcell"]').length);
    }
    const during = tasks.slice(tasksBefore);
    const sorted = [...frames].sort((a, b) => a - b);
    const at = (q: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0);
    return {
      scrollHeight: grid.scrollHeight,
      frames: frames.length,
      durationMs: Math.round(last - started),
      frameP50: at(0.5),
      frameP95: at(0.95),
      frameMax: Math.round(sorted.at(-1) ?? 0),
      framesOver50ms: frames.filter((f) => f > 50).length,
      longTasks: during.length,
      longTaskTotalMs: Math.round(during.reduce((a, b) => a + b, 0)),
      longTaskMaxMs: Math.round(Math.max(0, ...during)),
      maxNodes,
      maxCells,
    };
  }, step);
