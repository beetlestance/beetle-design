/* Accessibility results: web/visual/dist/a11y/raw/<skin>-<testId>-<shot>.json, one file per
   scanned capture holding an array of findings (empty when the shot is clean). */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BundleManifest } from '@beetle-design/contracts';

type Scan = BundleManifest['scans'][number];
type Finding = BundleManifest['findings'][number];

interface RawFinding {
  rule?: unknown;
  impact?: unknown;
  selector?: unknown;
  summary?: unknown;
}

const impacts = new Set(['critical', 'serious', 'moderate', 'minor']);
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function finding(shot: string, raw: RawFinding): Finding {
  const rule = typeof raw.rule === 'string' && raw.rule ? clip(raw.rule, 120) : 'unknown';
  const impact = typeof raw.impact === 'string' && impacts.has(raw.impact) ? raw.impact : 'minor';
  return {
    shot,
    tool: rule.startsWith('readability-') ? 'readability' : 'axe',
    rule,
    impact: impact as Finding['impact'],
    message: clip(typeof raw.summary === 'string' && raw.summary ? raw.summary : rule, 2000),
    ...(typeof raw.selector === 'string' && raw.selector ? { selector: clip(raw.selector, 2000) } : {}),
  };
}

/** Scans and findings for the shots that exist; files for any other capture are counted, not used. */
export async function readScans(folder: string, shotIds: ReadonlySet<string>) {
  const dir = join(folder, 'dist', 'a11y', 'raw');
  const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith('.json')).sort();
  const scans: Scan[] = [];
  const findings: Finding[] = [];
  let unmatched = 0;
  for (const name of names) {
    const match = /^([A-Za-z0-9]+)-[0-9a-f]+-[0-9a-f]+-(.+)\.json$/.exec(name);
    const shot = match ? `${match[1]}:${match[2]}` : '';
    if (!shotIds.has(shot)) {
      unmatched++;
      continue;
    }
    const raw: unknown = JSON.parse(await readFile(join(dir, name), 'utf8'));
    if (!Array.isArray(raw)) throw new Error(`${join(dir, name)} is not an array of findings.`);
    scans.push({ shot, tool: 'axe' });
    findings.push(...(raw as RawFinding[]).map((item) => finding(shot, item)));
  }
  return { scans, findings, unmatched, files: names.length };
}
