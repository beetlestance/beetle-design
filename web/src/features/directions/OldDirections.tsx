import '../../app/workbenchStyles.js';
/* A link to the old Directions screen opens the same thing in Review, with Compare on variants: the
   screen and state it named, and the variant whose comments it had open. */
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useDesign, useDesignFiles } from '../design/data.js';
import { carried, designPath, screenPath } from '../design/view.js';
import { useDirections } from './data.js';
import { firstScreen } from './model.js';

/** The query Review opens with: what the old link named, in the new names. */
function queryOf(params: URLSearchParams): string {
  const kept = ['state', 'comment', 'panel'].flatMap((key) => {
    const value = params.get(key);
    return value === null ? [] : [[key, value]];
  });
  return carried(params, {
    ...Object.fromEntries(kept),
    version: undefined,
    compare: 'variants',
    direction: params.get('talk') ?? undefined,
  });
}

export function OldDirections() {
  const { project = '' } = useParams();
  const [params] = useSearchParams();
  const design = useDesign(project);
  const files = useDesignFiles(project, design.data?.head.id);
  const list = useDirections(project);
  const parsed = files.data?.parsed;
  const failed = [design.isError, files.isError, list.isError, parsed?.ok === false].includes(true);
  // Without them the design's own page says what is wrong.
  if (failed) return <Navigate replace to={designPath(project)} />;
  if (!parsed?.ok || !list.data) return null;
  const open = list.data.directions.filter((d) => d.state === 'open');
  const screen = params.get('screen') ?? firstScreen(parsed.design, open);
  return <Navigate replace to={screenPath(project, screen) + queryOf(params)} />;
}
