import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar.js';
import { Banner } from '../../components/Banner.js';
import { Chrome } from '../../components/Chrome.js';
import { Segment } from '../../components/Segment.js';
import { SignIn } from '../../components/SignIn.js';
import { SetRow } from '../../components/SetRow.js';
import { Message } from '../../components/Message.js';
import { NetworkOnly, NOBODY_TO_LET_IN } from '../../components/NetworkOnly.js';
import { ConnectAgent } from '../../components/ConnectAgent.js';
import { ApiError } from '../../app/api.js';
import { signInCode, useAccount } from '../../app/account.js';
import { Tokens } from '../tokens/Tokens.js';
import { useInstallation, useSessions, useSignOuts, type Installation as Facts } from './data.js';
import { ThisBrowser } from './Sessions.js';
import { Screenshots } from './Screenshots.js';
import { Audit } from './Audit.js';
import { Members } from './Members.js';
import { ServiceAccounts } from './ServiceAccounts.js';

function Access({ facts }: { facts: Facts }) {
  if (facts.access === 'network')
    return (
      <SetRow label="Access">
        <b>Network</b>
        <div>
          <code>{facts.origin}</code>
        </div>
        <p className="dim">Set in .env. Change it there and restart Beetle Design.</p>
      </SetRow>
    );
  return (
    <SetRow label="Access">
      <b>Local</b> · this machine only, <code>{facts.origin}</code>
      <p className="dim">
        To open Beetle Design from other machines, set <code>BEETLE_DESIGN_ACCESS=network</code> and an OpenID Connect
        provider in <code>.env</code>.
      </p>
    </SetRow>
  );
}

function Provider({ provider }: { provider: NonNullable<Facts['provider']> }) {
  return (
    <SetRow label="Sign-in provider">
      <b>{provider.name}</b>
      <p className="dim">
        {provider.issuer} · client {provider.clientId}
      </p>
      <p className="dim">Nobody has a password here. Everyone signs in with it; each needs a verified email.</p>
    </SetRow>
  );
}

function Owner({ facts }: { facts: Facts }) {
  if (!facts.owner)
    return (
      <SetRow label="Owner">
        <b>Anyone at this machine</b>
        <p className="dim">There is no account to manage.</p>
      </SetRow>
    );
  const name = facts.owner.name ?? 'Owner';
  return (
    <SetRow label="Owner">
      <div className="person">
        <Avatar person={{ name, kind: 'owner' }} />
        <div>
          <b>{name}</b>
          {facts.owner.email && <div className="dim">{facts.owner.email}</div>}
        </div>
      </div>
      <p className="dim">
        Tied to the provider account, not the email. The owner cannot be removed or given another role.
      </p>
    </SetRow>
  );
}

function Sessions({ facts }: { facts: Facts }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const network = facts.access === 'network';
  // This browser's session ended: sign-in on a network installation; a new local session otherwise.
  const ownEnded = async () => {
    if (!network) return client.resetQueries();
    client.removeQueries();
    await navigate('/');
  };
  const signOuts = useSignOuts(ownEnded);
  const list = useSessions().data;
  const done = network ? 'Signed out everywhere.' : 'Signed out everywhere. This browser started a new session.';
  const everywhere = (
    <button
      type="button"
      className="btn plain"
      aria-disabled={signOuts.busy}
      onClick={() => !signOuts.busy && void signOuts.everywhere(done)}
    >
      Sign out everywhere
    </button>
  );
  return (
    <SetRow label="Sessions" action={everywhere}>
      {list && <ThisBrowser list={list} network={network} signOuts={signOuts} />}
    </SetRow>
  );
}

function General({ facts }: { facts: Facts }) {
  return (
    <div className="hp-list settings">
      <Access facts={facts} />
      {facts.provider && <Provider provider={facts.provider} />}
      {facts.access !== 'network' && (
        <SetRow label="Sign-in">No sign-in on this machine: anyone at the machine is the owner.</SetRow>
      )}
      <Owner facts={facts} />
      <Screenshots facts={facts} />
      <ConnectAgent origin={facts.origin} createToken={<Link to="/installation?tab=tokens">Create a token</Link>} />
      <Sessions facts={facts} />
    </div>
  );
}

const tabs = [
  ['general', 'General'],
  ['members', 'Members'],
  ['services', 'Service accounts'],
  ['tokens', 'Tokens'],
  ['audit', 'Audit'],
] as const;

type Tab = (typeof tabs)[number][0];

/** The tab named in the address, General otherwise. */
function useTab() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = tabs.find(([key]) => key === params.get('tab'))?.[0] ?? 'general';
  const open = (next: Tab) => setParams(next === 'general' ? {} : { tab: next }, { replace: true });
  return { tab, open };
}

function MembersTab({ facts }: { facts: Facts }) {
  const owner = useAccount().data?.role === 'owner';
  if (facts.access !== 'network') return <NetworkOnly>{NOBODY_TO_LET_IN}</NetworkOnly>;
  return <Members owner={owner} provider={facts.provider?.name ?? 'the provider'} />;
}

function ServicesTab({ facts }: { facts: Facts }) {
  if (facts.access !== 'network')
    return (
      <NetworkOnly>
        A service account is a machine identity from the OpenID Connect provider that network access uses. On this
        machine, give scripts and agents a token.
      </NetworkOnly>
    );
  return <ServiceAccounts provider={facts.provider?.name ?? 'the provider'} />;
}

function Tabs({ facts }: { facts: Facts }) {
  const { tab, open } = useTab();
  return (
    <>
      <div className="ac-tabs">
        <Segment
          tray
          label="Installation"
          choices={tabs.map(([key, label]) => ({
            key,
            label,
            title: label,
            pressed: tab === key,
            onPick: () => open(key),
          }))}
        />
      </div>
      {tab === 'general' && <General facts={facts} />}
      {tab === 'members' && <MembersTab facts={facts} />}
      {tab === 'services' && <ServicesTab facts={facts} />}
      {tab === 'tokens' && <Tokens alone />}
      {tab === 'audit' && <Audit />}
    </>
  );
}

const isRefused = (error: unknown) => error instanceof ApiError && error.status === 403;

/** Someone who does not run the installation opened its address. */
function Refused() {
  return (
    <Message
      art="noaccess"
      title="No access to this installation"
      actions={
        <Link className="btn" to="/">
          Back to Home
        </Link>
      }
    >
      <p>Only the Owner and Admins manage it.</p>
    </Message>
  );
}

const whereOf = (facts: Facts) =>
  facts.access === 'network' ? new URL(facts.origin).host : 'local, this machine only';

/** The Installation page (decision 022), for the Owner and Admins: how people reach it, how agents
    connect and browser sessions; who has which role; the service accounts and access tokens; and the audit list. */
export function Installation() {
  const query = useInstallation();
  const facts = query.data;
  const signIn = signInCode(query.error);
  if (signIn)
    return (
      <Chrome docs={false}>
        <main className="page">
          <SignIn ended={signIn === 'session_ended'} />
        </main>
      </Chrome>
    );
  const where = facts && whereOf(facts);
  const refused = isRefused(query.error);
  const retry = (
    <button type="button" className="btn ghost" onClick={() => void query.refetch()}>
      Retry
    </button>
  );
  return (
    <Chrome account={facts?.access === 'network' || refused}>
      <main className="page installation">
        <div className="home-head">
          <h1>Installation</h1>
          {where && <span className="quiet">{where}</span>}
        </div>
        {facts && <Tabs facts={facts} />}
        {refused && <Refused />}
      </main>
      {query.isError && !refused && (
        <Banner tone="fail" action={retry}>
          Beetle Design is not answering
        </Banner>
      )}
    </Chrome>
  );
}
