import type { Board } from "@workspace/domain";

export type GridCell = { col: number; row: number };

export type PlacedBoard<T extends Board = Board> = {
  board: T;
  col: number;
  row: number;
};

export type ColumnGrid<T extends Board = Board> = {
  columns: PlacedBoard<T>[][];
  byId: Map<string, GridCell>;
  addCol: number;
  addCell: GridCell;
};

function orderBoard(
  a: { position: number; id: string },
  b: { position: number; id: string },
) {
  return a.position - b.position || a.id.localeCompare(b.id);
}

/** Resolve space boards into independent vertical columns without cross-column row locking. */
export function resolveBoardGrid<T extends Board>(
  boards: T[],
  colCount: number,
  weights?: Map<string, number>,
): ColumnGrid<T> {
  const cols = Math.max(1, Math.floor(colCount));
  const sorted = [...boards].sort(orderBoard);
  const buckets: T[][] = Array.from({ length: cols }, () => []);

  if (cols === 1) {
    const single = [...sorted].sort((a, b) => {
      const ra = a.row ?? Number.MAX_SAFE_INTEGER;
      const rb = b.row ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      const ca = a.col ?? Number.MAX_SAFE_INTEGER;
      const cb = b.col ?? Number.MAX_SAFE_INTEGER;
      if (ca !== cb) return ca - cb;
      return orderBoard(a, b);
    });
    buckets[0] = single;
  } else {
    const unplaced: T[] = [];
    for (const board of sorted) {
      if (typeof board.col === "number" && board.col >= 0) {
        const c = Math.min(cols - 1, Math.floor(board.col));
        buckets[c].push(board);
      } else {
        unplaced.push(board);
      }
    }
    for (const board of unplaced) {
      let bestCol = 0;
      for (let c = 1; c < cols; c++) {
        if (buckets[c].length < buckets[bestCol].length) bestCol = c;
      }
      buckets[bestCol].push(board);
    }
    for (const colBoards of buckets) {
      colBoards.sort((a, b) => {
        const ra = a.row ?? Number.MAX_SAFE_INTEGER;
        const rb = b.row ?? Number.MAX_SAFE_INTEGER;
        if (ra !== rb) return ra - rb;
        return orderBoard(a, b);
      });
    }
  }

  const columns: PlacedBoard<T>[][] = buckets.map((colBoards, col) =>
    colBoards.map((board, row) => ({ board, col, row })),
  );
  const byId = new Map<string, GridCell>();
  for (const colBoards of columns) {
    for (const item of colBoards) {
      byId.set(item.board.id, { col: item.col, row: item.row });
    }
  }

  let addCol = 0;
  const heightOf = (c: number) =>
    columns[c].reduce(
      (sum, entry) => sum + (weights?.get(entry.board.id) ?? 2),
      0,
    );
  for (let c = 1; c < cols; c++) {
    if (
      columns[c].length < columns[addCol].length ||
      (columns[c].length === columns[addCol].length &&
        heightOf(c) < heightOf(addCol))
    ) {
      addCol = c;
    }
  }

  return {
    columns,
    byId,
    addCol,
    addCell: { col: addCol, row: columns[addCol].length },
  };
}
