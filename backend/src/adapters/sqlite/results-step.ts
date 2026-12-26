/* Schema 23: the results kept for a design (ports/result-store.ts). */
export const resultsStep = `CREATE TABLE design_results (
     project_id TEXT NOT NULL REFERENCES projects(id),
     name TEXT NOT NULL,
     browser TEXT NOT NULL,
     body TEXT NOT NULL,
     bytes INTEGER NOT NULL,
     used_at TEXT NOT NULL,
     PRIMARY KEY (project_id, name)
   ) STRICT;
   CREATE INDEX design_results_by_use ON design_results(project_id, used_at);`;
