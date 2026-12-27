/* Where a named group of screens begins in the Matrix: its name. Styles: styles/design.css. */
export const MatrixGroupHead = ({ name, next }: { name: string; next: boolean }) => (
  <div className={next ? 'dz-mxgroup is-next' : 'dz-mxgroup'}>
    <h2>{name}</h2>
  </div>
);
