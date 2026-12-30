import { tip } from '../../components/HoverLabel.js';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { ProjectName } from '../../components/ProjectName.js';
import { ComparePicker } from './compare/ComparePicker.js';
import { useCompareLink } from './compare/link.js';
import { VersionPicker } from './VersionPicker.js';
import type { ReviewModel } from './model.js';

/** The path at the top left: home / project, version (and, while comparing, what with) / screen. */
export function PathBar(props: {
  project: string;
  /** Said before the revision is read. */
  name?: string | undefined;
  model?: ReviewModel | undefined;
  /** The screen picker. */
  screens?: ReactNode;
  /** While comparing with the design: its version. */
  beside?: ReactNode;
}) {
  const { project, name = project, model, screens, beside } = props;
  const comparing = useCompareLink().before !== undefined;
  return (
    <nav className="rv-path" aria-label="Path" data-part="path">
      <Link to="/" className="crumb-home" aria-label="All projects" {...tip('All projects')}>
        <Icon name="home" />
      </Link>
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      {model ? (
        <>
          <ProjectName project={project} name={model.project.name} />
          <span className="crumb-sep crumb-vsep" aria-hidden="true">
            /
          </span>
          <VersionPicker model={model} project={project} />
          {comparing && <ComparePicker model={model} project={project} />}
          {beside}
        </>
      ) : (
        <ProjectName project={project} name={name} />
      )}
      {screens}
    </nav>
  );
}
