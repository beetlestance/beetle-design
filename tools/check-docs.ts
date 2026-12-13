import { access, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { sourceFiles } from './source-files.js';

const roots = ['docs', 'contracts', 'backend', 'web', 'cli', 'tools', 'browser'];
const files = [
  'README.md',
  'AGENTS.md',
  ...(await Promise.all(roots.map((root) => sourceFiles(root, /\.md$/)))).flat(),
];
const failures: string[] = [];

function limitFor(file: string): number {
  if (file.includes('/decisions/')) return 80;
  if (file.endsWith('CONTEXT.md')) return 40;
  return 180;
}

for (const file of files) {
  const text = await readFile(file, 'utf8');
  const limit = limitFor(file);
  if (text.split('\n').length > limit + 1) failures.push(`${file}: over ${limit} lines`);
  for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = match[1] ?? '';
    const path = target.split('#')[0];
    if (!path || /^(https?:|mailto:)/.test(target)) continue;
    await access(resolve(dirname(file), path)).catch(() => failures.push(`${file}: missing link target ${target}`));
  }
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`Checked ${files.length} documentation files.`);
