import { PanesMark } from '../../components/PanesMark.js';

/** Home with no projects. The push command and upload arrive in the next D0 tasks, so the card says so plainly. */
export function FirstRun() {
  return (
    <section className="first-run" aria-labelledby="first-run-title">
      <PanesMark size={44} />
      <h1 id="first-run-title">Review every screen before it is built.</h1>
      <p className="lead">
        A bundle is a folder of screenshots with a manifest that lists every case, skin and viewport. Each one you add
        becomes a project here.
      </p>
      <div className="ways">
        <div className="way">
          <h2>Push from a project</h2>
          <p>
            Projects arrive with <code>beetle-design push</code>, coming in the next D0 task.
          </p>
        </div>
        <div className="way">
          <h2>Open the sample</h2>
          <p>A small example project to learn the viewer on. It will ship in the image and install by default.</p>
        </div>
      </div>
    </section>
  );
}
