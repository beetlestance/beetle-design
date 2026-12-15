import type { DatabaseSync } from 'node:sqlite';

export function sqliteOidcOwner(db: DatabaseSync) {
  const claim = db.prepare(
    'INSERT INTO oidc_owner (singleton, issuer, subject) VALUES (1, ?, ?) ON CONFLICT (singleton) DO NOTHING',
  );
  const matches = db.prepare('SELECT 1 FROM oidc_owner WHERE singleton = 1 AND issuer = ? AND subject = ?');
  return (issuer: string, subject: string, eligible: boolean): boolean => {
    // The singleton constraint makes two concurrent first sign-ins pick only one owner.
    if (eligible) claim.run(issuer, subject);
    return matches.get(issuer, subject) !== undefined;
  };
}
