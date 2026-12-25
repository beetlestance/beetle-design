import { tip } from '../../components/HoverLabel.js';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { ComparePicker } from './compare/ComparePicker.js';
import { useCompareLink } from './compare/link.js';
import { VersionPicker } from './VersionPicker.js';
import type { ReviewModel } from './model.js';

/** The path at the top left: home / project, version (and, while comparing, what with) / screen. */
export function PathBar(props: {
  project: string;
  model?: ReviewModel | undefined;
  /** The screen picker, and in a project with a design too the narrow side toggle. */
  screens?: ReactNode;
  /** The narrow layout's More menu, at the end of the path. */
  more?: ReactNode;
}) {
  const { project, model, screens, more } = props;
  const comparing = useCompareLink().before !== undefined;
  return (
    <nav className="rv-path" aria-label="Path" data-part="path">
      <Link to="/" className="crumb-home" aria-label="All projects" {...tip('All projects')}>
        <Icon name="home" />
        <ShortLabel text="Projects" />
      </Link>
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      {model ? (
        <>
          <span className="crumb-project">{model.project.name}</span>
          <span className="crumb-sep crumb-vsep" aria-hidden="true">
            /
          </span>
          <VersionPicker model={model} project={project} />
          {comparing && <ComparePicker model={model} project={project} />}
        </>
      ) : (
        <span className="crumb-project">{project}</span>
      )}
      {screens}
      {more}
    </nav>
  );
}
