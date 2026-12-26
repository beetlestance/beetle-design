/* One hidden check page, resized for each place it looks from: the check page in the live frame's
   sandbox (opaque origin, no cookies). It is not React's: a run goes on while the reader moves
   between Findings and Review. */
import {
  parseFromFrame,
  type Anchor,
  type Explained,
  type FromFrame,
  type LoadPayload,
  type LookFinding,
  type Rect,
  type ToFrame,
  type Wanted,
} from '../../../../frame/protocol.js';
import { count } from '../background.js';
import { quiet } from '../quiet.js';
import { FRAMES } from '../frames.js';
import { sharing } from '../sharing.js';

const START_MS = 15_000;
const ANSWER_MS = 30_000;
const LATE = 'The checks did not finish.';

export interface Size {
  width: number;
  height: number;
}

export class Bench {
  private readonly box = document.createElement('div');
  private readonly frame = document.createElement('iframe');
  private readonly ready: Promise<unknown>;
  private key = 0;
  private width = 0;
  private closed = false;
  private controller = new AbortController();
  private readonly loads = sharing((message) => this.post(message));
  private waiting: { hear: (message: FromFrame) => void; fail: (error: Error) => void } | undefined;

  constructor() {
    this.box.className = 'dz-hidden dz-probe';
    this.box.inert = true;
    this.box.setAttribute('aria-hidden', 'true');
    this.frame.className = 'dz-iframe is-inert';
    this.frame.setAttribute('sandbox', 'allow-scripts');
    this.frame.title = 'Design checks';
    this.frame.tabIndex = -1;
    this.size({ width: 1280, height: 800 });
    // Set once, before it is on the page: a frame loaded twice may be left without a size.
    this.frame.src = FRAMES.check;
    let loaded = 0;
    this.frame.addEventListener('load', () => {
      loaded += 1;
      if (loaded > 1) this.waiting?.fail(new Error('The page left the check frame.'));
    });
    window.addEventListener('message', this.heard);
    this.ready = this.answer('ready', START_MS, 'The check page did not start.');
    // Said when it is asked something, not as an unhandled rejection.
    this.ready.catch(() => undefined);
    this.box.append(this.frame);
    document.body.append(this.box);
  }

  private size({ width, height }: Size) {
    this.width = width;
    this.frame.style.width = `${width}px`;
    this.frame.style.height = `${height}px`;
  }

  private readonly heard = (event: MessageEvent) => {
    if (event.source !== this.frame.contentWindow) return;
    const message = parseFromFrame(event.data);
    if (!message) return;
    if (message.type === 'ready') this.loads.forget();
    if (message.type === 'unshared') this.loads.again(message.key);
    else this.waiting?.hear(message);
  };

  /** The next message of a type, for the page asked last. */
  private answer<T extends FromFrame['type']>(
    type: T,
    ms: number,
    late: string,
  ): Promise<Extract<FromFrame, { type: T }>> {
    return new Promise((done, fail) => {
      const end = () => {
        clearTimeout(timer);
        this.waiting = undefined;
      };
      const failed = (error: Error) => {
        end();
        fail(error);
      };
      const timer = setTimeout(() => failed(new Error(late)), ms);
      this.waiting = {
        hear: (message) => {
          if (message.type !== type || ('key' in message && message.key !== this.key)) return;
          end();
          done(message as Extract<FromFrame, { type: T }>);
        },
        fail: failed,
      };
    });
  }

  private post(message: ToFrame) {
    this.frame.contentWindow?.postMessage(message, '*');
  }

  /** Throws once the run is stopped, so nothing more is asked. */
  private open() {
    if (this.closed) throw new Error('Stopped.');
  }

  /** Draws a page at a size; the reason it does not load, or null. */
  async load(payload: Omit<LoadPayload, 'key'>, size: Size): Promise<string | null> {
    await this.ready;
    await quiet(undefined, this.controller.signal);
    this.open();
    this.size(size);
    this.key += 1;
    const drawn = this.answer('result', ANSWER_MS, LATE);
    this.loads.load({ ...payload, key: this.key });
    const { ok, reason, ms } = await drawn;
    count('check frame draw', ms);
    return ok ? null : (reason ?? 'no reason given');
  }

  private async ask<T extends 'looked' | 'explained'>(type: T, message: ToFrame) {
    this.open();
    const told = this.answer(type, ANSWER_MS, LATE);
    this.post(message);
    const answer = await told;
    const { reason } = answer as { reason: string | null };
    if (reason !== null) throw new Error(reason);
    return answer;
  }

  async check(colourOnly: boolean, baseline = false, cleanText = false) {
    this.open();
    const done = this.answer('checked', ANSWER_MS, LATE);
    this.post({ bd: 1, type: 'check', key: this.key, width: this.width, colourOnly, baseline, cleanText });
    return done;
  }

  /** Everything Break UI finds on the page drawn. */
  async look(): Promise<LookFinding[]> {
    const { findings } = await this.ask('looked', { bd: 1, type: 'look', key: this.key, width: this.width });
    return findings;
  }

  async explain(wanted: Wanted[]): Promise<Explained[]> {
    const { findings } = await this.ask('explained', {
      ...{ bd: 1, type: 'explain' },
      ...{ key: this.key, width: this.width, wanted },
    });
    return findings;
  }

  /** Where the page drawn shows these elements. */
  async rects(anchors: Anchor[]): Promise<Record<string, Rect[]>> {
    this.open();
    const told = this.answer('rects', ANSWER_MS, LATE);
    this.post({ bd: 1, type: 'rects', key: this.key, anchors });
    return (await told).rects;
  }

  close() {
    this.closed = true;
    this.controller.abort();
    this.waiting?.fail(new Error('Stopped.'));
    window.removeEventListener('message', this.heard);
    this.box.remove();
  }
}
