/* The messages of the motion tools, part of the frame's bridge (protocol.ts) and checked the same
   way: what moved, or how one part or the page can move; and playing, pausing and seeking it. */
import { isRecord, matches, type Shape } from './shapes.js';

/** One value of a motion, with the token that gives it. `loose`: the design has such tokens, and
    none gives this value. */
export interface MotionValue {
  said: string;
  token: string | null;
  loose: boolean;
}

/** Which moving thing a row is about: an element that moved, one that left, the page, or what
    an element or the page does on hover, press and the like. */
export const MOTION_KINDS = ['part', 'page', 'leaving', 'hover', 'press', 'enter', 'change', 'from'] as const;
export type MotionKind = (typeof MOTION_KINDS)[number];

export interface MotionPart {
  /** Unique in its report; what the tools are told to play. */
  id: string;
  kind: MotionKind;
  /** The element that moves; null for the page, and for a view transition name no element with an
      id has. `leaving`: only the page before has it. */
  part: { file: string; id: string; copy: number } | null;
  /** The view transition name of a named group, else empty. */
  name: string;
  /** "opacity, translate". */
  property: string;
  /** "0 → 1"; empty where it is not told. */
  change: string;
  duration: number;
  delay: number;
  /** As written for the reader; null where it is not seen. */
  values: { duration: MotionValue; delay: MotionValue; easing: MotionValue } | null;
}

export const MOTION_MAX = 50;

/** The tools' speeds, as `playbackRate`. */
export const RATES = [1, 0.5, 0.25] as const;
export type Rate = (typeof RATES)[number];

export type MotionToFrame =
  /** `part` is one row's id, null for all of them; `time`, where on the line, null for the start. */
  | {
      bd: 1;
      type: 'motion-do';
      key: number;
      part: string | null;
      time: number | null;
      play: boolean;
      loop: boolean;
      rate: Rate;
    }
  /** The speed the next moves go at. */
  | { bd: 1; type: 'motion-rate'; key: number; rate: Rate }
  /** Inspect: what one element does, or, for the page, the moves into it by these motions. */
  | {
      bd: 1;
      type: 'motion-of';
      key: number;
      part: { file: string; id: string; copy: number } | null;
      moves: { id: string; motion: string }[];
    };

export type MotionFromFrame =
  /** What the last move in Play moved, or the answer to `motion-of` (`asked`). */
  | { bd: 1; type: 'motion'; key: number; asked: boolean; parts: MotionPart[] }
  /** The tools' playing started, stopped or was moved: where on the line, and how fast it goes on. */
  | { bd: 1; type: 'motion-at'; key: number; playing: boolean; time: number; rate: Rate };

const SHORT = 100;
const isShort = (v: unknown) => typeof v === 'string' && v.length <= SHORT;
const isSaid = (v: unknown) => typeof v === 'string' && v.length <= 300;
const isTime = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 3_600_000;
const isFlag = (v: unknown) => typeof v === 'boolean';
const isRate = (v: unknown) => (RATES as readonly unknown[]).includes(v);
const shaped = (shape: Shape) => (v: unknown) => isRecord(v) && matches(v, shape);
const isList = (shape: Shape) => (v: unknown) => Array.isArray(v) && v.length <= MOTION_MAX && v.every(shaped(shape));

const REF: Shape = { file: isSaid, id: isSaid, copy: (v) => Number.isInteger(v) && Number(v) >= 0 };
const isRef = (v: unknown) => v === null || shaped(REF)(v);

const VALUE: Shape = { said: isSaid, token: (v) => v === null || isShort(v), loose: isFlag };
const VALUES: Shape = { duration: shaped(VALUE), delay: shaped(VALUE), easing: shaped(VALUE) };
const PART: Shape = {
  id: isSaid,
  kind: (v) => (MOTION_KINDS as readonly unknown[]).includes(v),
  part: isRef,
  name: isSaid,
  property: isSaid,
  change: isSaid,
  duration: isTime,
  delay: isTime,
  values: (v) => v === null || shaped(VALUES)(v),
};

export const isMotionCommand = (message: { type: string }): message is MotionToFrame =>
  Object.hasOwn(MOTION_COMMANDS, message.type);

export const MOTION_COMMANDS: Record<MotionToFrame['type'], Shape> = {
  'motion-do': {
    key: Number.isInteger,
    part: (v) => v === null || isSaid(v),
    time: (v) => v === null || isTime(v),
    play: isFlag,
    loop: isFlag,
    rate: isRate,
  },
  'motion-rate': { key: Number.isInteger, rate: isRate },
  'motion-of': { key: Number.isInteger, part: isRef, moves: isList({ id: isSaid, motion: isShort }) },
};

export const MOTION_ANSWERS: Record<MotionFromFrame['type'], Shape> = {
  motion: { key: Number.isInteger, asked: isFlag, parts: isList(PART) },
  'motion-at': { key: Number.isInteger, playing: isFlag, time: isTime, rate: isRate },
};
