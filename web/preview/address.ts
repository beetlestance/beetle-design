/* What the preview shows, as its address says it: `#screen=inbox&state=menu-open&skin=dark&vp=phone&profile=ideal`,
   and `bare=1` for the page alone. */
import { mergeContent } from '@beetle-design/contracts/folders';
import type { PreviewData } from '@beetle-design/contracts/preview';
import type { LoadPayload } from '../frame/protocol.js';

/** What the address asks for, the first of a list where it does not say or names nothing here. */
export function readAddress(data: PreviewData, hash: string) {
  const asked = new URLSearchParams(hash.replace(/^#/, ''));
  const unknown: string[] = [];
  const one = <T extends { id: string }>(key: string, list: readonly T[]): T => {
    const id = asked.get(key);
    const found = list.find((x) => x.id === id);
    if (id !== null && !found) unknown.push(`${key}=${id}`);
    return found ?? (list[0] as T);
  };
  const screen = one('screen', data.screens);
  return {
    screen,
    state: one('state', screen.states),
    skin: one('skin', data.skins),
    vp: one('vp', data.viewports),
    profile: one(
      'profile',
      data.profiles.filter((p) => screen.profiles.includes(p.id)),
    ),
    bare: asked.get('bare') === '1',
    /** What it asks for and this handoff does not have. */
    unknown,
  };
}

export type Shown = ReturnType<typeof readAddress>;

export function addressOf(shown: Shown, change: Record<string, string> = {}): string {
  const { screen, state, skin, vp, profile } = shown;
  const at = { screen: screen.id, state: state.id, skin: skin.id, vp: vp.id, profile: profile.id, ...change };
  return `#${new URLSearchParams(at).toString()}`;
}

/** A state's address, keeping the content when that screen is designed with it. */
export function stateAddress(shown: Shown, screen: PreviewData['screens'][number], state: string): string {
  const kept = screen.profiles.includes(shown.profile.id) ? shown.profile.id : (screen.profiles[0] ?? '');
  return addressOf(shown, { screen: screen.id, state, profile: kept });
}

/** The markup and content of a state: its own page's in a folder, else the screen's and the profile's. */
function pageOf(data: PreviewData, screen: string, state: string, profile: string) {
  const page = data.pages?.[screen]?.[state];
  if (!page) return { html: data.html[screen] ?? '', fixture: data.fixtures[profile] ?? {} };
  return {
    html: data.markup?.[page.html] ?? '',
    fixture: mergeContent((page.content[profile] ?? []).map((name) => data.layers?.[name])),
  };
}

export function payloadOf(data: PreviewData, { screen, state, skin, profile }: Shown, key: number): LoadPayload {
  const { html, fixture } = pageOf(data, screen.id, state.id, profile.id);
  return {
    key,
    skin: skin.id,
    tokens: data.tokens,
    css: data.css,
    schema: data.schema,
    components: data.components,
    screen: html,
    screenPath: `screens/${screen.id}.html`,
    fixture,
    open: state.open,
    state: state.id,
    run: true,
    opens: screen.states.flatMap((s) => (s.open === null ? [] : [s.open])),
  };
}
