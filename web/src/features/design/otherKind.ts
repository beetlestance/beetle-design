import { drawnForKind, KIND_ATTR } from '@beetle-design/contracts/attributes';
/** Of a component's elements, those for another kind than its use's are not there; its own element
    always is. */
export const otherKind = (el: Element, { kind }: { kind?: string | null | undefined }): boolean =>
  kind !== undefined && !!el.parentElement && !drawnForKind(el.getAttribute(KIND_ATTR), kind);
