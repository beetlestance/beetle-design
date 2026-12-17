/* Synthetic Playwright JSON reports for the adapter's tests: the shapes `--reporter=json` writes. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export function write(path: string, bytes: Buffer | string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}
export const json = (path: string, value: unknown) => write(path, JSON.stringify(value));

export interface Attachment {
  name: string;
  contentType: string;
  path?: string;
  body?: string;
}
export const shot = (name: string, path: string): Attachment => ({ name, contentType: 'image/png', path });
export const scan = (results: unknown): Attachment => ({
  name: 'accessibility-scan-results',
  contentType: 'application/json',
  body: Buffer.from(JSON.stringify(results)).toString('base64'),
});

export interface Result {
  status: string;
  retry: number;
  attachments: Attachment[];
  annotations?: { type: string; description?: string }[];
}
export const result = (status: string, attachments: Attachment[], retry = 0): Result => ({
  status,
  retry,
  attachments,
});

export interface Test {
  projectName: string;
  status: string;
  results: Result[];
  annotations?: { type: string; description?: string }[];
}
export const test = (projectName: string, results: Result[], status = 'expected'): Test => ({
  projectName,
  status,
  results,
});
/** A test skipped with `test.fixme(…, reason)`. */
export const fixme = (projectName: string, reason: string): Test => ({
  projectName,
  status: 'skipped',
  results: [{ status: 'skipped', retry: 0, attachments: [] }],
  annotations: [{ type: 'fixme', description: reason }],
});

export interface Spec {
  title: string;
  tests: Test[];
}
export interface Suite {
  title: string;
  file: string;
  specs: Spec[];
  suites?: Suite[];
}
export interface Report {
  config: unknown;
  suites: Suite[];
}

/** One spec file whose tests sit in one describe block (or none, with an empty title). */
export function oneFile(file: string, describe: string, specs: Spec[]): Report {
  const inner: Suite = { title: describe, file, specs };
  return {
    config: { configFile: '/suite/playwright.config.ts' },
    suites: [describe ? { title: file, file, specs: [], suites: [inner] } : { ...inner, title: file }],
  };
}

/** axe-core results with the given violations, as `@axe-core/playwright` returns them. */
export const axe = (violations: unknown[], windowWidth?: number) => ({
  testEngine: { name: 'axe-core', version: '4.10.3' },
  ...(windowWidth ? { testEnvironment: { windowWidth, windowHeight: 900 } } : {}),
  violations,
  passes: [{ id: 'document-title', nodes: [{}] }],
  incomplete: [],
  inapplicable: [],
});
