/* The pages a design's components are shown on: one of its own, or a sheet that small components
   share by naming it (`<template data-sheet="Controls">`). A sheet is one row in the Components
   list, one place in the top bar's menu and one page on the stage. */
import { listedComponents } from './stylesheet/pages.js';
import { parseComponent } from './markup.js';
import { titleOf, type Design } from './model.js';

export interface ComponentPage {
  /** The component's name, or the sheet's label after a space, which no name has. */
  key: string;
  title: string;
  sheet: boolean;
  /** The components on it, by name. What holds of a sheet, an approval too, holds of each. */
  names: string[];
}

function sheetOf(design: Design, name: string): string | undefined {
  const template = parseComponent(design.components[name] ?? '').querySelector('template');
  return template?.getAttribute('data-sheet')?.trim() || undefined;
}

const alone = (name: string): ComponentPage => ({ key: name, title: titleOf(name), sheet: false, names: [name] });

const made = new WeakMap<Design, ComponentPage[]>();

export function componentPages(design: Design): ComponentPage[] {
  const known = made.get(design);
  if (known) return known;
  const pages: ComponentPage[] = [];
  const sheets = new Map<string, ComponentPage>();
  for (const name of listedComponents(design).sort((a, b) => a.localeCompare(b))) {
    const label = sheetOf(design, name);
    if (label === undefined) pages.push(alone(name));
    else {
      const found = sheets.get(label);
      if (found) found.names.push(name);
      else {
        const page = { key: ` ${label}`, title: label, sheet: true, names: [name] };
        sheets.set(label, page);
        pages.push(page);
      }
    }
  }
  made.set(design, pages);
  return pages;
}

const unlisted = new WeakMap<Design, Map<string, ComponentPage>>();

/** The page a component is on, the same object each time; one that is not listed, a piece, stands
    alone. */
export function pageOf(design: Design, name: string): ComponentPage {
  const listed = componentPages(design).find((p) => p.names.includes(name));
  if (listed) return listed;
  const mine = unlisted.get(design) ?? new Map<string, ComponentPage>();
  unlisted.set(design, mine);
  const page = mine.get(name) ?? alone(name);
  mine.set(name, page);
  return page;
}
