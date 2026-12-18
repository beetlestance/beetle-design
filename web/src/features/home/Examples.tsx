import { ProjectRows } from './ProjectList.js';
import type { Project } from './projectGroups.js';

const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'example' : 'examples'}`;

/** Examples under Projects: what ships with Beetle Design (the sample), each an ordinary project row.
    The owner may remove one; a Viewer (`readOnly`) sees them without Remove. None, no section. */
export function Examples({ examples, readOnly = false }: { examples: readonly Project[]; readOnly?: boolean }) {
  if (examples.length === 0) return null;
  return (
    <section className="home-section examples" aria-labelledby="examples-title">
      <div className="home-head examples-head">
        <h2 id="examples-title" tabIndex={-1}>
          Examples
        </h2>
        <span className="quiet">{count(examples.length)}</span>
      </div>
      <p className="examples-lead">
        {readOnly
          ? 'Shipped with Beetle Design, to learn the viewer. Not one of this installation’s projects.'
          : 'Shipped with Beetle Design, to learn the viewer. Not one of your projects: pushes never land here, and once removed it does not come back.'}
      </p>
      <ProjectRows projects={examples} readOnly={readOnly} heading="examples-title" />
    </section>
  );
}
