/* One project's settings, General and Checks, the tab in the address. Anyone with a role on the
   project reads them; its Admins change them, but for an example's, which stay as shipped. */
import type { ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { roleOn, signInCode, useAccount } from '../../app/account.js';
import { notFound } from '../../app/api.js';
import { NotFound } from '../../app/NotFound.js';
import { openOrganisation } from '../../app/organisations.js';
import { Banner } from '../../components/Banner.js';
import { Chrome } from '../../components/Chrome.js';
import { OrgSwitcher } from '../../components/OrgSwitcher.js';
import { Segment } from '../../components/Segment.js';
import { SignIn } from '../../components/SignIn.js';
import { isExample, targetsOf, type Project } from '../home/projectGroups.js';
import { useProjects } from '../home/useProjects.js';
import { Checks } from './Checks.js';
import { useProjectSettings, type ProjectSettings as Settings } from './data.js';
import { General } from './General.js';

const tabs = [
  ['general', 'General'],
  ['checks', 'Checks'],
] as const;

type Tab = (typeof tabs)[number][0];

/** General, unless the address names Checks. */
function useTab() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'checks' ? 'checks' : 'general';
  const open = (next: Tab) => setParams(next === 'general' ? {} : { tab: next }, { replace: true });
  return { tab, open };
}

function Body({ project, settings }: { project: Project; settings: Settings }) {
  const session = useAccount().data;
  const { tab, open } = useTab();
  const admin = roleOn(session, project.id) === 'admin';
  const change = admin && !isExample(project);
  // A project without a design has nothing to check: no tabs at all.
  const shown = settings.design ? tab : 'general';
  return (
    <main className="page installation">
      <div className="home-head">
        <h1>{settings.name}</h1>
        <span className="quiet">
          {admin ? 'Project settings' : 'Project settings · only an Admin of this project can change them'}
        </span>
      </div>
      {settings.design && (
        <div className="ac-tabs">
          <Segment
            tray
            label="Project settings"
            choices={tabs.map(([key, label]) => ({
              key,
              label,
              title: label,
              pressed: shown === key,
              onPick: () => open(key),
            }))}
          />
        </div>
      )}
      {shown === 'checks' ? (
        <Checks project={project.id} settings={settings} change={change} />
      ) : (
        <General
          project={project}
          settings={settings}
          change={change}
          targets={targetsOf(session, project)}
          remove={admin}
        />
      )}
    </main>
  );
}

/** The page's chrome, with the switcher at the project's organisation where this person sees it. */
function Framed({ organisation, children }: { organisation: string | undefined; children: ReactNode }) {
  const seen = useAccount().data?.organisations.find((found) => found.id === organisation);
  const navigate = useNavigate();
  const move = (next: string) => {
    openOrganisation(next);
    void navigate('/');
  };
  return (
    <Chrome account scope={seen && <OrgSwitcher shown={seen} onPick={move} />}>
      {children}
    </Chrome>
  );
}

function Page({ id }: { id: string }) {
  const account = useAccount();
  const projects = useProjects();
  const settings = useProjectSettings(id);
  const signIn = signInCode(account.error ?? settings.error);
  if (signIn)
    return (
      <Chrome docs={false}>
        <main className="page">
          <SignIn link ended={signIn === 'session_ended'} />
        </main>
      </Chrome>
    );
  if (notFound(settings.error)) return <NotFound />;
  const project = projects.data?.projects.find((found) => found.id === id);
  const failed = [account, projects, settings].some((query) => query.isError);
  return (
    <Framed organisation={settings.data?.organisation.id}>
      {account.data && project && settings.data && <Body project={project} settings={settings.data} />}
      {failed && <Banner tone="fail">Beetle Design is not answering</Banner>}
    </Framed>
  );
}

export function ProjectSettings() {
  const { project = '' } = useParams();
  return <Page key={project} id={project} />;
}
