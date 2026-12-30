/* The names a screen's Break UI run is kept under. Pure. */
import type { Design, ScreenDef } from '../model.js';
import { stampOf } from '../stamp.js';
import { textSuffix } from '../textSize.js';
import { profileOf } from './screen.js';

export const stampFor = (design: Design, screen: ScreenDef) =>
  stampOf(design, screen, profileOf(screen)) + textSuffix(design);

export const breakName = (stamp: string) => `b|${stamp}`;
