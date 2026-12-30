/* The audit list (decision 022, stage 3): sign-ins, tokens and access changes. A row never holds a
   secret, and a refused sign-in never holds its email: only a keyed hash in `repeatKey`, to count
   repeats. */

export type AuditKind = 'sign-in' | 'access' | 'token';

export type AuditAction =
  | 'signed_in'
  | 'signed_out'
  | 'refused'
  | 'joined'
  | 'member_added'
  | 'organisation_created'
  | 'organisation_renamed'
  | 'organisation_deleted'
  | 'project_moved'
  | 'project_renamed'
  | 'project_text_changed'
  | 'session_ended'
  // Only rows from before organisations have these three.
  | 'invited'
  | 'rule_added'
  | 'rule_removed'
  | 'role_changed'
  | 'member_removed'
  | 'person_removed'
  | 'member_blocked'
  | 'member_allowed'
  | 'project_removed'
  | 'direction_removed'
  | 'comment_deleted'
  | 'token_created'
  | 'token_revoked'
  | 'token_expired'
  | 'token_first_use'
  | 'token_refused'
  | 'service_account_created'
  | 'service_account_changed'
  | 'service_account_disabled'
  | 'service_account_deleted'
  | 'machine_refused'
  | 'client_registered'
  | 'consent_given'
  | 'consent_refused'
  | 'token_issued'
  | 'screenshots_setting_changed'
  | 'screenshots_cleared';

export interface AuditEvent {
  id: string;
  at: string;
  kind: AuditKind;
  action: AuditAction;
  /** Who did it; null for a sign-in that was refused. */
  actor: string | null;
  target: string | null;
  project: string | null;
  address: string | null;
  outcome: 'ok' | 'refused';
  detail: string | null;
  /** Rows with the same key within a day are one row, counted. */
  repeatKey: string | null;
  count: number;
  /** A revocation's token owner, so they see it among their own rows; null for the Owner's. */
  owner?: string | null;
}

export interface AuditQuery {
  /** Rows older than this are past retention or outside the asked window. */
  since: string;
  actor?: string;
  kind?: AuditKind;
  project?: string;
  /** A person who does not run the installation: their own sign-ins, the tokens they made or
      revoked, what their tokens did, and others' revocations of their tokens. */
  own?: string;
  /** The last row of the previous page. */
  before?: { at: string; id: string };
  limit: number;
}

/** How long repeats are counted in one row. */
export const repeatWindowMs = 24 * 3_600_000;
