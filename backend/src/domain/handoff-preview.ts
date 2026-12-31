/* A handoff's preview.html: the page the web build made (`web/preview`), with one version's data written
   into it. Design text cannot end the element it is in, and the page's own policy admits no other script. */
import { contentFiles, flatOf, folderStates, pageOf, startsPlain } from '@beetle-design/contracts/folders';
import { interactionsOf, isChange, type Interactions } from '@beetle-design/contracts/interactions';
import {
  previewSlots,
  type DesignFile,
  type DesignTokens,
  type PreviewData,
  type PreviewScreen,
  type TokenSets,
} from '@beetle-design/contracts';
import { parsed, type HandoffParts, type HandoffScreen } from './handoff.js';
import type { Files } from './handoff-parts.js';

const listOf = (names: readonly string[]) =>
  names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ');

function noteOf({ status, at, changed = [] }: HandoffScreen, version: string): string {
  if (status === 'approved') return '';
  if (status === 'changed')
    return `Not approved at ${version}: approved at ${at}, and changed since: ${listOf(changed)}.`;
  if (status === 'later') return `Not approved at ${version}: approved at ${at}, a later version.`;
  if (status === 'fixed') return 'Not approved: comments are marked fixed and not yet checked.';
  return status === 'changes'
    ? 'Not approved: changes are requested in open comments.'
    : 'Not approved: nobody has decided on it.';
}

const screenOf = (screen: HandoffScreen, version: string, files: Files): PreviewScreen => ({
  id: screen.id,
  title: screen.title,
  status: screen.status,
  note: noteOf(screen, version),
  profiles: screen.profiles,
  states: screen.states.map(({ id, opens }) => ({ id, open: opens ?? null })),
  plain: startsPlain(files, screen.id),
});

/** The files of one folder by name, in path order, as the viewer reads them. */
function folder(files: Files, prefix: string, extension: string): Record<string, string> {
  const paths = [...files.keys()].filter((p) => p.startsWith(prefix) && p.endsWith(extension)).sort();
  return Object.fromEntries(paths.map((p) => [p.slice(prefix.length, -extension.length), files.get(p) ?? '']));
}

const moveOf = (files: Files) => {
  const { move } = parsed<DesignFile>(files, 'design.json');
  return move === undefined ? {} : { move };
};

/** The pages and content of the screens kept as folders; nothing for a design without them. */
function foldersOf(files: Files, screens: readonly HandoffScreen[]): Pick<PreviewData, 'pages' | 'markup' | 'layers'> {
  const markup: string[] = [];
  const kept = (html: string) => (markup.includes(html) ? markup.indexOf(html) : markup.push(html) - 1);
  const pages: NonNullable<PreviewData['pages']> = {};
  const used = new Set<string>();
  for (const { id, profiles } of screens) {
    const states = folderStates(files, id);
    if (!states) continue;
    const pageFor = (state: string, data: string[]) => {
      const content = Object.fromEntries(profiles.map((p) => [p, contentFiles(files, id, p, data)]));
      for (const path of Object.values(content).flat()) used.add(path);
      return { html: kept(pageOf(files, id, state) ?? ''), content };
    };
    pages[id] = Object.fromEntries(states.map((state) => [state.id, pageFor(state.id, state.data)]));
  }
  if (Object.keys(pages).length === 0) return {};
  return { pages, markup, layers: Object.fromEntries([...used].map((path) => [path, parsed(files, path)])) };
}

/** Whether some press lays a state over the one on view. */
const lays = ({ screens }: Interactions) =>
  Object.values(screens)
    .flatMap(({ on, states }) => [on, ...Object.values(states ?? {}).map((state) => state.on)])
    .some((rules) => Object.values(rules ?? {}).some((rule) => rule !== null && isChange(rule)));

/** What the page needs to put such pages together itself; nothing for a design without them. */
function filesOf(written: Files, interactions: Interactions): Pick<PreviewData, 'files'> {
  if (!lays(interactions)) return {};
  const needed = [...written].filter(([path]) => path === 'design.json' || /^(screens|locales|fixtures)\//.test(path));
  return { files: Object.fromEntries(needed) };
}

function dataOf(data: HandoffParts['data'], name: string, written: Files): PreviewData {
  const files = flatOf(written);
  const { all, skins } = parsed<DesignTokens>(files, 'tokens.json');
  const fixtures = Object.keys(folder(files, 'fixtures/', '.json')).filter((f) => !f.includes('~'));
  const folders = foldersOf(files, data.screens);
  const interactions = interactionsOf(written);
  return {
    name,
    version: data.version.name,
    ...moveOf(files),
    interactions,
    ...filesOf(written, interactions),
    skins: data.skins,
    viewports: data.viewports,
    profiles: data.profiles,
    screens: data.screens.map((s) => screenOf(s, data.version.name, files)),
    html: Object.fromEntries(Object.entries(folder(files, 'screens/', '.html')).filter(([id]) => !folders.pages?.[id])),
    components: folder(files, 'components/', '.html'),
    fixtures: Object.fromEntries(fixtures.map((f) => [f, parsed(files, `fixtures/${f}.json`)])),
    ...folders,
    tokens: { all, skins } as TokenSets,
    css: Object.values(folder(files, 'styles/', '.css')).join('\n'),
    schema: parsed(files, 'content.schema.json'),
  };
}

const escaped = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

/** `name` is the design's own, from design.json; `files` are the design's in the handoff, by path. */
export function previewOf(page: string, data: HandoffParts['data'], name: string, files: Files): string {
  const json = JSON.stringify(dataOf(data, name, files)).replaceAll('<', '\\u003c');
  // Split on the page's own places only: a design's text may hold the same words.
  const [before = '', after = ''] = page.split(previewSlots.data);
  const title = (part: string) => part.replaceAll(previewSlots.title, () => escaped(`${name} · ${data.version.name}`));
  return title(before) + json + title(after);
}

/** The page has both places; otherwise why it cannot be used. */
export const previewPageProblem = (page: string) =>
  page.split(previewSlots.data).length === 2 && page.includes(previewSlots.title)
    ? undefined
    : 'it has no place for a design';
