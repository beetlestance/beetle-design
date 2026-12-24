/* A script as one inline block, for pages that must fetch nothing. */
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { build, type Rollup } from 'vite';

const web = resolve(import.meta.dirname, '..');

export interface InlineScript {
  code: string;
  /** Its source in a content security policy. */
  source: string;
}

/** One entry of web/ bundled into a single block after `notice`, which cannot end the element it is in. */
export async function inlineScript(entry: string, notice = ''): Promise<InlineScript> {
  const built = (await build({
    configFile: false,
    root: web,
    logLevel: 'warn',
    build: {
      write: false,
      minify: true,
      lib: { entry: resolve(web, entry), formats: ['iife'], name: 'beetleDesignFrame' },
    },
  })) as Rollup.RollupOutput | Rollup.RollupOutput[];
  const chunk = (Array.isArray(built) ? built[0] : built)?.output[0];
  if (!chunk || chunk.type !== 'chunk') throw new Error(`${entry} did not build`);
  const code = `${notice}${chunk.code.trim()}`.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  return { code, source: `'sha256-${createHash('sha256').update(code).digest('base64')}'` };
}

/** Only these scripts, and no request at all. */
export const closedPolicy = (scripts: readonly InlineScript[]) =>
  `default-src 'none'; script-src ${scripts.map((s) => s.source).join(' ')}; style-src 'unsafe-inline'; ` +
  `img-src data:; font-src data:; base-uri 'none'; form-action 'none'`;
