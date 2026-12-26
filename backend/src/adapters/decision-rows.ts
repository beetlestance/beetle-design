/* How a decision is keyed in `design_decisions`, whose key is (project_id, screen): a whole screen's
   under the screen id, one state's under `screen/state`. Ids have no slash. */
export const decisionKey = ({ screen, state }: { screen: string; state?: string | undefined }): string =>
  state === undefined ? screen : `${screen}/${state}`;
