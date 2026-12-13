import { readFile } from 'node:fs/promises';
import { boundaryIssues, findCycle, importEdges } from './architecture.js';
import { resolveLocalImport } from './module-resolution.js';
import { sourceFiles } from './source-files.js';

const roots = ['contracts', 'backend', 'web', 'cli', 'tools', 'browser'];
const files = (await Promise.all(roots.map((root) => sourceFiles(root, /\.[cm]?[jt]sx?$/)))).flat();
const known = new Set(files);
const graph = new Map<string, string[]>();
const failures: string[] = [];

for (const file of files) {
  const text = await readFile(file, 'utf8');
  const max = file.includes('.test.') ? 500 : 400;
  if (!file.includes('/generated/') && text.split('\n').length > max + 1) failures.push(`${file}: over ${max} lines`);
  const edges = importEdges(text);
  failures.push(...boundaryIssues(file, edges));
  graph.set(
    file,
    edges.map((edge) => resolveLocalImport(file, edge.target, known)).filter((t): t is string => t !== undefined),
  );
}
const cycle = findCycle(graph);
if (cycle) failures.push(`Import cycle: ${cycle.join(' -> ')}`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`Checked ${files.length} source files for boundaries, cycles and size.`);
