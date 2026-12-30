/* Every operation of the API has a command: the build stops when one has none, or a command names
   an operation or an argument that is not there. */
import { operations } from '@beetle-design/contracts';
import { commands, ownCommands } from './commands.js';
import { inBrowser } from './in-browser.js';

export function uncovered(): string[] {
  const named = [
    ...commands.map((c) => c.operation),
    ...Object.keys(ownCommands),
    ...inBrowser.flatMap((group) => group.operations),
  ];
  const paths = new Map(operations.operations.map((op) => [op.name, op.path]));
  const without = [...paths.keys()].filter((name) => !named.includes(name)).map((name) => `${name} has no command`);
  const unknown = named.filter((name) => !paths.has(name)).map((name) => `${name} is not an operation`);
  const twice = named.filter((name, i) => named.indexOf(name) !== i).map((name) => `${name} has two commands`);
  const misnamed = commands.flatMap(({ words, operation, args = [] }) => {
    const [path = ''] = (paths.get(operation) ?? '').split('?');
    const inPath = [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string).filter((name) => name !== 'project');
    return inPath.join() === args.join() ? [] : [`${words} takes ${args.join()}, but its path has ${inPath.join()}`];
  });
  return [...without, ...unknown, ...twice, ...misnamed];
}
