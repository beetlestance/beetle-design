/* A handoff's preview.html: the page the web build made (`web/preview`), with one version's data written
   into it. Design text cannot end the element it is in, and the page's own policy admits no other script. */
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

const screenOf = (screen: HandoffScreen, version: string): PreviewScreen => ({
  id: screen.id,
  title: screen.title,
  status: screen.status,
  note: noteOf(screen, version),
  profiles: screen.profiles,
  states: screen.states.map(({ id, opens }) => ({ id, open: opens ?? null })),
});

/** The files of one folder by name, in path order, as the viewer reads them. */
function folder(files: Files, prefix: string, extension: string): Record<string, string> {
  const paths = [...files.keys()].filter((p) => p.startsWith(prefix) && p.endsWith(extension)).sort();
  return Object.fromEntries(paths.map((p) => [p.slice(prefix.length, -extension.length), files.get(p) ?? '']));
}

const moveOf = (files: Files) => {
  const { move } = parsed<DesignFile>(files, 'design/design.json');
  return move === undefined ? {} : { move };
};

function dataOf(data: HandoffParts['data'], name: string, files: Files): PreviewData {
  const { all, skins } = parsed<DesignTokens>(files, 'design/tokens.json');
  const fixtures = Object.keys(folder(files, 'design/fixtures/', '.json'));
  return {
    name,
    version: data.version.name,
    ...moveOf(files),
    skins: data.skins,
    viewports: data.viewports,
    profiles: data.profiles,
    screens: data.screens.map((s) => screenOf(s, data.version.name)),
    html: folder(files, 'design/screens/', '.html'),
    components: folder(files, 'design/components/', '.html'),
    fixtures: Object.fromEntries(fixtures.map((f) => [f, parsed(files, `design/fixtures/${f}.json`)])),
    tokens: { all, skins } as TokenSets,
    css: Object.values(folder(files, 'design/styles/', '.css')).join('\n'),
    schema: parsed(files, 'design/content.schema.json'),
  };
}

const escaped = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

/** `name` is the design's own, from design.json; `files` are the handoff's, by path. */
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
