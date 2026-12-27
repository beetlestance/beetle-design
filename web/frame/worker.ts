import { compact } from './state-page.js';
import { binds } from './attrs.js';
import { listen } from './listen.js';
import type { LoadPayload } from './protocol.js';

// The frame alternates between two immutable versions. A version's component
// dictionary identifies it, and only its most recent screen can be retained.
type Template = {
  screen: string;
  path: string;
  root: HTMLElement;
  lists: number[];
  rows: Element[][];
  bindings: number[];
};
const expanded = new WeakMap<LoadPayload['components'], Template>();

function clone({ components, screen, screenPath }: LoadPayload) {
  const entry = expanded.get(components);
  if (!entry || entry.screen !== screen || entry.path !== screenPath) return;
  const root = entry.root.cloneNode(true) as HTMLElement;
  // Resolve positions before filling any list changes the order of the nodes.
  const elements = root.querySelectorAll('*');
  const at = (i: number) => elements.item(i);
  return { root, rows: entry.rows, lists: entry.lists.map(at), bindings: entry.bindings.map(at) };
}

// Collect binding positions while measuring the inert tree. The ordinary row
// binder owns everything inside a list, including nested lists.
class Index {
  lists: number[] = [];
  listNodes: Element[] = [];
  bindingNodes: Element[] = [];
  bindings: number[] = [];
  private list?: Element;
  private position = 0;

  measure(node: Node) {
    let count = node.nodeName.length + (node.nodeValue?.length ?? 0);
    if (!(node instanceof Element)) return count;
    let reads = false;
    for (const name of node.getAttributeNames()) {
      count += name.length + (node.getAttribute(name)?.length ?? 0);
      reads ||= binds(name);
    }
    this.record(node, reads);
    return count;
  }

  private record(node: Element, reads: boolean) {
    // The cached page has empty lists. Count only nodes in that copy.
    if (this.list?.contains(node)) return;
    const i = this.position++;
    if (node.hasAttribute('data-each')) {
      this.lists.push(i);
      this.listNodes.push(node);
      this.list = node;
    }
    if (reads) {
      this.bindings.push(i);
      this.bindingNodes.push(node);
    }
  }
}

// Keep only inert markup, before binding lists, fields, or state. Oversized
// drawings still render normally. Bound both DOM overhead and markup size.
function remember({ components, screen, screenPath }: LoadPayload, root: HTMLElement) {
  expanded.delete(components);
  if (screen.length > 1024 * 1024 || root.childElementCount === 0) return;
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ALL);
  const index = new Index();
  let nodes = 0;
  let remaining = 6 * 1024 * 1024;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (++nodes > 25000 || node instanceof HTMLTemplateElement) return;
    remaining -= index.measure(node);
    if (remaining < 0) return;
  }
  // Keep row templates once, outside the page. Otherwise each clone makes
  // a throwaway copy of every row before binding even an empty list.
  const rows = index.listNodes.map((list) => {
    const children = [...list.children];
    list.replaceChildren();
    return children;
  });
  expanded.set(components, {
    rows,
    lists: index.lists,
    bindings: index.bindings,
    screen,
    path: screenPath,
    root: root.cloneNode(true) as HTMLElement,
  });
  return { root, lists: index.listNodes, bindings: index.bindingNodes, rows };
}

// The renderer alone runs in a srcdoc frame inside a fresh opaque page.
import { checkPage } from './check.js';
listen(checkPage, '*', { clone, remember, compact });
