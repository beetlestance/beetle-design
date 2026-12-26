/* A design's markup parsed to be read, never to be shown. Chrome holds a parsed `<template>` to the
   page's style-src and reports each style attribute in it, so they are parsed under another name. */
import { parsedOnce } from '../../../frame/parsed.js';

const STYLE_ATTRIBUTE = /([\s/"'])style(?=\s*=)/gi;
/** A component's own `<style>` element, for the same reason. */
const STYLE_TAG = /<(\/?)style(?=[\s/>])/gi;

export const parseMarkup = (html: string): Document =>
  new DOMParser().parseFromString(
    html.replace(STYLE_ATTRIBUTE, '$1data-style').replace(STYLE_TAG, '<$1bd-style'),
    'text/html',
  );

/** A component's source, parsed once: every screen reads the same ones. */
export const parseComponent = parsedOnce(parseMarkup);
