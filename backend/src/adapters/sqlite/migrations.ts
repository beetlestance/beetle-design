/* Numbered forward migrations. A released step is never edited; a new step is appended.
   `PRAGMA user_version` records the last step applied. */
export const migrations: readonly string[] = [
  `CREATE TABLE projects (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
     created_at TEXT NOT NULL
   ) STRICT;`,
];

export const schemaVersion = migrations.length;
