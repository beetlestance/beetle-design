/** Where a key moves focus in the matrix (the ARIA grid pattern): arrows by one cell, Home and
    End to the ends of the row (with Ctrl, of the grid), Page Up and Page Down by a screenful. */
export interface Cell {
  row: number;
  col: number;
}

export interface GridSize {
  rows: number;
  cols: number;
  /** Rows that fit on one screen. */
  page: number;
}

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));

export function nextCell(key: string, ctrl: boolean, at: Cell, size: GridSize): Cell | undefined {
  const lastRow = size.rows - 1;
  const lastCol = size.cols - 1;
  if (lastRow < 0 || lastCol < 0) return undefined;
  const moves: Record<string, () => Cell> = {
    ArrowDown: () => ({ row: at.row + 1, col: at.col }),
    ArrowUp: () => ({ row: at.row - 1, col: at.col }),
    ArrowRight: () => ({ row: at.row, col: at.col + 1 }),
    ArrowLeft: () => ({ row: at.row, col: at.col - 1 }),
    PageDown: () => ({ row: at.row + size.page, col: at.col }),
    PageUp: () => ({ row: at.row - size.page, col: at.col }),
    Home: () => ({ row: ctrl ? 0 : at.row, col: 0 }),
    End: () => ({ row: ctrl ? lastRow : at.row, col: lastCol }),
  };
  const move = moves[key];
  if (!move) return undefined;
  const next = move();
  return { row: clamp(next.row, lastRow), col: clamp(next.col, lastCol) };
}
