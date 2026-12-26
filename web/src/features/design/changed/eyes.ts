/* One hidden live frame that draws a page and says what a reader gets of it (web/frame/seen.ts).
   It is not React's, as Break UI's page is not. */
import { parseFromFrame, type FromFrame, type LoadPayload, type ToFrame } from '../../../../frame/protocol.js';
import { count } from '../background.js';
import { FRAMES } from '../frames.js';
import { sharing } from '../sharing.js';

const START_MS = 15_000;
const ANSWER_MS = 8_000;

export interface Size {
  width: number;
  height: number;
}

export class Eyes {
  private readonly box = document.createElement('div');
  private readonly frame = document.createElement('iframe');
  private readonly ready: Promise<unknown>;
  private key = 0;
  private readonly loads = sharing((message) => this.post(message));
  private cancel: (() => void) | undefined;
  private waiting: ((message: FromFrame) => void) | undefined;

  constructor() {
    this.box.className = 'dz-hidden dz-probe';
    this.box.setAttribute('aria-hidden', 'true');
    this.frame.className = 'dz-iframe is-inert';
    this.frame.setAttribute('sandbox', 'allow-scripts');
    this.frame.title = 'Comparing versions';
    this.frame.tabIndex = -1;
    this.size({ width: 1280, height: 800 });
    this.frame.src = FRAMES.live;
    window.addEventListener('message', this.heard);
    this.ready = this.answer('ready', START_MS);
    // Said when it is asked something, not as an unhandled rejection.
    this.ready.catch(() => undefined);
    this.box.append(this.frame);
    document.body.append(this.box);
  }

  private size({ width, height }: Size) {
    this.frame.style.width = `${width}px`;
    this.frame.style.height = `${height}px`;
  }

  private post(message: ToFrame) {
    this.frame.contentWindow?.postMessage(message, '*');
  }

  private readonly heard = (event: MessageEvent) => {
    if (event.source !== this.frame.contentWindow) return;
    const message = parseFromFrame(event.data);
    if (!message) return;
    if (message.type === 'ready') this.loads.forget();
    if (message.type === 'unshared') this.loads.again(message.key);
    else this.waiting?.(message);
  };

  /** The next message of a type, for the page asked last. */
  private answer<T extends FromFrame['type']>(type: T, ms: number): Promise<Extract<FromFrame, { type: T }>> {
    return new Promise((done, fail) => {
      const timer = setTimeout(() => fail(new Error('The page did not answer.')), ms);
      this.cancel = () => {
        clearTimeout(timer);
        fail(new Error('Stopped.'));
      };
      this.waiting = (message) => {
        if (message.type !== type || ('key' in message && message.key !== this.key)) return;
        clearTimeout(timer);
        this.cancel = undefined;
        this.waiting = undefined;
        done(message as Extract<FromFrame, { type: T }>);
      };
    });
  }

  /** Draws a page; the reason it does not load, or null. */
  async load(payload: Omit<LoadPayload, 'key'>, size: Size): Promise<string | null> {
    await this.ready;
    this.size(size);
    this.key += 1;
    const drawn = this.answer('result', ANSWER_MS);
    this.loads.load({ ...payload, key: this.key, still: true });
    const { ok, reason, ms } = await drawn;
    count('comparison frame draw', ms);
    return ok ? null : (reason ?? 'no reason given');
  }

  /** What a reader gets of the page drawn, at a size. */
  async see(size: Size): Promise<string> {
    this.size(size);
    const told = this.answer('seen', ANSWER_MS);
    this.post({ bd: 1, type: 'see', key: this.key, width: size.width });
    const { hash } = await told;
    if (hash === null) throw new Error('The page could not be read.');
    return hash;
  }

  close() {
    this.cancel?.();
    window.removeEventListener('message', this.heard);
    this.box.remove();
  }
}
