/** Whether `If-None-Match` names the tag; a proxy that compresses marks a tag `W/`. */
export const holds = (header: string | undefined, tag: string) =>
  header?.split(',').some((one) => one.trim().replace(/^W\//, '') === tag) === true;
