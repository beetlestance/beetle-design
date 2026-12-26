/* What differs between an earlier version and the one on view, the change chosen (`sel` in the link)
   and how to choose another. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { anchorKey } from '../../../frame/protocol.js';
import { changeItems, concerns, screenOf, stateOf, type ChangeItem } from './changes.js';
import { useDesignFiles } from './data.js';
import { stateName, type ScreenDef } from './model.js';
import { useDesignChanges } from './reviewData.js';
import { useLooks } from './useLooks.js';
import { carried, lookOf, screenPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

/** The earlier version and what differs from it. */
function useCompared(workspace: ReadyWorkspace, against: string) {
  const { project, design } = workspace;
  const files = useDesignFiles(project, against);
  const parsed = files.data?.version.id === against ? files.data.parsed : undefined;
  const before = parsed?.ok ? parsed.design : undefined;
  const answer = useDesignChanges(project, design.versionId, against);
  const items = before && answer.data ? changeItems(answer.data, before, design) : undefined;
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

/** The next of the listed lines after `from`, or the one before it. */
const beside = (order: number[], from: number, by: 1 | -1) =>
  by > 0 ? order.find((i) => i > from) : order.filter((i) => i < from).at(-1);

/** The changes, the one chosen (`sel` in the link) and how to choose another. */
export function useChanges(workspace: ReadyWorkspace, screen: ScreenDef, against: string) {
  const [params] = useQueryChange();
  const { skin, viewport, profile } = lookOf(workspace.design, params, useTheme());
  const navigate = useNavigate();
  const { project, design } = workspace;
  const compared = useCompared(workspace, against);
  const files = compared.items;
  const { before } = compared;
  const list = useListed(files, (item) => !before || concerns(item, before, design, screen.id));
  const sel = params.get('sel') ?? String(list.listed[0] ?? 'none');
  const inFiles = files?.[Number(sel)];
  const state = stateOf(inFiles, design, screen, params.get('state'));
  const looks = useLooks([screen.id, state.id, skin.id, viewport.id, profile.id, design.versionId, against].join());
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
    const order = [...list.listed, ...(looks.items ?? []).map((_, i) => from + i)];
    // A state or comment chosen in the panels: the keys start again from the first.
    if (sel === 'none') return select(order[0] ?? -1);
    // One that no longer looks different, or is not measured yet, stands between the two lists.
    const at = index >= 0 ? index : by > 0 ? from - 1 : from;
    select(beside(order, at, by) ?? -1);
  };
  const combo = `${screen.title} · ${stateName(state.id)}, ${skin.label} · ${viewport.label} ${viewport.width}`;
  return { ...compared, files, list, looks, combo, state, index, selected: items?.[index], select, step };
}

/** A change in the files is chosen by its number, what looks different by its element: which
    elements do depends on the skin and the viewport. */
export const selOf = (item: ChangeItem, index: number) =>
  item.kind === 'Looks' && item.anchor ? anchorKey(item.anchor) : String(index);

export type Changes = ReturnType<typeof useChanges>;
