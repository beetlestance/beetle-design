/* A component or Stylesheet page on the stage while comparing: before and after. */
import type { DesignPartRef } from '@beetle-design/contracts';
import { ComponentCompare } from './ComponentCompare.js';
import { useDesignFiles } from './data.js';
import type { Design } from './model.js';
import type { PartProps } from './PartShell.js';
import { PageCompare } from './stylesheet/PageCompare.js';
import { pageOfComponent } from './stylesheet/pages.js';

/** The part the link puts over the screen: a page (`style`), or a component (`component`). An icon
    or artwork is on its page. */
export function partOn(design: Design, params: URLSearchParams): DesignPartRef | undefined {
  const style = params.get('style');
  if (style !== null) return { kind: 'page', name: style };
  const name = params.get('component');
  if (name === null || !Object.hasOwn(design.components, name)) return undefined;
  const piece = pageOfComponent(design, name);
  return piece ? { kind: 'page', name: piece } : { kind: 'component', name };
}

export function PartCompare({ part, ...props }: Omit<PartProps, 'name'> & { part: DesignPartRef }) {
  const { data } = useDesignFiles(props.workspace.project, props.against);
  // The files at hand may still be another version's.
  const before = data?.version.id === props.against && data.parsed.ok ? data.parsed.design : undefined;
  const Part = part.kind === 'component' ? ComponentCompare : PageCompare;
  return <Part {...props} name={part.name} before={before} />;
}
