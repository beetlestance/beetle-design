/* The skill's part on what differs from use to use and row to row: filled attributes and lists in
   lists' rows (docs/system/designs.md#per-use). Part of skill.ts's section on components. */
export const rowsGuide = `- \`data-attr-aria-label="close"\` in a component fills that attribute from the content key, like \`data-k\`;
  \`data-attr-aria-label="prop:label"\` from \`<bd-use label="…">\`, keeping what is written when the use gives none. Only
  \`aria-*\`, \`data-*\`, \`role\`, \`title\`, \`alt\`, \`placeholder\`, \`value\`, \`type\`, \`name\`, \`maxlength\`, \`readonly\`,
  \`disabled\`, \`checked\`, \`selected\`, \`open\`, \`tabindex\`, \`for\`, \`href\`, \`data-go\`, \`data-move\` and \`data-opens\`;
  never \`class\`, \`style\`, \`src\` or a handler. Text people read belongs in the content, so prefer a key to \`prop:\`.
  So one icon button or menu row is enough; do not make a file for each label.
- In a list's row the key is the row's own, so each row has its own tip, link or variant: \`data-attr-data-tip="tip"\`,
  \`data-attr-data-go="page"\`, \`data-attr-data-variant="v"\` styled by \`[data-variant="2"]\`. A \`data-go\`, \`data-move\`,
  \`data-opens\` or \`maxlength\` given \`""\` is left off; a screen, state or motion that is not there is refused on saving.
- \`<bd-use name="icon-button" data-attr-label="editLabel">\` gives the component's property \`label\` from the content,
  read where the use is written, so each row's use is its own. Every \`prop:label\` in it, and \`data-prop-label\`, take
  that value. Not \`kind\`, \`name\` or \`data\`; for a link give \`data-attr-to="key"\` and write \`data-go="prop:to"\`.
- Rows may hold a list, one deep: \`<li data-each="history">\` inside \`<ul data-each="comments">\`'s row repeats too.
  Its key, and the keys in its rows, read the row's own value, else the content's; an inner row does not read the outer
  row's. All inner lists of a screen draw at most 1000 rows together. The list element itself may carry
  \`data-when\` and \`data-attr-*\`, never \`data-k\`.
`;
