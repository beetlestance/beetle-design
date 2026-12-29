/* What a drawing on the Artwork page reads from the content: a kind that says words or takes an
   attribute from a key is drawn with what one of its uses reads. Pure. */
import { componentIndex } from '../componentUses.js';
import { firstDrawable, trialOf, withSchema } from '../componentResolve.js';
import { parseMarkup } from '../markup.js';
import { contentAt } from '../folders.js';
import type { Design } from '../model.js';
import type { Item, Page } from './pages.js';

export interface ArtContent {
  /** By the drawing's index, the `data` it reads under. */
  data: Record<number, string>;
  content: Record<string, unknown>;
  schema: unknown;
}

const READS = /\sdata-(text|attr-[\w-]+)=/;

/** The first use of this kind that draws, and the content it reads. */
function useOf(design: Design, { component, kind }: NonNullable<Item['drawing']>, k: number, profile: string) {
  const kinds = componentIndex(design, profile).get(component)?.kinds ?? [];
  const used = kinds.find(({ variant }) => variant.split(', ').includes(`kind=${kind}`));
  for (const sample of used?.samples ?? []) {
    const fixture = contentAt(design, sample.screen, profile) ?? {};
    const found = firstDrawable(trialOf(design, fixture), component, [sample], k);
    if ('reason' in found) continue;
    const data = parseMarkup(found.drawn.markup).firstElementChild?.getAttribute('data');
    if (!data) continue;
    const content = { ...fixture, ...found.drawn.content };
    return { data, content, schema: withSchema(design.schema, found.drawn.schema) };
  }
  return undefined;
}

export function artContent(design: Design, page: Page, profile: string): ArtContent {
  const out: ArtContent = { data: {}, content: {}, schema: design.schema };
  const read: Record<string, unknown> = {};
  page.items.forEach(({ drawing, said }, k) => {
    if (page.id !== 'artwork' || drawing?.kind === undefined || !READS.test(said)) return;
    const use = useOf(design, drawing, k, profile);
    if (!use) return;
    out.data[k] = `bda${k}.${use.data}`;
    out.content[`bda${k}`] = use.content;
    read[`bda${k}`] = use.schema;
  });
  return { ...out, schema: withSchema(design.schema, read) };
}
