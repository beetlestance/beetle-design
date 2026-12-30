/* A card uses a scaled copy of the first saved screen. */
import { useEffect, useState } from 'react';
import { late } from '../../components/pictures.js';
import { useTheme } from '../../components/Theme.js';
import { useDesign, useDesignFiles } from '../design/data.js';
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

/** What a card says in place of a picture. Without a screen or a sampled component there is nothing
    to draw, and nothing went wrong. */
function useNoShot(project: string, version: string | undefined) {
  const { data } = useDesignFiles(project, version, true);
  const bare = data?.parsed.ok === true && data.parsed.design.screens.length === 0;
  return bare ? 'No screens yet' : 'The design could not be shown';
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
  const noPicture = src !== undefined && failed === src;
  const noShot = useNoShot(project, noPicture ? version : undefined);
  return (
    <div className="home-shot" ref={ref}>
      {head.isError || noPicture ? (
        <span className="home-noshot">{noShot}</span>
      ) : (
        src && <img key={src} {...late(src)} src={src} alt="" onError={() => fail(src)} />
      )}
    </div>
  );
}
