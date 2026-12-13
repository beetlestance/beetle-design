import { PanesMark } from '../../components/PanesMark.js';
import { PushWays } from './PushWays.js';

/** Home with no projects: how to push the first bundle. Upload and the sample come in later D0 tasks. */
export function FirstRun() {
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
        <div className="way">
          <h2>Open the sample</h2>
          <p>A small example project to learn the viewer on. It will ship in the image and install by default.</p>
        </div>
      </div>
    </section>
  );
}
