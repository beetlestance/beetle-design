/* One organisation's own screen, for its Admins: General and Members. */
import { useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { runsInstallation, signInCode, useAccount, type Organisation } from '../../app/account.js';
import { NotFound } from '../../app/NotFound.js';
import { openOrganisation, useOrganisations } from '../../app/organisations.js';
import { Banner } from '../../components/Banner.js';
import { Chrome } from '../../components/Chrome.js';
import { OrgSwitcher } from '../../components/OrgSwitcher.js';
import { Segment } from '../../components/Segment.js';
import { SetRow } from '../../components/SetRow.js';
import { SignIn } from '../../components/SignIn.js';
import { counted } from '../home/tally.js';
import { AddPerson } from './AddPerson.js';
import { General } from './General.js';
import { Members } from './Members.js';

const tabs = [
  ['general', 'General'],
  ['members', 'Members'],
] as const;

type Tab = (typeof tabs)[number][0];

/** Members, unless the address names General. */
function useTab() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'general' ? 'general' : 'members';
  const open = (next: Tab) => setParams(next === 'general' ? { tab: next } : {}, { replace: true });
  return { tab, open };
}

function NoMembersHere() {
  return (
    <div className="hp-list settings">
      <SetRow label="Members">
        <b>Network only</b>
        <p className="dim">
          On a local installation only this machine opens Beetle Design, so there is nobody to let in. People sign in
          with the OpenID Connect provider that network access uses.
        </p>
      </SetRow>
    </div>
  );
}

function GeneralTab({ organisation }: { organisation: Organisation }) {
  const installation = runsInstallation(useAccount().data);
  const counts = useOrganisations().data?.organisations;
  const own = counts?.find((found) => found.id === organisation.id);
  return (
    <General
      organisation={organisation}
      deletion={installation && own ? { projects: own.projects, only: counts?.length === 1 } : undefined}
    />
  );
}

function Tabs({ organisation }: { organisation: Organisation }) {
  const session = useAccount().data;
  const { tab, open } = useTab();
  const [adding, setAdding] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const network = session?.access === 'network';
  const owner = session?.role === 'owner';
  const members = network ? <Members organisation={organisation} owner={owner} /> : <NoMembersHere />;
  return (
    <>
      <div className="org-tabs">
        <Segment
          tray
          label="Organisation"
          choices={tabs.map(([key, label]) => ({
            key,
            label,
            title: label,
            pressed: tab === key,
            onPick: () => open(key),
          }))}
        />
        {tab === 'members' && network && (
          <button ref={button} type="button" className="btn" aria-haspopup="dialog" onClick={() => setAdding(true)}>
            Add person
          </button>
        )}
      </div>
      {tab === 'members' ? members : <GeneralTab organisation={organisation} />}
      {adding && (
        <AddPerson
          organisation={organisation}
          installation={runsInstallation(session)}
          owner={owner}
          returnFocus={() => button.current}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}

function Head({ organisation }: { organisation: Organisation }) {
  const own = useOrganisations().data?.organisations.find((found) => found.id === organisation.id);
  // With local access there is nobody but this machine to count.
  const people = useAccount().data?.access === 'network' ? own?.people : undefined;
  return (
    <div className="home-head">
      <h1>{organisation.name}</h1>
      {own && (
        <span className="quiet">
          {counted(own.projects, 'project')}
          {typeof people === 'number' && ` · ${counted(people, 'person', 'people')}`}
        </span>
      )}
    </div>
  );
}

function Body({ organisation }: { organisation: Organisation }) {
  return (
    <main className="page installation">
      <Head organisation={organisation} />
      {organisation.role === 'admin' ? (
        <Tabs key={organisation.id} organisation={organisation} />
      ) : (
        <p className="quiet">Only an Admin of {organisation.name} manages it.</p>
      )}
    </main>
  );
}

export function OrganisationPage() {
  const { organisation: id } = useParams();
  const account = useAccount();
  const navigate = useNavigate();
  const session = account.data;
  const organisation = session?.organisations.find((found) => found.id === id);
  const signIn = signInCode(account.error);
  if (signIn)
    return (
      <Chrome>
        <main className="page">
          <SignIn ended={signIn === 'session_ended'} />
        </main>
      </Chrome>
    );
  if (session && !organisation) return <NotFound />;
  const move = (next: string) => {
    openOrganisation(next);
    const admin = session?.organisations.find((found) => found.id === next)?.role === 'admin';
    void navigate(admin ? `/organisations/${encodeURIComponent(next)}` : '/');
  };
  return (
    <Chrome account scope={organisation && <OrgSwitcher shown={organisation} onPick={move} />}>
      {organisation && <Body organisation={organisation} />}
      {account.isError && <Banner tone="fail">Beetle Design is not answering</Banner>}
    </Chrome>
  );
}
