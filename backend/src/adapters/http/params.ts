/* Path parameters shared by the routes that name a project and a revision. */

/** A project id a push or an import may name (the upload request schema's pattern). */
export const projectIdPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
/** A project id a read, review or removal route accepts: a pushed id, or one of the
    installation's own, which start with `_` (the shipped sample, `_sample`) so no push can name them. */
export const projectPathPattern = /^_?[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
export const revisionIdPattern = /^(latest|[0-9a-f]{32})$/;

/** A direction of a design. */
export const directionPattern = /^[0-9a-f]{32}$/;
