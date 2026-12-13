const LATER = ['Matrix', 'Coverage', 'Findings'];

/** The middle pill: the four screens. Only Review is built; the others are shown, disabled, so
    the layout does not change when they arrive. */
export function ScreenTabs() {
  return (
    <div className="rv-tabs" role="tablist" aria-label="Screens">
      <button type="button" role="tab" aria-selected="true" aria-controls="review-main" className="tab">
        Review
      </button>
      {LATER.map((name) => (
        <button
          key={name}
          type="button"
          role="tab"
          aria-selected="false"
          className="tab"
          disabled
          title={`${name}: not built yet`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
