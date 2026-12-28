/* A card uses a scaled copy of the first saved screen. */
import { useEffect, useState } from 'react';
import { late } from '../../components/pictures.js';
import { useTheme } from '../../components/Theme.js';
import { useDesign } from '../design/data.js';
import { previewPath, sized } from '../design/preview.js';
import { askedId, openedAt, versionLabel } from '../design/versions.js';

import { knownFailures } from '../design/coverageSummary.js';

function useWidth() {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return undefined;
    const watch = new ResizeObserver(() => setWidth(element.clientWidth));
    watch.observe(element);
    return () => watch.disconnect();
  }, [element]);
  return { ref: setElement, width };
}

export interface CardHead {
  version: string;
  label: string;
  createdAt: string;
  broken: number | undefined;
}

/** Only the small caption survives the preview leaving the viewport. */
export function DesignShot({
  project,
  listed,
  onHead,
}: {
  project: string;
  listed: string | undefined;
  onHead: (head: CardHead) => void;
}) {
  const head = useDesign(project, listed ? 'off' : false);
  const answer = head.data;
  const version = listed ?? askedId(answer, null);
  const theme = useTheme();
  const [failed, fail] = useState<string>();
  const { ref, width } = useWidth();
  const src = version && width > 0 ? sized(previewPath(project, version, theme), width) : undefined;
  useEffect(() => {
    if (!answer) return;
    const opened = openedAt(answer);
    onHead({
      version: opened.id,
      label: versionLabel(answer.versions, opened),
      createdAt: opened.createdAt,
      broken: knownFailures(opened.id),
    });
  }, [answer, onHead]);
  return (
    <div className="home-shot" ref={ref}>
      {head.isError || (src && failed === src) ? (
        <span className="home-noshot">The design could not be shown</span>
      ) : (
        src && <img key={src} {...late(src)} src={src} alt="" onError={() => fail(src)} />
      )}
    </div>
  );
}
