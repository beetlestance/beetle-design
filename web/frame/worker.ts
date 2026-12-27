import { listen } from './listen.js';
import type { LoadPayload } from './protocol.js';

// The frame alternates between two immutable versions. A version's component
// dictionary identifies it, and only its most recent screen can be retained.
type Template = { screen: string; path: string; root: HTMLElement };
const expanded = new WeakMap<LoadPayload['components'], Template>();

function clone({ components, screen, screenPath }: LoadPayload) {
  const entry = expanded.get(components);
  if (entry?.screen === screen && entry.path === screenPath) return entry.root.cloneNode(true) as HTMLElement;
}

function characters(node: Node) {
  let count = node.nodeName.length + (node.nodeValue?.length ?? 0);
  if (node instanceof Element)
    for (const name of node.getAttributeNames()) count += name.length + (node.getAttribute(name)?.length ?? 0);
  return count;
}

// Keep only inert markup, before binding lists, fields, or state. Oversized
// drawings still render normally. Bound both DOM overhead and markup size.
function remember({ components, screen, screenPath }: LoadPayload, root: HTMLElement) {
  expanded.delete(components);
  if (screen.length > 1024 * 1024 || root.childElementCount === 0) return;
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ALL);
  let nodes = 0;
  let remaining = 6 * 1024 * 1024;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (++nodes > 25000 || node instanceof HTMLTemplateElement) return;
    remaining -= characters(node);
    if (remaining < 0) return;
  }
  expanded.set(components, { screen, path: screenPath, root: root.cloneNode(true) as HTMLElement });
}

// The renderer alone runs in a srcdoc frame inside a fresh opaque page.
listen(undefined, '*', { clone, remember });
