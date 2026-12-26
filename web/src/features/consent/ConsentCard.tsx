/* What an app asks for, and the answer (docs/design/reference/access-consent-*): its own name,
   marked unverified, where it returns to, the permissions within the person's role and how long
   it lasts. */
import { useState } from 'react';
import { plainTip } from '../../components/HoverLabel.js';
import { PanesMark } from '../../components/PanesMark.js';
import { problemOf } from '../installation/member-data.js';
import { permissions, type Permission } from '../tokens/data.js';
import { answer, type Consent } from './data.js';

const registeredDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const justNowMs = 10 * 60_000;

const roleWords: Record<Consent['role'], string> = {
  owner: 'the Owner',
  admin: 'an Admin',
  reviewer: 'a Reviewer',
  viewer: 'a Viewer',
};

const loopbackHosts = new Set(['127.0.0.1', '[::1]', 'localhost']);

/** The host the token goes to when the app is not on this computer. */
function remoteHost(redirectUri: string): string | undefined {
  const url = new URL(redirectUri);
  return url.protocol === 'http:' && loopbackHosts.has(url.hostname) ? undefined : url.host;
}

/** A sign-in that returns to a website: anyone may register one, so say where the token goes. */
function Destination({ host }: { host: string }) {
  return (
    <p className="consent-warning" role="note">
      This app will receive a token for your account at <b>{host}</b>. Approve only if you started this and trust that
      site.
    </p>
  );
}

/** The strongest thing ticked, for the heading. */
function verb(chosen: ReadonlySet<Permission>): string {
  if (chosen.has('edit_designs')) return 'edit designs';
  if (chosen.has('upload')) return 'upload bundles';
  return chosen.has('comment') ? 'review designs' : 'read designs';
}

interface ChoicesProps {
  consent: Consent;
  chosen: ReadonlySet<Permission>;
  onChosen: (chosen: ReadonlySet<Permission>) => void;
}

function Choices({ consent, chosen, onChosen }: ChoicesProps) {
  const may = new Set(consent.permissions);
  const toggle = (value: Permission) => {
    const next = new Set(chosen);
    if (!next.delete(value)) next.add(value);
    onChosen(next);
  };
  return (
    <fieldset className="consent-choices">
      <legend className="sr-only">What it may do</legend>
      {permissions.map(({ value, name, help }) => {
        const off = value === 'read' || !may.has(value);
        const why = may.has(value) ? undefined : `Not available: you are ${roleWords[consent.role]}`;
        return (
          <label key={value} className={`ac-check${off ? ' is-off' : ''}`} {...(why ? plainTip(why) : {})}>
            <input type="checkbox" checked={chosen.has(value)} disabled={off} onChange={() => toggle(value)} />
            <span>
              {name}
              <span className="dim">{help}</span>
              {why && <span className="sr-only">{why}</span>}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

function Facts({ consent }: { consent: Consent }) {
  const registered = new Date(consent.client.registeredAt);
  const when = Date.now() - registered.getTime() < justNowMs ? 'just now' : `on ${registeredDay.format(registered)}`;
  return (
    <dl className="consent-facts">
      <dt>Returns to</dt>
      <dd>
        <code>{consent.redirectUri}</code>
      </dd>
      <dt>Registered</dt>
      <dd>{when}, by the app itself; its name is not verified</dd>
      <dt>Projects</dt>
      <dd>All {consent.projects} you can see</dd>
      <dt>Lasts</dt>
      <dd>{consent.days} days, or until you revoke the token in Tokens</dd>
    </dl>
  );
}

interface CardProps {
  request: string;
  consent: Consent;
  person: string;
}

export function ConsentCard({ request, consent, person }: CardProps) {
  const readOnly = consent.permissions.length === 1;
  const host = remoteHost(consent.redirectUri);
  const [chosen, setChosen] = useState<ReadonlySet<Permission>>(
    // For a website only read; otherwise all but upload, which no MCP tool does.
    () => new Set(consent.permissions.filter((permission) => (host ? permission === 'read' : permission !== 'upload'))),
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const send = async (decision: 'approve' | 'deny') => {
    setBusy(true);
    setProblem('');
    try {
      const body = decision === 'approve' ? { decision, permissions: [...chosen] } : { decision };
      window.location.assign(await answer(request, body));
    } catch (error) {
      setProblem(problemOf(error));
      setBusy(false);
    }
  };
  const { name } = consent.client;
  return (
    <section className="msg consent" aria-labelledby="consent-title">
      <PanesMark size={44} />
      <h1 id="consent-title">
        {name} wants to {verb(chosen)} as you
      </h1>
      <p className="lead">
        Signed in as <b>{person}</b> on {window.location.host}. What it does is shown as “{name} · MCP · {person}”.
      </p>
      {host && <Destination host={host} />}
      <Choices consent={consent} chosen={chosen} onChosen={setChosen} />
      <Facts consent={consent} />
      {problem && (
        <p className="up-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="consent-answer">
        <button type="button" className="btn ghost" disabled={busy} onClick={() => void send('deny')}>
          Deny
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => void send('approve')}>
          {readOnly ? 'Approve read only' : 'Approve'}
        </button>
      </div>
      <p className="quiet">
        Approve only if you just started this sign-in yourself. It creates a token that{' '}
        {readOnly ? 'can only read' : 'acts as you, within your role'}.
      </p>
    </section>
  );
}
