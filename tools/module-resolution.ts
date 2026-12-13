import ts from 'typescript';
import { resolve, relative } from 'node:path';

/** Resolves an import with the compiler's own resolver, so TSX and index imports count too. */
export function resolveLocalImport(file: string, target: string, known: ReadonlySet<string>): string | undefined {
  const options = {
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    module: ts.ModuleKind.ESNext,
    jsx: ts.JsxEmit.ReactJSX,
    allowImportingTsExtensions: true,
  };
  const result = ts.resolveModuleName(target, resolve(file), options, ts.sys).resolvedModule;
  if (!result) return undefined;
  const local = relative(process.cwd(), result.resolvedFileName);
  return known.has(local) ? local : undefined;
}
