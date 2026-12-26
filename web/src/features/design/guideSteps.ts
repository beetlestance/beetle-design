/* The first-use guide on a design's screens. */
import type { Step } from '../review/Guide.js';

export const DESIGN_STEPS: Step[] = [
  {
    part: 'path',
    title: 'Where you are',
    text: 'Home, the project, the design version, then the screen. The side panel lists every screen and state.',
    keys: [],
  },
  {
    part: 'tabs',
    title: 'What you are looking at',
    text: 'Review shows one screen at a time. Matrix shows every screen and state, Directions other ideas side by side.',
    keys: [
      ['1–4', 'switch views'],
      ['?', 'this guide'],
    ],
  },
  {
    part: 'loop',
    title: 'What to do next',
    text: 'Comments and findings. Previous and next, at the foot of the side panel, go through every state of every screen; Approve is at the foot of the comments panel. Findings has what the checks found and Break UI, which fills a screen with worst-case content. A comment asks for changes; Approve asks first when comments are open.',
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
    text: 'Press an element to pin a comment to it. Run, at the end of the bottom bar, lets you use the page instead.',
    keys: [
      ['c', 'comment'],
      ['f', 'focus mode'],
    ],
  },
  {
    part: 'dock',
    title: 'How you see it',
    text: 'Size, with 320 px beside it, zoom and surround; theme and content are at the top of the side panel. Pinch the page, or scroll with Ctrl or ⌘ held, to zoom it.',
    keys: [
      ['s v', 'theme, size'],
      ['+ −', 'zoom in, out'],
      ['0 ⇧0', 'fit, 1:1'],
      ['g', 'surround'],
      ['p', 'pin the bar'],
    ],
  },
];
