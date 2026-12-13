import type { ActivityResponse } from '@beetle-design/contracts';
import { UploadRow } from './UploadRow.js';

/** Uploads that are not projects yet, newest first. Nothing is dropped silently: a refused upload
    stays here until someone removes it. */
export function Activity({ activity }: { activity: ActivityResponse }) {
  if (activity.uploads.length === 0) return null;
  return (
    <section className="home-section" aria-labelledby="uploads-title">
      <div className="home-head">
        <h2 id="uploads-title">Uploads</h2>
        <span className="quiet">
          {activity.total > activity.uploads.length
            ? `Newest ${activity.uploads.length} of ${activity.total}`
            : activity.total}
        </span>
      </div>
      <ul className="hp-list">
        {activity.uploads.map((upload) => (
          <UploadRow key={upload.id} upload={upload} />
        ))}
      </ul>
    </section>
  );
}
