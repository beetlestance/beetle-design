/* A design's markup parsed to be read, never to be shown. Chrome holds a parsed `<template>` to the
   page's style-src and reports each style attribute in it, so they are parsed under another name. */
const STYLE_ATTRIBUTE = /([\s/"'])style(?=\s*=)/gi;

export const parseMarkup = (html: string): Document =>
  new DOMParser().parseFromString(html.replace(STYLE_ATTRIBUTE, '$1data-style'), 'text/html');
