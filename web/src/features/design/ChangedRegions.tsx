/* The end of After's caption where the two sides differ: the changed mark and how many regions. */
export function ChangedRegions({ count }: { count: number }) {
  return (
    <span className="dz-changed">
      <span className="cmp-dot k-changed" aria-hidden="true" />
      Changed · <b>{`${count} ${count === 1 ? 'region' : 'regions'}`}</b>
    </span>
  );
}
