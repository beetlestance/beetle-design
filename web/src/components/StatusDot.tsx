/* The coloured dot every message above the bottom bar starts with: red for what failed, yellow for a
   warning, blue for information or progress. The words say the same. Styles: styles/app.css. */
export type Tone = 'fail' | 'warn' | 'info';

export const StatusDot = ({ tone }: { tone: Tone }) => <span className={`banner-dot is-${tone}`} aria-hidden="true" />;
