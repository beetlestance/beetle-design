/* The Audit tab (decision 022, stage 3): sign-ins, token and service account use and access changes, newest first,
   filtered. */
import { useState } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { checkAuditResponse, type AuditResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import { Icon } from '../../components/Icon.js';
import { useProjects } from '../home/useProjects.js';
import { problemOf, when } from './member-data.js';
import { Message } from '../../components/Message.js';

type Event = AuditResponse['events'][number];

interface Filters {
  kind: '' | Event['kind'];
  actor: string;
  project: string;
  /** '1', '7' or the retention. */
  days: string;
}

const everything: Filters = { kind: '', actor: '', project: '', days: '7' };

const actions: Record<Event['action'], string> = {
  signed_in: 'Signed in',
  signed_out: 'Signed out',
  refused: 'Refused',
  session_ended: 'Signed out by a change',
  joined: 'Signed in for the first time',
  member_added: 'Gave access',
  organisation_created: 'Created an organisation',
  organisation_renamed: 'Renamed an organisation',
  organisation_deleted: 'Deleted an organisation',
  project_moved: 'Moved a project',
  invited: 'Invited',
  rule_added: 'Added a domain',
  rule_removed: 'Removed a rule',
  role_changed: 'Changed a role',
  member_removed: 'Removed a member',
  member_blocked: 'Blocked a member',
  member_allowed: 'Allowed again',
  project_removed: 'Removed a project',
  direction_removed: 'Removed a direction',
  comment_deleted: 'Deleted a comment',
  token_created: 'Created a token',
  token_revoked: 'Revoked tokens',
  token_expired: 'Token expired',
  token_first_use: 'First use of the day',
  token_refused: 'Refused',
  service_account_created: 'Registered a machine',
  service_account_changed: 'Changed a machine',
  service_account_disabled: 'Disabled a machine',
  service_account_deleted: 'Deleted a machine',
  machine_refused: 'Refused',
  client_registered: 'Registered an app',
  consent_given: 'Approved an app',
  consent_refused: 'Denied an app',
  token_issued: 'Signed in an app',
  screenshots_setting_changed: 'Changed which screenshots are kept',
  screenshots_cleared: 'Cleared old screenshots',
};

const kindNames: Record<Event['kind'], string> = { 'sign-in': 'Sign-in', token: 'Token', access: 'Access' };

function useAudit(filters: Filters) {
  return useInfiniteQuery({
    queryKey: ['audit', filters],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ''));
      if (pageParam) query.set('cursor', pageParam);
      return getJson(`/audit?${query.toString()}`, checkAuditResponse);
    },
    initialPageParam: '',
    // The retention, and so the last option, stays known while a filter loads.
    placeholderData: keepPreviousData,
    getNextPageParam: (page) => page.next ?? undefined,
  });
}

interface SelectProps {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}

function Select({ label, value, options, onChange }: SelectProps) {
  return (
    <label className="ac-select">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([option, name]) => (
          <option key={option} value={option}>
            {name}
          </option>
        ))}
      </select>
      <Icon name="down" />
    </label>
  );
}

interface FiltersProps {
  filters: Filters;
  page: AuditResponse | undefined;
  onChange: (change: Partial<Filters>) => void;
  onClear: () => void;
}

const isFiltered = (filters: Filters) =>
  Object.entries(filters).some(([key, value]) => value !== everything[key as keyof Filters]);

function FilterBar({ filters, page, onChange, onClear }: FiltersProps) {
  const projects = useProjects().data?.projects ?? [];
  const kinds = [
    ['', 'All'],
    ['sign-in', 'Sign-ins'],
    ['token', 'Tokens'],
    ['access', 'Access'],
  ] as const;
  return (
    <div className="ac-sub">
      <div className="seg tray" role="group" aria-label="Kind">
        {kinds.map(([kind, name]) => (
          <button key={kind} type="button" aria-pressed={filters.kind === kind} onClick={() => onChange({ kind })}>
            {name}
          </button>
        ))}
      </div>
      <Select
        label="Actor"
        value={filters.actor}
        options={[['', 'Anyone'], ...(page?.actors.map((a): [string, string] => [a.id, a.name]) ?? [])]}
        onChange={(actor) => onChange({ actor })}
      />
      <Select
        label="Project"
        value={filters.project}
        options={[['', 'Any'], ...projects.map((p): [string, string] => [p.id, p.name])]}
        onChange={(project) => onChange({ project })}
      />
      <Select
        label="When"
        value={filters.days}
        options={[
          ['1', 'Last 24 hours'],
          ['7', 'Last 7 days'],
          [String(page?.days ?? 180), `Last ${page?.days ?? 180} days`],
        ]}
        onChange={(days) => onChange({ days })}
      />
      {isFiltered(filters) && (
        <button type="button" className="btn plain ac-clear" onClick={onClear}>
          Clear filters
        </button>
      )}
    </div>
  );
}

function Row({ event }: { event: Event }) {
  const details = [event.detail, event.count > 1 ? `${event.count} times` : null, event.address];
  return (
    <li className="ac-row ac-audit">
      <time className="dim" dateTime={event.at}>
        {when(event.at)}
      </time>
      <b>{event.who}</b>
      <span className="dim">{kindNames[event.kind]}</span>
      <span>
        <span className={`ac-dot${event.outcome === 'ok' ? '' : ' is-fail'}`} aria-hidden="true" />
        {actions[event.action]}
      </span>
      <span className="dim">{details.filter(Boolean).join(' · ')}</span>
    </li>
  );
}

/** How long events are kept, and what is never in them. */
const keptFor = (days: number | undefined) =>
  `${days ? `Kept ${days} days. ` : ''}Secrets and refused emails are never shown. Owner and Admins only.`;

function NoEvents({ kept, onClear }: { kept: string; onClear: (() => void) | undefined }) {
  return (
    <Message
      art="nomatch"
      title="Nothing for these filters"
      actions={
        onClear && (
          <button type="button" className="btn ghost" onClick={onClear}>
            Clear filters
          </button>
        )
      }
    >
      <p>No event in this time matches.</p>
      <p>{kept}</p>
    </Message>
  );
}

function Events({ events }: { events: readonly Event[] }) {
  return (
    <ul className="hp-list" aria-label="Audit">
      <li className="ac-row ac-audit ac-th" aria-hidden="true">
        <span>When</span>
        <span>Who</span>
        <span>Kind</span>
        <span>What</span>
        <span>Details</span>
      </li>
      {events.map((event) => (
        <Row key={event.id} event={event} />
      ))}
    </ul>
  );
}

/** The events read so far, and whether there is none. */
function useEvents(filters: Filters) {
  const query = useAudit(filters);
  const events = query.data?.pages.flatMap((page) => page.events) ?? [];
  const empty = query.data !== undefined && events.length === 0;
  return { query, events, page: query.data?.pages[0], empty };
}

const Kept = ({ days }: { days: number | undefined }) => <p className="dim ac-help">{keptFor(days)}</p>;

export function Audit() {
  const [filters, setFilters] = useState(everything);
  const { query, events, page, empty } = useEvents(filters);
  const clear = () => {
    // The button goes with the filters: focus moves to the first of them.
    document.querySelector<HTMLElement>('.ac-sub .seg button')?.focus();
    setFilters(everything);
  };
  return (
    <>
      <FilterBar
        filters={filters}
        page={page}
        onChange={(change) => setFilters({ ...filters, ...change })}
        onClear={clear}
      />
      {query.isError && (
        <p className="up-problem" role="alert">
          {problemOf(query.error)}
        </p>
      )}
      {empty ? (
        <NoEvents kept={keptFor(page?.days)} onClear={isFiltered(filters) ? clear : undefined} />
      ) : (
        <Events events={events} />
      )}
      {query.hasNextPage && (
        <button type="button" className="btn ghost" onClick={() => void query.fetchNextPage()}>
          Load more
        </button>
      )}
      {!empty && <Kept days={page?.days} />}
    </>
  );
}
