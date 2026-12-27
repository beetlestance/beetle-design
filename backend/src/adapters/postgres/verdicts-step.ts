/* What comparing two screenshots found (SQLite's step 25, adapters/sqlite/verdicts-step.ts). */
export const verdictsStep = `CREATE TABLE shot_verdicts (
  before_sha256 text COLLATE "C" NOT NULL,
  after_sha256 text COLLATE "C" NOT NULL,
  verdict text COLLATE "C" NOT NULL CHECK (verdict IN ('same', 'differs', 'unreadable')),
  compared_at text COLLATE "C" NOT NULL,
  PRIMARY KEY (before_sha256, after_sha256)
);`;
