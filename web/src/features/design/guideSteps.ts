/* The first-use guide on a design's screens. */
import type { Step } from '../review/Guide.js';

export const DESIGN_STEPS: Step[] = [
  {
    part: 'path',
    title: 'Where you are',
    text: 'Home, the project, its version and the screen. The side panel lists screens and states.',
    keys: [],
  },
  {
    part: 'tabs',
    title: 'What you are looking at',
    text: 'Design shows the live page; Implementation shows screenshots. Variants are under Compare.',
    keys: [
      ['1–3', 'switch views'],
      ['?', 'this guide'],
    ],
  },
  {
    part: 'loop',
    title: 'What to do next',
    text: 'Press the page to comment. a approves, j and k move on.',
    keys: [
      ['j k', 'next, previous'],
      ['t', 'comments'],
      ['h', 'findings'],
      ['a', 'approve'],
    ],
  },
  {
    part: 'stage',
    title: 'The live page',
    text: 'Comment, Inspect or Play: what a press does.',
    keys: [
      ['c', 'comment'],
      ['f', 'focus mode'],
    ],
  },
  {
    part: 'dock',
    title: 'How you see it',
    text: 'Size, zoom and theme change what you see, not the review.',
    keys: [
      ['s v', 'theme, size'],
      ['+ −', 'zoom in, out'],
      ['0 ⇧0', 'fit, 1:1'],
      ['g', 'surround'],
      ['p', 'pin the bar'],
    ],
  },
];
