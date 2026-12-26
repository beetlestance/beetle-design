/* What a comment is on, when it is not on a screen: a component, or a page of the Stylesheet. The
   installation and the viewer read it from here. */

/** The pages whose comments name a token or a motion. Icons and Artwork take comments on their
    component instead. */
export type StylePage = 'colours' | 'type' | 'spacing' | 'radius' | 'shadow' | 'motion';

/** The page a token is on, by the first word of its name. */
const GROUPS: Record<string, StylePage> = {
  color: 'colours',
  font: 'type',
  text: 'type',
  type: 'type',
  space: 'spacing',
  spacing: 'spacing',
  radius: 'radius',
  shadow: 'shadow',
  motion: 'motion',
};

export function stylePageOf(token: string): StylePage | undefined {
  const group = token.split('.')[0] ?? '';
  return Object.hasOwn(GROUPS, group) ? GROUPS[group] : undefined;
}

/** Whether a comment is on a screen: not on a component, nor on the Stylesheet. */
export const onAScreen = (comment: { component?: string | undefined; style?: object | undefined }): boolean =>
  comment.component === undefined && comment.style === undefined;
