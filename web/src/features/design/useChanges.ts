/* What differs between an earlier version and the one on view, the change chosen (`sel` in the link)
   and how to choose another. */
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { anchorKey, type Anchor } from '../../../frame/protocol.js';
import { changeItems, concerns, screenOf, stateOf, type ChangeItem } from './changes.js';
import { useDesignFiles } from './data.js';
import { stateName, type Design, type ScreenDef } from './model.js';
import { lineName } from './partName.js';
import { useDesignChanges } from './reviewData.js';
import { useLooks, type Looks } from './useLooks.js';
import { carried, lookOf, screenPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

/** The earlier version and what differs from it. */
function useCompared(workspace: ReadyWorkspace, against: string, profile: string) {
  const { project, design } = workspace;
  const files = useDesignFiles(project, against);
  const parsed = files.data?.version.id === against ? files.data.parsed : undefined;
  const before = parsed?.ok ? parsed.design : undefined;
  const answer = useDesignChanges(project, design.versionId, against);
  const items = useMemo(
    () => (before && answer.data ? changeItems(answer.data, before, design, profile) : undefined),
    [before, answer.data, design, profile],
  );
  return { before, items, failed: files.isError || answer.isError || parsed?.ok === false };
}

/** Which of the files' changes are listed: those of the screen on view, or all once asked for. */
function useListed(files: ChangeItem[] | undefined, concerned: (item: ChangeItem) => boolean) {
  const [all, setAll] = useState(false);
  const here = (files ?? []).flatMap((item, i) => (concerned(item) ? [i] : []));
  const elsewhere = (files?.length ?? 0) - here.length;
  const listed = all && files ? files.map((_, i) => i) : here;
  return { listed, here: here.length, elsewhere, all, toggle: () => setAll(!all) };
}

/** The line `j` or `k` goes to: through what looks different, then the files, as the panel has
    them. */
function stepped(by: 1 | -1, at: { sel: string; index: number; different: number[]; listed: number[] }) {
  const { sel, index, different, listed } = at;
  const order = [...different, ...listed];
  // A state or comment chosen in the panels: the keys start again from the first.
  if (sel === 'none') return order[0];
  const here = order.indexOf(index);
  if (here >= 0) return order[here + by];
  // A file on another screen, or a line that no longer looks different or is not measured yet, which
  // stands between the two lists.
  if (by > 0) return listed.find((i) => i > index);
  return listed.filter((i) => i < index).at(-1) ?? different.at(-1);
}

/** The line chosen while the link names none: the first that looks different, else the first file
    listed. Undefined until both pages are measured, so that no file line moves the screen early. */
function firstChoice(looks: Looks, files: ChangeItem[] | undefined, listed: number[]) {
  const look = looks.items?.[0];
  if (look) return selOf(look, 0);
  const measured = looks.items !== undefined || looks.failed;
  return measured && files ? String(listed[0] ?? 'none') : undefined;
}

/** That choice, kept for the place it was made for: a file's may show another state, which is
    measured in turn and must not choose again. */
function useFirst(of: string, named: boolean) {
  const [first, setFirst] = useState<{ of: string; sel: string }>();
  const sel = first?.of === of ? first.sel : undefined;
  const offer = (found: string | undefined) => {
    if (!named && sel === undefined && found !== undefined) setFirst({ of, sel: found });
  };
  return { sel, offer };
}

/** Names what looks different as the version that has it does. */
function useNamer(before: Design | undefined, design: Design, profile: string, screen: string) {
  return useCallback(
    (anchor: Anchor, gone: boolean) => lineName(gone ? before : design, anchor, profile, screen),
    [before, design, profile, screen],
  );
}

/** The changes, the one chosen (`sel` in the link) and how to choose another. */
export function useChanges(workspace: ReadyWorkspace, screen: ScreenDef, against: string) {
  const [params] = useQueryChange();
  const { skin, viewport, profile } = lookOf(workspace.design, params, useTheme());
  const navigate = useNavigate();
  const { project, design } = workspace;
  const compared = useCompared(workspace, against, profile.id);
  const files = compared.items;
  const { before } = compared;
  const list = useListed(files, (item) => !before || concerns(item, before, design, screen.id));
  const asked = params.get('state');
  const first = useFirst(
    [screen.id, asked, skin.id, viewport.id, profile.id, design.versionId, against].join(),
    params.has('sel'),
  );
  const sel = params.get('sel') ?? first.sel ?? 'none';
  const inFiles = files?.[Number(sel)];
  const state = stateOf(inFiles, design, screen, asked);
  const named = useNamer(before, design, profile.id, screen.id);
  const combined = [screen.id, state.id, skin.id, viewport.id, profile.id, design.versionId, against].join();
  const looks = useLooks(combined, named);
  first.offer(firstChoice(looks, files, list.listed));
  // Numbered files first, as `sel` in a link counts them; the panel lists what looks different first.
  const items = files && [...files, ...(looks.items ?? [])];
  const index = items?.findIndex((item, i) => selOf(item, i) === sel) ?? -1;
  const select = (to: number) => {
    const item = items?.[to];
    if (!item) return;
    const on = screenOf(item, design, screen);
    // What looks different belongs to the state on view; a change in the files brings its own.
    const at = item.kind === 'Looks' ? { state: state.id } : {};
    const way = params.get('way') ?? undefined;
    const panel = params.get('panel') ?? undefined;
    const next = { against, way, panel, sel: selOf(item, to), ...at, ...(item.skin ? { skin: item.skin } : {}) };
    void navigate(screenPath(project, on.id) + carried(params, next), { replace: true });
  };
  const step = (by: 1 | -1) => {
    const from = files?.length ?? 0;
    const different = (looks.items ?? []).map((_, i) => from + i);
    select(stepped(by, { sel, index, different, listed: list.listed }) ?? -1);
  };
  const combo = `${screen.title} · ${stateName(state.id)}, ${skin.label} · ${viewport.label} ${viewport.width}`;
  return { ...compared, files, list, looks, combo, state, index, selected: items?.[index], select, step };
}

/** A change in the files is chosen by its number, what looks different by its element: which
    elements do depends on the skin and the viewport. */
export const selOf = (item: ChangeItem, index: number) =>
  item.kind === 'Looks' && item.anchor ? anchorKey(item.anchor) : String(index);

export type Changes = ReturnType<typeof useChanges>;
