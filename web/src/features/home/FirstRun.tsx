import { PanesMark } from '../../components/PanesMark.js';
import { PushWays } from './PushWays.js';
import { SampleWay, type Project } from './SampleWay.js';
import { UploadWay } from './UploadWay.js';
import type { BundleUpload } from './upload/useBundleUpload.js';

/** The ways to add a project, one card each: push, upload a .zip, and the sample while it is installed. */
export function Ways(props: { sample: Project | undefined; upload: BundleUpload; heading: 'h2' | 'h3' }) {
  return (
    <div className="ways">
      <PushWays heading={props.heading} />
      <UploadWay upload={props.upload} heading={props.heading} />
      <SampleWay sample={props.sample} heading={props.heading} />
    </div>
  );
}

/** Home before any project of one's own. */
export function FirstRun({ sample, upload }: { sample: Project | undefined; upload: BundleUpload }) {
  return (
    <section className="first-run" aria-labelledby="first-run-title">
      <PanesMark size={56} />
      <h1 id="first-run-title">Review every screen before it is built.</h1>
      <p className="lead">
        A project is a bundle of screenshots: every screen, state, skin and viewport, with the design boards to compare
        against. Add one to start.
      </p>
      <Ways sample={sample} upload={upload} heading="h2" />
    </section>
  );
}
