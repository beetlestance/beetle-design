/* Path parameters shared by the routes that name a project and a revision. */
export const projectIdPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
export const revisionIdPattern = /^(latest|[0-9a-f]{32})$/;
