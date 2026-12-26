export const flowPath = (project: string, flow: string) =>
  `/projects/${encodeURIComponent(project)}/design/flows/${encodeURIComponent(flow)}`;
