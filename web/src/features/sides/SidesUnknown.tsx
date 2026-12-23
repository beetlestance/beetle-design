/* Said when the installation did not answer which sides the project has, so a missing toggle is
   not taken for a project with one side. */
import { Banner } from '../../components/Banner.js';
import { useSides } from './context.js';

export function SidesUnknown() {
  const { side, retry } = useSides();
  if (!retry) return null;
  const other = side === 'design' ? 'screenshots of its implementation' : 'a design';
  return (
    <Banner
      tone="fail"
      action={
        <button type="button" className="btn ghost" onClick={retry}>
          Retry
        </button>
      }
    >
      Could not find out whether this project has {other} too
    </Banner>
  );
}
