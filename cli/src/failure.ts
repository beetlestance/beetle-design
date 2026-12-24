/* A failure the person can act on: its sentence is printed without a stack. Exit codes: 1 the
   installation refused or could not be reached, 2 the command was written wrongly, 3 a sign-in is needed. */
export class Failure extends Error {
  constructor(
    message: string,
    readonly exit: 1 | 2 | 3 = 1,
    /** The installation's own answer, printed whole. */
    readonly answer?: unknown,
  ) {
    super(message);
  }
}

export const wrong = (message: string) => new Failure(message, 2);
