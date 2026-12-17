/* Who a verified ID token lets in: the owner's email claims the installation whatever its case. */
import { describe, expect, it } from 'vitest';
import { admission, type AdmissionRules } from '../src/adapters/http/session/admission.js';
import type { Identity } from '../src/adapters/http/session/oidc-client.js';

function unowned(ownerEmail: string): AdmissionRules & { claims: string[] } {
  const claims: string[] = [];
  return {
    ownerEmail,
    claims,
    owns: (issuer, subject, eligible) => {
      if (eligible) claims.push(`${issuer} ${subject}`);
      return Promise.resolve(eligible);
    },
    owned: () => Promise.resolve(claims.length > 0),
    entries: () => Promise.resolve([]),
  };
}

const token = (email: string, verified = true) =>
  ({ iss: 'https://id.example.com/', sub: 'owner-sub', email, email_verified: verified }) as Identity;

describe('the first sign-in', () => {
  it('claims the installation when the verified email matches in another case', async () => {
    const rules = unowned('Owner@Example.com');
    expect(await admission(token('owner@example.COM'), rules)).toEqual({ role: 'owner' });
    expect(rules.claims).toEqual(['https://id.example.com/ owner-sub']);
  });

  it('does not claim it for an unverified or different email', async () => {
    const rules = unowned('owner@example.com');
    expect(await admission(token('OWNER@example.com', false), rules)).toEqual({ refused: 'email_unverified' });
    expect(await admission(token('someone@example.com'), rules)).toEqual({ refused: 'not_allowed' });
    expect(rules.claims).toEqual([]);
  });
});
