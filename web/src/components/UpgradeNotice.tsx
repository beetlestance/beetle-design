import { useEffect, useSyncExternalStore } from 'react';
import { isOutdated, onOutdated, watchForUpgrade } from '../app/upgrade.js';
import { Banner } from './Banner.js';

/** Said only where the tab could not reload by itself (app/upgrade.ts). */
export function UpgradeNotice() {
  useEffect(() => watchForUpgrade(), []);
  if (!useSyncExternalStore(onOutdated, isOutdated)) return null;
  return (
    <div className="upgrade-notice">
      <Banner
        tone="warn"
        action={
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Reload
          </button>
        }
      >
        Beetle Design was updated. Reload to continue.
      </Banner>
    </div>
  );
}
