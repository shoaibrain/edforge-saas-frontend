/** Where a printed paper's code leads: the public check page for its token. */
export function checkAddress(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/verify/${encodeURIComponent(token)}`
}

const STAND_IN = 21

function inFinder(x: number, y: number): boolean {
  return (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)
}

/** The design kit's preview code: a version 1 grid's finders over seeded modules that read as nothing. */
export function standInModules(seed = 7): boolean[][] {
  let s = seed
  const next = () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
  const grid = Array.from({ length: STAND_IN }, () => new Array<boolean>(STAND_IN).fill(false))
  for (let y = 0; y < STAND_IN; y++) for (let x = 0; x < STAND_IN; x++) if (!inFinder(x, y) && next() > 0.52) grid[y][x] = true
  for (const [fx, fy] of [[0, 0], [14, 0], [0, 14]]) {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3))
        grid[fy + y][fx + x] = ring !== 2
      }
    }
  }
  return grid
}
