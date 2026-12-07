const VIEWPORT_SIZE = 8;
// Player sits at viewport index 3 (0-indexed), so view starts at player - 3.
const PLAYER_VIEWPORT_OFFSET = 3;

function mazeWidth(maze: number[][]): number {
  const firstRow = maze[0];
  if (!firstRow) throw new Error('Invalid maze: empty grid');
  return firstRow.length;
}

function mazeCell(maze: number[][], row: number, col: number): number {
  const cell = maze[row]?.[col];
  if (cell === undefined) throw new Error('Invalid maze coordinates');
  return cell;
}

function computeFoggyVisibility(
  maze: number[][],
  px: number,
  py: number,
): Set<string> {
  const visible = new Set<string>();
  visible.add(`${py},${px}`);

  const directions: [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of directions) {
    let r = py + dr;
    let c = px + dc;
    while (
      r >= 0 &&
      r < maze.length &&
      c >= 0 &&
      c < mazeWidth(maze) &&
      mazeCell(maze, r, c) === 0
    ) {
      visible.add(`${r},${c}`);
      r += dr;
      c += dc;
    }
  }
  return visible;
}

/** Projects the stored maze and player position into the bot-facing viewport. */
export function computeMazeViewport(
  maze: number[][],
  px: number,
  py: number,
  mode: 'open' | 'foggy',
  exitX: number,
  exitY: number,
): number[][] {
  const mazeHeight = maze.length;
  const width = mazeWidth(maze);
  const viewTopRow = py - PLAYER_VIEWPORT_OFFSET;
  const viewTopCol = px - PLAYER_VIEWPORT_OFFSET;

  const visible =
    mode === 'foggy' ? computeFoggyVisibility(maze, px, py) : null;

  const viewport: number[][] = [];
  for (let vr = 0; vr < VIEWPORT_SIZE; vr++) {
    const row: number[] = [];
    for (let vc = 0; vc < VIEWPORT_SIZE; vc++) {
      const mr = viewTopRow + vr;
      const mc = viewTopCol + vc;

      if (mr < 0 || mr >= mazeHeight || mc < 0 || mc >= width) {
        row.push(4); // BORDER (out of bounds)
        continue;
      }

      if (mc === px && mr === py) {
        row.push(2); // PLAYER
        continue;
      }

      if (mc === exitX && mr === exitY) {
        row.push(visible === null || visible.has(`${mr},${mc}`) ? 3 : 5);
        continue;
      }

      if (visible !== null && !visible.has(`${mr},${mc}`)) {
        row.push(5); // HIDDEN
        continue;
      }

      // maze: 0 = path → type 1 (PATH), 1 = wall → type 0 (WALL)
      row.push(mazeCell(maze, mr, mc) === 0 ? 1 : 0);
    }
    viewport.push(row);
  }
  return viewport;
}
