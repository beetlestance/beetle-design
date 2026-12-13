import { boundaryIssues, findCycle, importEdges } from '../architecture.js';

const edges = (source: string) => importEdges(source);

describe('architecture rules', () => {
  it('refuses Node APIs in the browser and effects in the core', () => {
    expect(boundaryIssues('web/src/app/x.ts', edges("import fs from 'node:fs';"))).toHaveLength(1);
    expect(boundaryIssues('backend/src/application/x.ts', edges("import Fastify from 'fastify';"))).toHaveLength(1);
    expect(
      boundaryIssues('backend/src/domain/x.ts', edges("import { a } from '../adapters/sqlite/database.js';")),
    ).toHaveLength(1);
    expect(
      boundaryIssues(
        'backend/src/application/x.ts',
        edges("import type { ProjectStore } from '../ports/project-store.js';"),
      ),
    ).toEqual([]);
  });

  it('refuses reaching into another workspace and computed imports', () => {
    expect(
      boundaryIssues('web/src/x.ts', edges("import { a } from '../../backend/src/domain/project.js';")),
    ).toHaveLength(1);
    expect(boundaryIssues('backend/src/x.ts', edges('const m = await import(name);'))).toHaveLength(1);
    expect(
      boundaryIssues('web/src/x.ts', edges("import { checkHealthResponse } from '@beetle-design/contracts';")),
    ).toEqual([]);
  });

  it('finds a cycle', () => {
    expect(
      findCycle(
        new Map([
          ['a', ['b']],
          ['b', ['a']],
        ]),
      ),
    ).toEqual(['a', 'b', 'a']);
    expect(
      findCycle(
        new Map([
          ['a', ['b']],
          ['b', []],
        ]),
      ),
    ).toBeNull();
  });
});
