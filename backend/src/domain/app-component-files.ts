/* The components' files an app takes (docs/system/designs.md#the-files-an-app-takes): which files of a
   version are components, and what each one's file holds. One name is one component, whichever folder
   it is in (a screen's own too), so `components/<name>.css` is one component's. Pure. */
import { appComponentCss, type ComponentCss } from '@beetle-design/contracts';
import { parseFragment } from 'parse5';
import { appFormat } from './app-files.js';

export interface ComponentSource {
  name: string;
  /** The design's file, which may be in a group or a layout. */
  path: string;
  sha256: string;
}

const COMPONENT =
  /^(?:(?:screens\/[a-z0-9-]+\/)?components\/(?:[a-z0-9-]+\/)?|patterns\/|layouts\/)([a-z0-9-]+)\.html$/;

/** The components, patterns and layouts among a version's files, by name in name order, which the frame also
    attaches their styles in. Saving refuses two of one name. */
export function componentSources(files: readonly { path: string; sha256: string }[]): ComponentSource[] {
  const found = new Map<string, ComponentSource>();
  for (const { path, sha256 } of files) {
    const name = COMPONENT.exec(path)?.[1];
    if (name !== undefined) found.set(name, { name, path, sha256 });
  }
  return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** The text of the `<style>` elements beside the component's template, as the frame reads it. */
function styleOf(source: string): string {
  if (!/<style/i.test(source)) return '';
  return parseFragment(source)
    .childNodes.flatMap((node) =>
      node.nodeName === 'style' && 'childNodes' in node
        ? [node.childNodes.map((child) => ('value' in child ? child.value : '')).join('')]
        : [],
    )
    .join('\n');
}

/** By the same numbers as tokens.css's formats. */
const componentFormats: Readonly<Record<number, (name: string, css: string) => ComponentCss>> = {
  1: appComponentCss,
};

export const componentFormatNumbers = Object.keys(componentFormats).map(Number);

export const componentFile = (name: string) => `components/${name}.css`;

export const componentCssOf = (name: string, source: string, format = appFormat): ComponentCss =>
  (componentFormats[format] as (name: string, css: string) => ComponentCss)(name, styleOf(source));
