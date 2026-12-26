/* The approvals of components and Stylesheet pages, beside those of states (SQLite's step 24). */
export const partsStep = `CREATE TABLE design_part_approvals (
  project_id text COLLATE "C" NOT NULL REFERENCES projects(id),
  part text COLLATE "C" NOT NULL,
  body text COLLATE "C" NOT NULL,
  PRIMARY KEY (project_id, part)
);`;
