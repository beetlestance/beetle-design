import { useId, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar.js';
import { Banner } from '../../components/Banner.js';
import { Chrome } from '../../components/Chrome.js';
import { Segment } from '../../components/Segment.js';
import { SignIn } from '../../components/SignIn.js';
import { ApiError } from '../../app/api.js';
import { signInCode, useAccount } from '../../app/account.js';
import { Tokens } from '../tokens/Tokens.js';
import { useInstallation, useSessions, useSignOuts, type Installation as Facts } from './data.js';
import { LocalSessions, NetworkSessions } from './Sessions.js';
import { Audit } from './Audit.js';
import { Members } from './Members.js';
import { ServiceAccounts } from './ServiceAccounts.js';

function Row({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) {
  const id = useId();
  return (
    <section className="set-row" aria-labelledby={id}>
      <h2 id={id} className="set-label">
        {label}
      </h2>
      <div className="set-body">{children}</div>
      <div className="set-act">{action}</div>
    </section>
  );
}

function Access({ facts }: { facts: Facts }) {
  if (facts.access === 'network')
    return (
      <Row label="Access">
        <b>Network</b> · <code>{facts.origin}</code>
        <p className="dim">
          Set in <code>.env</code>. Change it there and restart Beetle Design.
        </p>
      </Row>
    );
  return (
    <Row label="Access">
      <b>Local</b> · this machine only, <code>{facts.origin}</code>
      <p className="dim">
        No sign-in on this machine: anyone at the machine is the owner. Comments and decisions are signed <b>Owner</b>.
      </p>
      <p className="dim">
        To open Beetle Design from other machines, set <code>BEETLE_DESIGN_ACCESS=network</code> and an OpenID Connect
        provider in <code>.env</code>.
      </p>
    </Row>
  );
}

function Provider({ provider }: { provider: NonNullable<Facts['provider']> }) {
  return (
    <Row label="Sign-in provider">
      <b>{provider.host}</b>
      <p className="dim">
        <code>{provider.issuer}</code> · client <code>{provider.clientId}</code>
      </p>
      <p className="dim">
        Nobody has a password here. Everyone in Members signs in with it; each needs a verified email.
      </p>
    </Row>
  );
}

function Owner({ facts }: { facts: Facts }) {
  if (!facts.owner)
    return (
      <Row label="Owner">
        <b>Anyone at this machine</b>
        <p className="dim">There is no account to manage.</p>
      </Row>
    );
  const name = facts.owner.name ?? 'Owner';
  return (
    <Row label="Owner">
      <div className="person">
        <Avatar person={{ name, kind: 'owner' }} />
        <div>
          <b>{name}</b>
          {facts.owner.email && <div className="dim">{facts.owner.email}</div>}
        </div>
      </div>
      <p className="dim">
        Tied to the provider account, not the email. Changing <code>BEETLE_DESIGN_OIDC_OWNER_EMAIL</code> later does not
        move ownership. The owner cannot be removed or given another role.
      </p>
    </Row>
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
    <Row label="Sessions" action={everywhere}>
      {list &&
        (network ? (
          <NetworkSessions list={list} signOuts={signOuts} />
        ) : (
          <LocalSessions list={list} signOuts={signOuts} />
        ))}
    </Row>
  );
}

function General({ facts }: { facts: Facts }) {
  return (
    <div className="hp-list settings">
      <Access facts={facts} />
      {facts.provider && <Provider provider={facts.provider} />}
      <Owner facts={facts} />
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
  if (facts.access !== 'network')
    return (
      <div className="hp-list settings">
        <Row label="Members">
          <b>Network only</b>
          <p className="dim">
            On a local installation only this machine opens Beetle Design, so there is nobody to let in. People sign in
            with the OpenID Connect provider that network access uses.
          </p>
        </Row>
      </div>
    );
  return <Members owner={owner} provider={facts.provider?.host ?? 'the provider'} />;
}

function ServicesTab({ facts }: { facts: Facts }) {
  if (facts.access !== 'network')
    return (
      <div className="hp-list settings">
        <Row label="Service accounts">
          <b>Network only</b>
          <p className="dim">
            A service account is a machine identity from the OpenID Connect provider that network access uses. On this
            machine, give scripts and agents a token.
          </p>
        </Row>
      </div>
    );
  return <ServiceAccounts />;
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
      {tab === 'tokens' && <Tokens />}
      {tab === 'audit' && <Audit />}
    </>
  );
}

/** Why the page could not be read: the installation's own refusal (only the owner may), else unreachable. */
const failureOf = (error: unknown) =>
  error instanceof ApiError && error.status === 403 ? error.message : 'Beetle Design is not answering';

/** The Installation page (decision 022), for the Owner and Admins: how people reach it and browser
    sessions; who has which role; the service accounts and access tokens; and the audit list. */
export function Installation() {
  const query = useInstallation();
  const facts = query.data;
  const signIn = signInCode(query.error);
  if (signIn)
    return (
      <Chrome>
        <main className="page">
          <SignIn ended={signIn === 'session_ended'} />
        </main>
      </Chrome>
    );
  const where = facts && (facts.access === 'network' ? new URL(facts.origin).host : 'local, this machine only');
  const retry = (
    <button type="button" className="btn ghost" onClick={() => void query.refetch()}>
      Retry
    </button>
  );
  return (
    <Chrome account={facts?.access === 'network'}>
      <main className="page installation">
        <div className="home-head">
          <h1>Installation</h1>
          {where && <span className="quiet">{where}</span>}
        </div>
        {facts && <Tabs facts={facts} />}
      </main>
      {query.isError && (
        <Banner tone="fail" action={retry}>
          {failureOf(query.error)}
        </Banner>
      )}
    </Chrome>
  );
}
