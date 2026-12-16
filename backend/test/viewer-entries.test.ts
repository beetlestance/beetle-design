/* Who an allow-list entry admits (decision 022, stage 2): exact emails and exact domains, folded to
   ASCII lower case with domains as IDNA A-labels; never a subdomain, never a wildcard. */
import { admits, entryMatches, normaliseEmail, parseEntry, sameEmail } from '../src/domain/viewer-entries.js';

const domain = { kind: 'domain', value: 'example.com' } as const;
const email = { kind: 'email', value: 'lena@example.org' } as const;

describe('parsing an entry', () => {
  it('reads an email or @domain, trimmed and in lower case', () => {
    expect(parseEntry('  Lena@Example.ORG ')).toEqual({ ok: true, kind: 'email', value: 'lena@example.org' });
    expect(parseEntry('@Example.COM')).toEqual({ ok: true, kind: 'domain', value: 'example.com' });
    expect(parseEntry('@eu.example.com')).toEqual({ ok: true, kind: 'domain', value: 'eu.example.com' });
  });

  it('stores an internationalised domain as A-labels', () => {
    expect(parseEntry('@Bücher.example')).toEqual({ ok: true, kind: 'domain', value: 'xn--bcher-kva.example' });
    expect(parseEntry('ana@bücher.example')).toEqual({ ok: true, kind: 'email', value: 'ana@xn--bcher-kva.example' });
  });

  it('refuses wildcards on their own', () => {
    for (const raw of ['@*.example.com', '*@example.com', '@example.*', '*'])
      expect(parseEntry(raw)).toEqual({ ok: false, reason: 'wildcard' });
  });

  it('refuses what is not an email or @domain', () => {
    const bad = [
      '',
      '   ',
      'example.com',
      '@',
      '@localhost',
      '@example',
      '@-example.com',
      '@example.com.',
      '@exa mple.com',
      '@example.com/path',
      '@user@example.com',
      '@example.com:443',
      '@192.168.0.1',
      'lena@',
      '@lena',
      'le na@example.org',
      'lena@example',
      `${'a'.repeat(65)}@example.org`,
      `a@${'b'.repeat(250)}.org`,
    ];
    for (const raw of bad) expect(parseEntry(raw), raw).toEqual({ ok: false, reason: 'format' });
  });
});

describe('matching a verified email', () => {
  it('matches a domain exactly, never a subdomain or a longer name', () => {
    expect(entryMatches(domain, 'a@example.com')).toBe(true);
    expect(entryMatches(domain, 'A@Example.COM')).toBe(true);
    expect(entryMatches(domain, ' a@example.com ')).toBe(true);
    expect(entryMatches(domain, 'a@eu.example.com')).toBe(false);
    expect(entryMatches(domain, 'a@example.community')).toBe(false);
    expect(entryMatches(domain, 'a@notexample.com')).toBe(false);
    expect(entryMatches(domain, 'a@example.com.evil.test')).toBe(false);
  });

  it('reads the domain after the last @, and refuses an email with another @', () => {
    expect(entryMatches({ kind: 'domain', value: 'evil.test' }, 'a@example.com@evil.test')).toBe(false);
    expect(entryMatches(domain, 'a@example.com@evil.test')).toBe(false);
    expect(entryMatches(domain, '"x@evil.test"@example.com')).toBe(false);
  });

  it('matches an email exactly, folding only ASCII case', () => {
    expect(entryMatches(email, 'lena@example.org')).toBe(true);
    expect(entryMatches(email, 'LENA@EXAMPLE.ORG')).toBe(true);
    expect(entryMatches(email, 'lena+design@example.org')).toBe(false);
    expect(entryMatches(email, 'l.ena@example.org')).toBe(false);
    expect(entryMatches(email, 'lena@eu.example.org')).toBe(false);
    expect(entryMatches({ kind: 'email', value: 'émile@example.org' }, 'Émile@example.org')).toBe(false);
  });

  it('matches internationalised domains by their A-labels', () => {
    const idn = { kind: 'domain', value: 'xn--bcher-kva.example' } as const;
    expect(entryMatches(idn, 'ana@BÜCHER.example')).toBe(true);
    expect(entryMatches(idn, 'ana@xn--bcher-kva.example')).toBe(true);
  });

  it('never matches something that is not an email', () => {
    for (const raw of ['', 'example.com', '@example.com', 'a@', 'a b@example.com'])
      expect(entryMatches(domain, raw)).toBe(false);
    expect(normaliseEmail('a@example.com\n')).toBe('a@example.com');
    expect(normaliseEmail('a\u0000b@example.com')).toBeUndefined();
  });

  it('admits when any entry matches, and compares emails as entries do', () => {
    expect(admits([email, domain], 'tom@example.com')).toBe(true);
    expect(admits([email, domain], 'tom@example.org')).toBe(false);
    expect(admits([], 'tom@example.com')).toBe(false);
    expect(sameEmail('Owner@Example.test', 'owner@example.test')).toBe(true);
    expect(sameEmail(null, 'owner@example.test')).toBe(false);
    expect(sameEmail(undefined, undefined)).toBe(false);
  });
});
