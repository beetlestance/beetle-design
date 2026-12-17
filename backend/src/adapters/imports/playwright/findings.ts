/* axe-core results to findings: one per `violations[].nodes[]`. A node's `boundingRect`, measured
   on the page the screenshot was taken of, becomes its box when it lies on the image. */
import type { BundleManifest } from '@beetle-design/contracts';
import { isObject, str, type Json } from './attachments.js';
import { clip, type Scan } from './capture.js';

type Finding = BundleManifest['findings'][number];
type Box = NonNullable<Finding['box']>;
type Impact = Finding['impact'];

const impacts: readonly Impact[] = ['critical', 'serious', 'moderate', 'minor'];
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
const px = (n: number) => `${n.toLocaleString('en')} px`;

export interface ShotImage {
  id: string;
  width: number;
  height: number;
}

/** CSS pixels to image pixels: the screenshot's width over the scanned window's, in quarter steps. */
function scaleOf(results: Json, image: ShotImage): number {
  const env = isObject(results.testEnvironment) ? results.testEnvironment : {};
  const window = num(env.windowWidth);
  if (!window || window <= 0) return 1;
  const ratio = Math.round((image.width / window) * 4) / 4;
  return ratio >= 1 && ratio <= 4 ? ratio : 1;
}

/** The rectangle's four numbers in image pixels, or why there are none. */
function rectOf(node: Json, scale: number): number[] | string {
  const rect = node.boundingRect;
  if (rect === undefined || rect === null) return 'The scan has no rectangle for this node.';
  const r = isObject(rect) ? rect : {};
  const values = [r.x ?? r.left, r.y ?? r.top, r.width, r.height].map(num);
  if (values.some((v) => v === undefined)) return 'The scan’s rectangle for this node is not four numbers.';
  return values.map((v) => Math.round((v as number) * scale));
}

/** Why a rectangle with no part on the image is left out. */
function outside([x, y]: number[], image: ShotImage): string {
  const where =
    (y as number) >= image.height
      ? ` (top ${px(y as number)}; the screenshot is ${px(image.height)} tall)`
      : (x as number) >= image.width
        ? ` (left ${px(x as number)}; the screenshot is ${px(image.width)} wide)`
        : '';
  return `The rectangle falls outside the image${where}.`;
}

/** The node's box on the image, clipped to it, or why it has none. */
function boxOf(node: Json, image: ShotImage, scale: number): { box: Box } | { unmeasured: string } {
  const rect = rectOf(node, scale);
  if (typeof rect === 'string') return { unmeasured: rect };
  const [x = 0, y = 0, width = 0, height = 0] = rect;
  const [x0, y0] = [Math.max(0, x), Math.max(0, y)];
  const [x1, y1] = [Math.min(image.width, x + width), Math.min(image.height, y + height)];
  if (x1 - x0 >= 1 && y1 - y0 >= 1) return { box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } };
  return { unmeasured: outside(rect, image) };
}

/** axe's `target`: a selector per frame, each a string or, inside shadow roots, a list. */
function selectorOf(target: unknown): string {
  const parts = list(target).map((t) => (Array.isArray(t) ? t.map(str).join(' >>> ') : str(t)));
  return parts.filter(Boolean).join(' ');
}

function nodeFinding(violation: Json, node: unknown, image: ShotImage, scale: number, tool: string): Finding {
  const n = isObject(node) ? node : {};
  const rule = clip(str(violation.id) || 'unknown', 120);
  const impact = [n.impact, violation.impact].find((i): i is Impact => impacts.includes(i as Impact)) ?? 'minor';
  const message = str(n.failureSummary).trim() || str(violation.help).trim() || rule;
  const selector = selectorOf(n.target);
  const snippet = str(n.html);
  return {
    shot: image.id,
    tool,
    rule,
    impact,
    message: clip(message, 2000),
    ...(selector ? { selector: clip(selector, 2000) } : {}),
    ...(snippet ? { snippet: clip(snippet, 2000) } : {}),
    ...boxOf(n, image, scale),
  };
}

/** The tool that made the scan and its findings; refuses results that are not axe-core's. */
export function findingsOf(scan: Scan, image: ShotImage): { tool: string; findings: Finding[] } {
  const results = scan.results;
  if (!isObject(results) || !Array.isArray(results.violations))
    throw new Error(`${scan.label} is not axe-core results: it has no "violations" list.`);
  const engine = isObject(results.testEngine) ? str(results.testEngine.version) : '';
  const tool = clip(engine ? `axe-core ${engine}` : 'axe-core', 200);
  const scale = scaleOf(results, image);
  const findings = results.violations.flatMap((violation) =>
    isObject(violation) ? list(violation.nodes).map((node) => nodeFinding(violation, node, image, scale, tool)) : [],
  );
  return { tool, findings };
}
