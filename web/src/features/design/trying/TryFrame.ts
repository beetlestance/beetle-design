/* One hidden page at one width, for trying content: the check page in the live frame's sandbox
   (opaque origin, no cookies), asked one value at a time. It is not React's: a run goes on while
   the reader moves between Findings and Review. */
import { FRAMES } from '../frames.js';
import { sharing } from '../sharing.js';
import {
  parseFromFrame,
  type Anchor,
  type FrameFinding,
  type FromFrame,
  type LoadPayload,
  type ToFrame,
} from '../../../../frame/protocol.js';
import type { Viewport } from '../checkStore.js';
import type { Field } from './fields.js';

const START_MS = 15_000;
const ANSWER_MS = 30_000;

/** What a page with one value changed is like; `reason` says why it does not load. */
export type Looked =
  { loads: true; subject: Anchor | null; findings: FrameFinding[] } | { loads: false; reason: string };

/** A tab in the background lays out late: it waits until it is looked at. */
const seen = () =>
  new Promise<void>((done) => {
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', check);
      done();
    };
    document.addEventListener('visibilitychange', check);
    check();
  });

export class TryFrame {
  private readonly box = document.createElement('div');
  private readonly frame = document.createElement('iframe');
  private readonly ready: Promise<void>;
  private key = 0;
  private readonly loads = sharing((message) => this.post(message));
  private waiting: { hear: (message: FromFrame) => void; fail: (error: Error) => void } | undefined;

  constructor(readonly viewport: Viewport) {
    this.box.className = 'dz-hidden';
    this.box.setAttribute('aria-hidden', 'true');
    this.frame.className = 'dz-iframe is-inert';
    this.frame.setAttribute('sandbox', 'allow-scripts');
    this.frame.title = 'Trying content';
    this.frame.tabIndex = -1;
    this.frame.style.width = `${viewport.width}px`;
    this.frame.style.height = `${viewport.height}px`;
    // Set once, before it is on the page: a frame loaded twice may be left without a size.
    this.frame.src = FRAMES.check;
    let loads = 0;
    this.frame.addEventListener('load', () => {
      loads += 1;
      if (loads > 1) this.waiting?.fail(new Error('The page left the check frame.'));
    });
    window.addEventListener('message', this.heard);
    this.ready = this.answer('ready', START_MS, 'The check page did not start.').then(() => undefined);
    // Said when it is asked something, not as an unhandled rejection.
    this.ready.catch(() => undefined);
    this.box.append(this.frame);
    document.body.append(this.box);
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

  /** Draws the page and says what is wrong with it. Throws when it could not be measured. */
  async look(payload: Omit<LoadPayload, 'key'>, { list, key: name }: Field): Promise<Looked> {
    await this.ready;
    await seen();
    this.key += 1;
    const { key } = this;
    const late = 'The checks did not finish.';
    const drawn = this.answer('result', ANSWER_MS, late);
    this.loads.load({ ...payload, key });
    const { ok, reason } = await drawn;
    if (!ok) return { loads: false, reason: reason ?? 'no reason given' };
    const told = this.answer('tried', ANSWER_MS, late);
    this.post({ bd: 1, type: 'try', key, width: this.viewport.width, field: { list, key: name } });
    const { reason: failed, subject, findings } = await told;
    if (failed !== null) throw new Error(failed);
    return { loads: true, subject, findings };
  }

  close() {
    this.waiting?.fail(new Error('Stopped.'));
    window.removeEventListener('message', this.heard);
    this.box.remove();
  }
}
