/* One state in the rail at the left of Review, on either side. */
export function StateRow(props: {
  title: string;
  current: boolean;
  /** The mark's class: a decision, a failure, or none. */
  mark: string;
  /** Said at the right: "fails", "not implemented", "not in the design". */
  note?: string | undefined;
  /** Read out after the title; the mark says it to the eye. */
  spoken?: string | undefined;
  onPick: () => void;
}) {
  const { title, current, mark, note, spoken, onPick } = props;
  return (
    <li>
      <button type="button" className="dz-st" aria-current={current} onClick={onPick}>
        <span className={mark} aria-hidden="true" />
        <span className="dz-stname">
          {title}
          {spoken && <span className="sr-only">{spoken}</span>}
        </span>
        {note && <span className="dz-fails">{note}</span>}
      </button>
    </li>
  );
}
