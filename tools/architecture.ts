/* Import boundaries, ported from Beetle Lab: no Node in the browser, no effects in the core,
   no reaching into another workspace's files, and no import cycles. */
import { builtinModules } from 'node:module';
import { dirname, resolve, relative } from 'node:path';
import ts from 'typescript';

export interface ImportEdge {
  target: string;
  typeOnly: boolean;
}

const workspaces = ['backend', 'web', 'contracts', 'cli', 'tools', 'browser'];
const nodeModules = new Set(builtinModules.flatMap((name) => [name, `node:${name}`]));
const unresolved = '<unresolved-runtime-import>';

function declarationEdge(node: ts.Node): ImportEdge | undefined {
  if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)) return undefined;
  if (!node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier)) return undefined;
  const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly === true : node.isTypeOnly;
  return { target: node.moduleSpecifier.text, typeOnly };
}

function typeEdge(node: ts.Node): ImportEdge | undefined {
  if (!ts.isImportTypeNode(node) || !ts.isLiteralTypeNode(node.argument)) return undefined;
  return ts.isStringLiteral(node.argument.literal) ? { target: node.argument.literal.text, typeOnly: true } : undefined;
}

function callEdge(node: ts.Node): ImportEdge | undefined {
  if (!ts.isCallExpression(node)) return undefined;
  const callee = node.expression;
  const loads = callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === 'require');
  if (!loads) return undefined;
  const argument = node.arguments[0];
  return { target: argument && ts.isStringLiteral(argument) ? argument.text : unresolved, typeOnly: false };
}

const edgeOf = (node: ts.Node) => declarationEdge(node) ?? typeEdge(node) ?? callEdge(node);

export function importEdges(source: string): ImportEdge[] {
  const edges: ImportEdge[] = [];
  const visit = (node: ts.Node): void => {
    const edge = edgeOf(node);
    if (edge) edges.push(edge);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile('source.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return edges;
}

function crossesWorkspace(from: string, target: string, resolved: string): boolean {
  const to = resolved.split('/')[0] ?? '';
  if (!target.startsWith('.') || !workspaces.includes(to) || to === from) return false;
  return !(to === 'contracts' && from === 'tools');
}

function workspaceIssue(file: string, target: string, resolved: string): string | undefined {
  if (target === unresolved) return 'Computed module import needs an architecture review';
  const from = file.split('/')[0] ?? '';
  if (crossesWorkspace(from, target, resolved))
    return `Reaches into another workspace's files: ${target} (import its package instead)`;
  const foreign = target.startsWith('@beetle-design/') && target !== '@beetle-design/contracts';
  if (from === 'contracts' && foreign) return `Contracts depend on nothing else in this repository: ${target}`;
  if (from === 'web' && target === '@beetle-design/backend') return `Web imports the backend: ${target}`;
  return undefined;
}

function layerIssue(file: string, edge: ImportEdge, resolved: string): string | undefined {
  if (file.startsWith('web/src/') && nodeModules.has(edge.target)) return `Node API in the browser: ${edge.target}`;
  const domain = file.startsWith('backend/src/domain/');
  const core = domain || /^backend\/src\/(ports|application)\//.test(file);
  if (domain && /^backend\/src\/(application|ports|adapters|bootstrap)\//.test(resolved))
    return `Domain imports an outer layer: ${edge.target}`;
  if (!core || edge.typeOnly) return undefined;
  if (nodeModules.has(edge.target) || /fastify|sqlite|react|^backend\/src\/(adapters|bootstrap)\//.test(resolved)) {
    return `Core imports a concrete effect: ${edge.target}`;
  }
  return undefined;
}

export function boundaryIssues(file: string, edges: readonly ImportEdge[]): string[] {
  return edges.flatMap((edge) => {
    const resolved = edge.target.startsWith('.')
      ? relative(process.cwd(), resolve(dirname(file), edge.target))
      : edge.target;
    const reason = workspaceIssue(file, edge.target, resolved) ?? layerIssue(file, edge, resolved);
    return reason ? [`${file}: ${reason}`] : [];
  });
}

export function findCycle(edges: ReadonlyMap<string, readonly string[]>): string[] | null {
  const done = new Set<string>();
  const path: string[] = [];
  const visit = (key: string): string[] | null => {
    if (path.includes(key)) return [...path.slice(path.indexOf(key)), key];
    if (done.has(key)) return null;
    path.push(key);
    for (const next of edges.get(key) ?? []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    path.pop();
    done.add(key);
    return null;
  };
  for (const key of edges.keys()) {
    const cycle = visit(key);
    if (cycle) return cycle;
  }
  return null;
}
