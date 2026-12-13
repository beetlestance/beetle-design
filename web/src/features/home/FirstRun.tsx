import { PanesMark } from '../../components/PanesMark.js';
import { Command } from '../../components/Command.js';

/** Home with no projects: how to push the first bundle. Upload and the sample come in later D0 tasks. */
export function FirstRun() {
  const origin = window.location.origin;
  return (
    <section className="first-run" aria-labelledby="first-run-title">
      <PanesMark size={44} />
      <h1 id="first-run-title">Review every screen before it is built.</h1>
      <p className="lead">
        A bundle is a folder of screenshots with a manifest that lists every case, skin and viewport. Each one you push
        becomes a project here.
      </p>
      <div className="ways">
        <div className="way">
          <h2>Push from a project</h2>
          <p>Create a push token on this installation, once:</p>
          <Command text="docker compose run --rm setup token" />
          <p>Then, from a Beetle Design checkout with the token in BEETLE_DESIGN_TOKEN:</p>
          <Command text={`node dist/cli/beetle-design.js push bundle ./bundle --to ${origin}`} />
        </div>
        <div className="way">
          <h2>Open the sample</h2>
          <p>A small example project to learn the viewer on. It will ship in the image and install by default.</p>
        </div>
      </div>
    </section>
  );
}
