/* Reads a design's files for what is not made of its components (componentControls.ts and
   componentRepeats.ts), a step at a time, so that the page is not held up. */
import { controlsIn, type HandControl } from './componentControls.js';
import type { Copy } from './componentCopies.js';
import { filesOf, templateOf, type FileRef, type Read } from './componentFiles.js';
import { rulesOf } from './componentLooks.js';
import { repeatsIn, type Block, type Rows } from './componentRepeats.js';
import type { Design } from './model.js';
import { listedComponents } from './stylesheet/pages.js';

export interface Found {
  controls: { file: FileRef; written: HandControl[] }[];
  rows: Rows[];
  blocks: Block[];
}

/** What the exact-copy warning says already, by element. */
function copied(reads: Read[], copies: readonly Copy[]): WeakSet<Element> {
  const out = new WeakSet<Element>();
  for (const { file, roots } of reads) {
    if (!('screen' in file)) continue;
    const ids = new Set(copies.filter((c) => c.screen === file.screen).flatMap((c) => c.ids));
    for (const root of roots)
      for (const el of [root, ...root.querySelectorAll('*')]) {
        if (!ids.has(el.getAttribute('data-id') ?? '')) continue;
        for (const inner of [el, ...el.querySelectorAll('*')]) out.add(inner);
      }
  }
  return out;
}

const rowComponents = (design: Design): ReadonlySet<string> =>
  new Set(listedComponents(design).filter((name) => templateOf(design, name).some((root) => root.matches('li, tr'))));

/** Stops after each step, for the caller to let the page go on. */
export function* readDesign(design: Design, copies: readonly Copy[]): Generator<undefined, Found> {
  const rules = rulesOf(design.css);
  yield;
  const reads = filesOf(design);
  const skip = copied(reads, copies);
  yield;
  const controls: Found['controls'] = [];
  const reported = new WeakSet<Element>();
  for (const read of reads) {
    if (read.component) continue;
    const written = controlsIn(design, read, rules, { said: skip, reported });
    if (written.length > 0) controls.push({ file: read.file, written });
    yield;
  }
  return { controls, ...repeatsIn(reads, rules, rowComponents(design), { said: skip, reported }) };
}
