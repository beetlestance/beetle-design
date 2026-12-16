import type { ReactNode } from 'react';
import { Guide, useScreenGuide } from '../Guide.js';
import type { ReviewModel } from '../model.js';
import { PathBar } from '../PathBar.js';
import { screenKeys, ScreenTabs, useScreen, type Screen } from '../ScreenTabs.js';
import { WindowedList, type ListRow } from './WindowedList.js';

/** The frame of the two list screens: the path and tabs, a heading and a lead, then blocks in
    columns at least 620px wide (two on a desktop, one on a laptop). */
export function ListScreen(props: {
  model: ReviewModel;
  project: string;
  screen: Screen;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  const { model, project, screen, title, lead, children } = props;
  const [, go] = useScreen();
  const { guide, open } = useScreenGuide(screenKeys(screen, go));
  const guiding = guide.step !== undefined;
  return (
    <div className="rv ls" data-guide={guide.part}>
      <header className="rv-top" inert={guiding}>
        <PathBar project={project} model={model} detailsOpen={false} onDetails={() => undefined} />
        <ScreenTabs onGuide={open} />
      </header>
      <main id="review-main" className="rv-main ls-page" aria-label={title} inert={guiding}>
        <h1 className="ls-title">
          <span className="sr-only">{`${model.project.name}:`}</span> {title}
        </h1>
        {lead && <p className="ls-lead">{lead}</p>}
        <div className="ls-cols">{children}</div>
      </main>
      <Guide guide={guide} screen={screen} />
    </div>
  );
}

export type Tone = 'fail' | 'warn' | 'mute';

/** A status chip as in the reference: a pill with a small status dot and its word. */
export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="ls-chip">
      <span className={`ls-dot is-${tone}`} aria-hidden="true" />
      {children}
    </span>
  );
}

/** One group: a heading with its count (the title in a status chip when it has a `tone`), then
    its bordered, windowed table of rows, or what an empty group means. */
export function ListBlock(props: {
  id: string;
  title: ReactNode;
  /** The heading as plain text, naming the list. */
  name: string;
  count: string;
  tone?: Tone | undefined;
  empty: string;
  rows: ListRow[];
  /** Rows of two lines, for long details. */
  tall?: boolean;
}) {
  const { id, title, name, count, tone, empty, rows, tall = false } = props;
  return (
    <section className="ls-block" aria-labelledby={id}>
      <h2 id={id} className="ls-head">
        {tone ? <Chip tone={tone}>{title}</Chip> : <span className="ls-name">{title}</span>}{' '}
        <span className="ls-count">{count}</span>
      </h2>
      {rows.length > 0 ? <WindowedList label={name} rows={rows} tall={tall} /> : <p className="ls-empty">{empty}</p>}
    </section>
  );
}
