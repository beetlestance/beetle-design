/** A control's short visible name, shown under its icon while Show labels is on (Help menu). The
    control's accessible name already says it, so assistive technology skips it. */
export function ShortLabel({ text }: { text: string }) {
  return (
    <span className="short-label" aria-hidden="true">
      {text}
    </span>
  );
}
