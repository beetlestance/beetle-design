/* A design's markup parsed to be read, never to be shown. Chrome holds a parsed `<template>` to the
   page's style-src and reports each style attribute in it, so they are parsed under another name. */
import { parseBody, parsedOnce } from '../../../frame/parsed.js';

const STYLE_ATTRIBUTE = /([\s/"'])style(?=\s*=)/gi;
/** A component's own `<style>` element, for the same reason. */
const STYLE_TAG = /<(\/?)style(?=[\s/>])/gi;

export const inertMarkup = (html: string) =>
  html.replace(STYLE_ATTRIBUTE, '$1data-style').replace(STYLE_TAG, '<$1bd-style');
export const parseMarkup = (html: string): HTMLElement => parseBody(inertMarkup(html));

/** What a use gives, by the slot each thing says (`slot="name"`); a slot without a name only holds
    what goes into another, and stands for what it holds. */
export function givenTo(use: Element): Map<string, Element[]> {
  const given = new Map<string, Element[]>();
  for (const child of use.children) {
    const name = child.getAttribute('slot');
    if (name === null) continue;
    const held = child.localName === 'slot' && !child.hasAttribute('name') ? [...child.children] : [child];
    given.set(name, [...(given.get(name) ?? []), ...held]);
  }
  return given;
}

/** A component's source, parsed once: every screen reads the same ones. */
export const parseComponent = parsedOnce(parseMarkup);
