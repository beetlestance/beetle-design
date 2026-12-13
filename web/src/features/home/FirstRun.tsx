import { PanesMark } from '../../components/PanesMark.js';
import { PushWays } from './PushWays.js';
import { SampleWay, type Project } from './SampleWay.js';
import { UploadWay } from './UploadWay.js';
import type { BundleUpload } from './upload/useBundleUpload.js';

/** Home before any project of one's own: push, upload a .zip, and the sample when it is installed. */
export function FirstRun({ sample, upload }: { sample: Project | undefined; upload: BundleUpload }) {
  return (
    <section className="first-run" aria-labelledby="first-run-title">
      <PanesMark size={44} />
      <h1 id="first-run-title">Review every screen before it is built.</h1>
      <p className="lead">
        A bundle is a folder of screenshots with a manifest that lists every case, skin and viewport. Each one you push
        or upload becomes a project here.
      </p>
      <div className="ways">
        <PushWays />
        <UploadWay upload={upload} />
        <SampleWay sample={sample} />
      </div>
    </section>
  );
}
