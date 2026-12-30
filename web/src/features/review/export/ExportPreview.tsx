/* Comment export's right pane: what leaves the installation, the report's warnings, and the
   report itself, as Markdown or as a pull request shows it (read back from the same text). */
import { Segment } from '../../../components/Segment.js';
import type { ExportList, ExportReport } from './data.js';
import { RenderedReport } from './RenderedReport.js';

export type View = 'markdown' | 'rendered';

interface PreviewProps {
  view: View;
  onView: (view: View) => void;
  list: ExportList | undefined;
  /** What the report holds of each comment. */
  holds: string;
  /** How many comments are chosen. */
  chosen: number;
  /** The report of the chosen comments, once it is ready. */
  report: ExportReport | undefined;
  /** Why the report could not be made. */
  problem: string | undefined;
}

function Waiting({ list, chosen, problem }: Pick<PreviewProps, 'list' | 'chosen' | 'problem'>) {
  if (problem)
    return (
      <div className="ex-box ex-wait" role="alert">
        {problem}
      </div>
    );
  const empty = list && list.current.length === 0 && list.earlier.length === 0;
  if (list && chosen === 0)
    return (
      <div className="ex-box ex-wait">
        {empty ? 'Nothing to preview.' : 'Choose at least one comment to see the report.'}
      </div>
    );
  return (
    <div className="ex-box ex-wait" role="status">
      Preparing the preview
    </div>
  );
}

function Report({ report, view, holds }: { report: ExportReport; view: View; holds: string }) {
  const n = report.comments;
  return (
    <>
      <p className="ex-leaves">
        <b>What leaves Beetle Design: </b>
        {`only this text, when you paste it. ${n} ${n === 1 ? 'comment' : 'comments'}: ${holds}. No screenshots, no other comments.`}
      </p>
      {report.warnings.length > 0 && (
        <ul className="ex-warns" aria-label="Warnings">
          {report.warnings.map((warning) => (
            <li key={warning.text} className={`is-${warning.tone}`}>
              <span className="banner-dot" aria-hidden="true" />
              <span>{warning.text}</span>
            </li>
          ))}
        </ul>
      )}
      {view === 'markdown' ? (
        // A scrolling region the keyboard can reach and select text in.
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- the report scrolls and its text is selected from here
        <pre className="ex-box ex-markdown" tabIndex={0} role="region" aria-label="Markdown report">
          {report.markdown}
        </pre>
      ) : (
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- the rendered report scrolls
        <div className="ex-box" tabIndex={0} role="region" aria-label="Report as a pull request shows it">
          <RenderedReport markdown={report.markdown} />
        </div>
      )}
    </>
  );
}

export function ExportPreview(props: PreviewProps) {
  const { view, onView, report } = props;
  const choices: [View, string][] = [
    ['markdown', 'Markdown'],
    ['rendered', 'As a pull request shows it'],
  ];
  return (
    <section className="ex-preview" aria-labelledby="ex-preview-title">
      <div className="ex-prevhead">
        <h3 id="ex-preview-title">Preview</h3>
        <Segment
          label="Preview as"
          choices={choices.map(([key, label]) => ({
            key,
            label,
            title: label,
            pressed: view === key,
            onPick: () => onView(key),
          }))}
        />
      </div>
      {report ? <Report report={report} view={view} holds={props.holds} /> : <Waiting {...props} />}
    </section>
  );
}
