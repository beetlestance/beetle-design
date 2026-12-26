/* Schema 14, SQLite's 23: the results kept for a design (ports/result-store.ts). */
const t = 'text COLLATE "C"';

export const resultsStep = `CREATE TABLE design_results (
     project_id ${t} NOT NULL REFERENCES projects(id),
     name ${t} NOT NULL,
     browser ${t} NOT NULL,
     body ${t} NOT NULL,
     bytes bigint NOT NULL,
     used_at ${t} NOT NULL,
     PRIMARY KEY (project_id, name)
   );
   CREATE INDEX design_results_by_use ON design_results(project_id, used_at);`;
