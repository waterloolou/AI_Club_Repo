// Helpers for the two "real" mini-games: the A* maze and tic-tac-toe vs. Minimax.

/* ───────── A* maze ───────── */
const colOf = (cell) => cell.charCodeAt(0) - 65; // 'A' -> 0
const rowOf = (cell) => parseInt(cell.slice(1), 10) - 1; // '1' -> 0
const cellAt = (c, r) => String.fromCharCode(65 + c) + (r + 1);
const manhattan = (a, b) => Math.abs(colOf(a) - colOf(b)) + Math.abs(rowOf(a) - rowOf(b));

function neighbors(maze, cell) {
  const c = colOf(cell), r = rowOf(cell);
  return [[c, r - 1], [c + 1, r], [c, r + 1], [c - 1, r]]
    .filter(([x, y]) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows)
    .map(([x, y]) => cellAt(x, y))
    .filter((n) => !maze.walls.includes(n));
}

function shortestPath(maze) {
  const prev = { [maze.start]: null };
  const queue = [maze.start];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === maze.goal) break;
    for (const n of neighbors(maze, cur)) if (!(n in prev)) { prev[n] = cur; queue.push(n); }
  }
  if (!(maze.goal in prev)) return null;
  const path = [];
  for (let c = maze.goal; c; c = prev[c]) path.unshift(c);
  return path;
}

const newMazeState = (maze) => ({ path: [maze.start], explored: [maze.start], done: false });

function mazeAct(maze, st, act) {
  if (act.reset) return Object.assign(st, newMazeState(maze));
  if (act.undo) {
    if (st.path.length > 1) { st.path.pop(); st.done = false; }
    return st;
  }
  if (st.done || typeof act.cell !== 'string') return st;
  const last = st.path[st.path.length - 1];
  if (!neighbors(maze, last).includes(act.cell) || st.path.includes(act.cell)) return st;
  st.path.push(act.cell);
  if (!st.explored.includes(act.cell)) st.explored.push(act.cell);
  if (act.cell === maze.goal) st.done = true;
  return st;
}

/* ───────── tic-tac-toe vs. Minimax ───────── */
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const PREFERENCE = [4, 0, 2, 6, 8, 1, 3, 5, 7]; // center, corners, edges: makes the AI predictable to reason about

function winner(b) {
  for (const [x, y, z] of LINES) if (b[x] && b[x] === b[y] && b[x] === b[z]) return b[x];
  return b.every(Boolean) ? 'draw' : null;
}

// Score from O's (the AI's) point of view: +10 win, -10 loss, 0 draw; prefer fast wins and slow losses.
function minimax(b, turn, depth) {
  const w = winner(b);
  if (w === 'O') return 10 - depth;
  if (w === 'X') return depth - 10;
  if (w === 'draw') return 0;
  let best = turn === 'O' ? -Infinity : Infinity;
  for (const i of PREFERENCE) {
    if (b[i]) continue;
    b[i] = turn;
    const v = minimax(b, turn === 'O' ? 'X' : 'O', depth + 1);
    b[i] = null;
    best = turn === 'O' ? Math.max(best, v) : Math.min(best, v);
  }
  return best;
}

function aiMove(b) {
  let bestMove = -1, bestVal = -Infinity;
  for (const i of PREFERENCE) {
    if (b[i]) continue;
    b[i] = 'O';
    const v = minimax(b, 'X', 1);
    b[i] = null;
    if (v > bestVal) { bestVal = v; bestMove = i; }
  }
  return bestMove;
}

const RANK = { loss: 0, draw: 1, win: 2 };
const newBoard = () => Array(9).fill(null);
const newTttState = () => ({ board: newBoard(), status: 'playing', best: null, games: 1, predRight: 0, predTotal: 0, lastAi: null, lastPredict: null, lastMove: null });

function tttAct(st, act) {
  if (act.newGame) {
    if (st.status === 'playing') return st;
    Object.assign(st, { board: newBoard(), status: 'playing', games: st.games + 1, lastAi: null, lastPredict: null, lastMove: null });
    return st;
  }
  const m = act.move;
  if (st.status !== 'playing' || !Number.isInteger(m) || m < 0 || m > 8 || st.board[m]) return st;
  st.board[m] = 'X';
  st.lastMove = m;
  st.lastAi = null;
  st.lastPredict = Number.isInteger(act.predict) && act.predict >= 0 && act.predict <= 8 && act.predict !== m ? act.predict : null;
  let w = winner(st.board);
  if (!w) {
    const ai = aiMove(st.board);
    st.board[ai] = 'O';
    st.lastAi = ai;
    if (st.lastPredict !== null) {
      st.predTotal++;
      if (st.lastPredict === ai) st.predRight++;
    }
    w = winner(st.board);
  }
  if (w) {
    st.status = w === 'X' ? 'win' : w === 'O' ? 'loss' : 'draw';
    if (st.best === null || RANK[st.status] > RANK[st.best]) st.best = st.status;
  }
  return st;
}

module.exports = { manhattan, neighbors, shortestPath, newMazeState, mazeAct, newTttState, tttAct, winner, aiMove };
