import { CONTROL_CENTER_BOUNDS, ESTATE_HALF_X, ESTATE_HALF_Z } from './worldLayout';

export const OBSTACLE_GRID_COLS = 24;
export const OBSTACLE_GRID_ROWS = 14;

export type StaticBarrierKind = 'barrier' | 'trench' | 'fence';

export interface StaticBarrierCell {
  col: number;
  row: number;
  kind: StaticBarrierKind;
}

export interface GridCoord {
  col: number;
  row: number;
}

export interface WorldPoint2D {
  xM: number;
  zM: number;
}

export const CELL_WIDTH_M = (ESTATE_HALF_X * 2) / OBSTACLE_GRID_COLS;
export const CELL_HEIGHT_M = (ESTATE_HALF_Z * 2) / OBSTACLE_GRID_ROWS;

export function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function clampGridCell(col: number, row: number): GridCoord {
  return {
    col: Math.max(0, Math.min(OBSTACLE_GRID_COLS - 1, Math.round(col))),
    row: Math.max(0, Math.min(OBSTACLE_GRID_ROWS - 1, Math.round(row))),
  };
}

export function worldToGridCell(xM: number, zM: number): GridCoord {
  const normX = (xM + ESTATE_HALF_X) / (ESTATE_HALF_X * 2);
  const normZ = (zM + ESTATE_HALF_Z) / (ESTATE_HALF_Z * 2);
  const col = Math.floor(normX * OBSTACLE_GRID_COLS);
  const row = Math.floor(normZ * OBSTACLE_GRID_ROWS);
  return {
    col: Math.max(0, Math.min(OBSTACLE_GRID_COLS - 1, col)),
    row: Math.max(0, Math.min(OBSTACLE_GRID_ROWS - 1, row)),
  };
}

export function gridCellToWorld(col: number, row: number): WorldPoint2D {
  const xM = -ESTATE_HALF_X + (col + 0.5) * CELL_WIDTH_M;
  const zM = -ESTATE_HALF_Z + (row + 0.5) * CELL_HEIGHT_M;
  return { xM, zM };
}

export function getCellWorldBounds(col: number, row: number): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  const minX = -ESTATE_HALF_X + col * CELL_WIDTH_M;
  const maxX = minX + CELL_WIDTH_M;
  const minZ = -ESTATE_HALF_Z + row * CELL_HEIGHT_M;
  const maxZ = minZ + CELL_HEIGHT_M;
  return { minX, maxX, minZ, maxZ };
}

export function isControlCenterCell(col: number, row: number): boolean {
  const { xM, zM } = gridCellToWorld(col, row);
  return (
    Math.abs(xM) < CONTROL_CENTER_BOUNDS.halfW + 0.9 &&
    Math.abs(zM) < CONTROL_CENTER_BOUNDS.halfD + 0.9
  );
}

export function isCellWalkable(
  col: number,
  row: number,
  blockedSet: ReadonlySet<string>,
  allowHub = false
): boolean {
  if (col < 0 || col >= OBSTACLE_GRID_COLS || row < 0 || row >= OBSTACLE_GRID_ROWS) {
    return false;
  }
  if (blockedSet.has(cellKey(col, row))) {
    return false;
  }
  if (!allowHub && isControlCenterCell(col, row)) {
    return false;
  }
  return true;
}

export function findNearestWalkableCell(
  startCol: number,
  startRow: number,
  blockedSet: ReadonlySet<string>
): GridCoord | null {
  const clamped = clampGridCell(startCol, startRow);
  if (isCellWalkable(clamped.col, clamped.row, blockedSet)) {
    return clamped;
  }

  const visited = new Set<string>([cellKey(clamped.col, clamped.row)]);
  const queue: GridCoord[] = [clamped];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dc === 0 && dr === 0) continue;
        const nc = cur.col + dc;
        const nr = cur.row + dr;
        if (nc < 0 || nc >= OBSTACLE_GRID_COLS || nr < 0 || nr >= OBSTACLE_GRID_ROWS) continue;
        const key = cellKey(nc, nr);
        if (visited.has(key)) continue;
        visited.add(key);
        if (isCellWalkable(nc, nr, blockedSet)) {
          return { col: nc, row: nr };
        }
        queue.push({ col: nc, row: nr });
      }
    }
  }
  return null;
}

function hasGridLineOfSight(
  a: WorldPoint2D,
  b: WorldPoint2D,
  blockedSet: ReadonlySet<string>
): boolean {
  const dist = Math.hypot(b.xM - a.xM, b.zM - a.zM);
  const steps = Math.max(2, Math.ceil(dist / 0.85));
  const clearance = 0.72;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = a.xM + (b.xM - a.xM) * t;
    const pz = a.zM + (b.zM - a.zM) * t;

    const offsets: Array<[number, number]> = [
      [0, 0],
      [clearance, 0],
      [-clearance, 0],
      [0, clearance],
      [0, -clearance],
    ];
    for (const [ox, oz] of offsets) {
      const cell = worldToGridCell(px + ox, pz + oz);
      if (!isCellWalkable(cell.col, cell.row, blockedSet)) {
        return false;
      }
    }
  }
  return true;
}

const DIRECTIONS_8: Array<{ dc: number; dr: number; cost: number }> = [
  { dc: 1, dr: 0, cost: 1 },
  { dc: -1, dr: 0, cost: 1 },
  { dc: 0, dr: 1, cost: 1 },
  { dc: 0, dr: -1, cost: 1 },
  { dc: 1, dr: 1, cost: Math.SQRT2 },
  { dc: 1, dr: -1, cost: Math.SQRT2 },
  { dc: -1, dr: 1, cost: Math.SQRT2 },
  { dc: -1, dr: -1, cost: Math.SQRT2 },
];

/**
 * Computes an 8-directional A* path on the 24x14 occupancy grid with corner-cutting
 * prevention and line-of-sight waypoint smoothing around static barriers.
 */
export function computeAStarPath(
  startWorld: WorldPoint2D,
  goalWorld: WorldPoint2D,
  blockedSet: ReadonlySet<string>
): WorldPoint2D[] {
  const rawStart = worldToGridCell(startWorld.xM, startWorld.zM);
  const rawGoal = worldToGridCell(goalWorld.xM, goalWorld.zM);

  const startCell = findNearestWalkableCell(rawStart.col, rawStart.row, blockedSet);
  const goalCell = findNearestWalkableCell(rawGoal.col, rawGoal.row, blockedSet);

  if (!startCell || !goalCell) {
    return [goalWorld];
  }

  const startKey = cellKey(startCell.col, startCell.row);
  const goalKey = cellKey(goalCell.col, goalCell.row);

  if (startKey === goalKey) {
    return [isCellWalkable(rawGoal.col, rawGoal.row, blockedSet) ? goalWorld : gridCellToWorld(goalCell.col, goalCell.row)];
  }

  // Fast direct check if no barriers intervene along corridor
  const finalGoalWorld = isCellWalkable(rawGoal.col, rawGoal.row, blockedSet)
    ? goalWorld
    : gridCellToWorld(goalCell.col, goalCell.row);
  if (hasGridLineOfSight(startWorld, finalGoalWorld, blockedSet)) {
    return [finalGoalWorld];
  }

  const gScore = new Map<string, number>([[startKey, 0]]);
  const fScore = new Map<string, number>([
    [startKey, Math.hypot(goalCell.col - startCell.col, goalCell.row - startCell.row)],
  ]);
  const cameFrom = new Map<string, string>();
  const coordByKey = new Map<string, GridCoord>([[startKey, startCell]]);
  const openSet = new Set<string>([startKey]);
  const closedSet = new Set<string>();

  let bestPartialKey = startKey;
  let bestPartialH = Math.hypot(goalCell.col - startCell.col, goalCell.row - startCell.row);

  let reached = false;
  let iterations = 0;
  const maxIterations = OBSTACLE_GRID_COLS * OBSTACLE_GRID_ROWS * 4;

  while (openSet.size > 0 && iterations < maxIterations) {
    iterations += 1;
    let currentKey = '';
    let lowestF = Infinity;

    for (const k of openSet) {
      const f = fScore.get(k) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        currentKey = k;
      }
    }

    if (!currentKey) break;
    if (currentKey === goalKey) {
      reached = true;
      break;
    }

    openSet.delete(currentKey);
    closedSet.add(currentKey);
    const cur = coordByKey.get(currentKey)!;
    const curG = gScore.get(currentKey) ?? Infinity;

    for (const dir of DIRECTIONS_8) {
      const nc = cur.col + dir.dc;
      const nr = cur.row + dir.dr;
      if (!isCellWalkable(nc, nr, blockedSet)) continue;

      // Prevent diagonal corner cutting across adjacent static barriers or hub corners
      if (dir.dc !== 0 && dir.dr !== 0) {
        if (
          !isCellWalkable(cur.col + dir.dc, cur.row, blockedSet) ||
          !isCellWalkable(cur.col, cur.row + dir.dr, blockedSet)
        ) {
          continue;
        }
      }

      const nKey = cellKey(nc, nr);
      if (closedSet.has(nKey)) continue;

      const tentativeG = curG + dir.cost;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, currentKey);
        coordByKey.set(nKey, { col: nc, row: nr });
        gScore.set(nKey, tentativeG);
        const h = Math.hypot(goalCell.col - nc, goalCell.row - nr);
        fScore.set(nKey, tentativeG + h);
        openSet.add(nKey);
        if (h < bestPartialH) {
          bestPartialH = h;
          bestPartialKey = nKey;
        }
      }
    }
  }

  const endKey = reached ? goalKey : bestPartialKey;
  const cellChain: GridCoord[] = [];
  let traceKey: string | undefined = endKey;
  while (traceKey) {
    const coord = coordByKey.get(traceKey);
    if (coord) cellChain.push(coord);
    traceKey = cameFrom.get(traceKey);
  }
  cellChain.reverse();

  if (cellChain.length === 0) {
    return [finalGoalWorld];
  }

  const rawWorldPoints: WorldPoint2D[] = cellChain.map((c, idx) =>
    idx === cellChain.length - 1 && reached ? finalGoalWorld : gridCellToWorld(c.col, c.row)
  );

  // Smooth redundant collinear / unobstructed intermediate nodes via greedy string pulling
  const smoothed: WorldPoint2D[] = [];
  let anchor: WorldPoint2D = startWorld;
  let i = 0;
  while (i < rawWorldPoints.length) {
    let furthest = i;
    for (let j = rawWorldPoints.length - 1; j > i; j--) {
      if (hasGridLineOfSight(anchor, rawWorldPoints[j], blockedSet)) {
        furthest = j;
        break;
      }
    }
    const chosen = rawWorldPoints[furthest];
    smoothed.push(chosen);
    anchor = chosen;
    i = furthest + 1;
  }

  return smoothed.length > 0 ? smoothed : [finalGoalWorld];
}

export function makeBarrierPreset(
  preset: 'chicane' | 'wall_gap' | 'double_berm' | 'clear'
): StaticBarrierCell[] {
  if (preset === 'clear') return [];

  const raw: StaticBarrierCell[] = [];
  const pushIfAllowed = (col: number, row: number, kind: StaticBarrierKind = 'barrier') => {
    if (
      col >= 0 &&
      col < OBSTACLE_GRID_COLS &&
      row >= 0 &&
      row < OBSTACLE_GRID_ROWS &&
      !isControlCenterCell(col, row)
    ) {
      raw.push({ col, row, kind });
    }
  };

  if (preset === 'chicane') {
    for (let r = 2; r <= 7; r++) pushIfAllowed(7, r, 'barrier');
    for (let r = 6; r <= 11; r++) pushIfAllowed(16, r, 'fence');
  } else if (preset === 'wall_gap') {
    for (let r = 1; r <= 12; r++) {
      if (r !== 4 && r !== 9) {
        pushIfAllowed(8, r, 'trench');
      }
    }
    for (let c = 13; c <= 19; c++) {
      if (c !== 16) {
        pushIfAllowed(c, 5, 'barrier');
      }
    }
  } else if (preset === 'double_berm') {
    for (let c = 4; c <= 9; c++) pushIfAllowed(c, 4, 'trench');
    for (let c = 14; c <= 19; c++) pushIfAllowed(c, 9, 'trench');
    for (let r = 2; r <= 5; r++) pushIfAllowed(15, r, 'fence');
    for (let r = 8; r <= 11; r++) pushIfAllowed(8, r, 'fence');
  }

  return raw;
}
