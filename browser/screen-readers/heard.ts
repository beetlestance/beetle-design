/* What the screen reader said, step by step, and lenient checks on it: wording differs between
   screen readers and versions, so a check asks for a phrase anywhere in what was said, ignoring
   case and punctuation. Every run's log is written to dist/screen-readers/phrases and attached. */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type TestInfo } from '@playwright/test';

const PHRASES = fileURLToPath(new URL('../../dist/screen-readers/phrases', import.meta.url));

/** Lower case, curly quotes straightened, punctuation as spaces, single spaces. */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A phrase (matched after normalising both) or a pattern (matched against the normalised text). */
export function said(text: string, wanted: string | RegExp): boolean {
  const heard = normalise(text);
  return typeof wanted === 'string' ? heard.includes(normalise(wanted)) : wanted.test(heard);
}

/** The part of Guidepup's screen reader these runs use. */
export interface Reader {
  navigateToWebContent(): Promise<void>;
  capture<T>(action: () => Promise<T>, options?: { capture?: boolean }): Promise<{ result: T; spokenPhrase: string }>;
  lastSpokenPhrase(): Promise<string>;
  spokenPhraseLog(): Promise<string[]>;
}

export class Ear {
  private readonly steps: { step: string; spoken: string }[] = [];
  private readonly late = new Set<string>();

  constructor(readonly reader: Reader) {}

  /** Runs a Playwright action and keeps what the screen reader said after it. */
  async act<T>(step: string, action: () => Promise<T>): Promise<T> {
    const captured = await this.reader.capture(action, { capture: true });
    this.steps.push({ step, spoken: captured.spokenPhrase });
    return captured.result;
  }

  /** Everything heard so far: the captured steps, the reader's log and late last phrases. */
  private async everything(): Promise<string> {
    this.late.add(await this.reader.lastSpokenPhrase());
    const log = await this.reader.spokenPhraseLog();
    return [...this.steps.map((s) => s.spoken), ...log, ...this.late].join(' | ');
  }

  /** Waits until `wanted` has been said (a live region may speak after the action returns). */
  async expectHeard(wanted: string | RegExp, timeout = 15_000): Promise<void> {
    await expect
      .poll(async () => said(await this.everything(), wanted), { timeout, message: `heard ${String(wanted)}` })
      .toBe(true);
  }

  /** Writes and attaches the phrase log, passed or failed. */
  async save(info: TestInfo): Promise<void> {
    const body = JSON.stringify(
      { project: info.project.name, test: info.title, steps: this.steps, log: await this.reader.spokenPhraseLog() },
      null,
      2,
    );
    const name = `${info.project.name}-${info.title.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}.json`;
    await mkdir(PHRASES, { recursive: true });
    await writeFile(join(PHRASES, name), body);
    await info.attach('spoken-phrases.json', { body, contentType: 'application/json' });
  }
}
