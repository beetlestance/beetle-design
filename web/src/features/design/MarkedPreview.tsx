import { useEffect, useState } from 'react';
import { checkDesignPreviewMarks, type DesignPreviewMarks } from '@beetle-design/contracts';
import type { Anchor } from '../../../frame/protocol.js';
import { outlineOf, placedAt } from './outline.js';
import { sized } from './preview.js';
import { previewRead } from './backgroundReads.js';

type Picture = { url: string; marks: DesignPreviewMarks };
async function read(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/'))
    throw new Error('Preview unavailable');
  const marks = checkDesignPreviewMarks(JSON.parse(response.headers.get('X-Preview-Marks') ?? 'null'));
  if (!marks.ok) throw new Error('Missing preview marks');
  return { blob: await response.blob(), marks: marks.value };
}

function usePicture(url: string) {
  const [picture, set] = useState<Picture | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let src: string | undefined;
    void previewRead(signal, () => read(url, signal))
      .then(({ blob, marks }) => {
        if (signal.aborted) return;
        src = URL.createObjectURL(blob);
        set({ url: src, marks });
      })
      .catch(() => {
        if (!signal.aborted) set(null);
      });
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [url]);
  return picture;
}

interface Props {
  path: string;
  anchor: Anchor;
  row?: number | undefined;
  width: number;
  title: string;
  mark: 'ck-mark' | 'dz-box';
}

function ImageWithMarks({ url, width, title, mark }: Pick<Props, 'width' | 'title' | 'mark'> & { url: string }) {
  const picture = usePicture(url);
  if (picture === null) return <span className="dz-ph">Preview unavailable</span>;
  if (!picture) return <span data-pending />;
  const { width: original, height, rects } = picture.marks;
  const scale = width / original;
  const h = height * scale;
  const crop = mark === 'dz-box' ? Math.min(h, width / 1.6) : h;
  // Cropped round what is outlined, where anything of it is seen.
  const selected = rects[0] && (outlineOf(rects[0]) ?? rects[0]);
  const top = selected ? Math.max(0, Math.min(h - crop, (selected.y + selected.h / 2) * scale - crop / 2)) : 0;
  return (
    <div style={{ position: 'relative', height: crop, overflow: 'hidden' }}>
      <img src={picture.url} alt={title} style={{ position: 'absolute', left: 0, top: -top, width, height: h }} />
      {rects.map((r, i) => {
        const seen = outlineOf(r);
        if (!seen) return null;
        const at = placedAt(seen, scale);
        return <span key={i} className={mark} aria-hidden="true" style={{ ...at, top: at.top - top }} />;
      })}
    </div>
  );
}

export function MarkedPreview({ path, anchor, row, width, title, mark }: Props) {
  const query = new URLSearchParams({ file: anchor.file, element: anchor.id });
  if (row !== undefined) query.set('row', String(row));
  const url = sized(path, width) + '&' + query;
  return <ImageWithMarks key={url} {...{ url, width, title, mark }} />;
}
