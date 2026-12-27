/* Schema 25: what comparing an approved screenshot with a newer one found, by the two files'
   hashes (ports/verdict-store.ts). */
export const verdictsStep = `CREATE TABLE shot_verdicts (
     before_sha256 TEXT NOT NULL,
     after_sha256 TEXT NOT NULL,
     verdict TEXT NOT NULL CHECK (verdict IN ('same', 'differs', 'unreadable')),
     compared_at TEXT NOT NULL,
     PRIMARY KEY (before_sha256, after_sha256)
   ) STRICT, WITHOUT ROWID;`;
