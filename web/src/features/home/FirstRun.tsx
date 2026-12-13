import { PanesMark } from '../../components/PanesMark.js';
import { PushWays } from './PushWays.js';
import { SampleWay, type Project } from './SampleWay.js';

/** Home before any project of one's own: how to push the first bundle, and the sample when it is
    installed. Upload comes in a later D0 task. */
export function FirstRun({ sample }: { sample: Project | undefined }) {
  return (
    <section className="first-run" aria-labelledby="first-run-title">
      <PanesMark size={44} />
      <h1 id="first-run-title">Review every screen before it is built.</h1>
      <p className="lead">
        A bundle is a folder of screenshots with a manifest that lists every case, skin and viewport. Each one you push
        becomes a project here.
      </p>
      <div className="ways">
        <PushWays />
        <SampleWay sample={sample} />
      </div>
    </section>
  );
}
