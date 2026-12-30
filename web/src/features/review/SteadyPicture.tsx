import { useState } from 'react';
import type { usePictureLoad } from './usePictureLoad.js';

/** A screenshot that arrives without a blank frame: the one before it, or its thumbnail, stands in
    until it is decoded. Fills its box, which has the picture's proportions. */
export function SteadyPicture({ load, alt }: { load: ReturnType<typeof usePictureLoad>; alt: string }) {
  const { picture, held, ready, visible } = load;
  const [broken, setBroken] = useState<string>();
  const { thumbnail } = picture;
  return (
    <>
      {held && <img key={held.src} className="shot-full is-ready" src={held.src} alt="" draggable={false} />}
      {!ready && thumbnail && thumbnail !== broken && (
        <img
          key={thumbnail}
          className={held ? 'shot-thumb is-late' : 'shot-thumb'}
          src={thumbnail}
          alt=""
          draggable={false}
          onError={() => setBroken(thumbnail)}
        />
      )}
      <img
        key={picture.src}
        className={visible ? 'shot-full is-ready' : 'shot-full'}
        src={picture.src}
        alt={alt}
        width={picture.width}
        height={picture.height}
        draggable={false}
        decoding={visible ? 'sync' : 'async'}
        onLoad={(event) => load.arrived(event.currentTarget)}
        onError={load.fail}
      />
    </>
  );
}
