/** A project is one product under review; each pushed bundle becomes one of its revisions. */
export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: string;
}
