const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const MEETINGS = require('./meetings');
const G = require('./games');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(path.join(__dirname, 'public')));
app.get('/healthz', (_, res) => res.send('ok'));
app.get('/api/meetings', (_, res) =>
  res.json(MEETINGS.map((m) => ({ id: m.id, title: m.title, subtitle: m.subtitle, emoji: m.emoji, steps: m.steps.length }))));

const TEAM_PRESETS = [
  { name: 'Neural Ninjas', color: '#ff5d8f', emoji: '🥷' },
  { name: 'Byte Bots', color: '#3ddcff', emoji: '🤖' },
  { name: 'Data Dragons', color: '#ffc93d', emoji: '🐉' },
  { name: 'Pixel Pandas', color: '#7cff6b', emoji: '🐼' },
  { name: 'Quantum Quokkas', color: '#b98cff', emoji: '🦘' },
  { name: 'Turing Tigers', color: '#ff8a3d', emoji: '🐯' },
  { name: 'Silicon Sharks', color: '#4f8bff', emoji: '🦈' },
  { name: 'Cloud Foxes', color: '#ff6bd6', emoji: '🦊' },
];
const INTERACTIVE = ['quiz', 'poll', 'decision', 'challenge', 'design', 'vote', 'guess', 'sampler', 'golf', 'bet', 'maze', 'ttt'];
const TEXT_TYPES = ['challenge', 'design', 'golf'];
const TEAM_GAMES = ['maze', 'ttt'];
const AUTO_REVEAL_ON_TIMER = ['quiz', 'poll', 'decision', 'vote', 'guess', 'sampler', 'bet'];
const AUTO_REVEAL_WHEN_ALL_IN = ['quiz', 'poll', 'guess', 'sampler'];

const rooms = new Map();
const token = () => crypto.randomBytes(12).toString('hex');

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
  while (rooms.has(code));
  return code;
}
const makeTeams = (n) => TEAM_PRESETS.slice(0, n).map((t, i) => ({ id: 't' + i, ...t, score: 0 }));

function createRoom(hostToken, meetingId) {
  const meeting = MEETINGS.find((m) => m.id === meetingId) || MEETINGS[0];
  const room = {
    code: newCode(), hostToken, meeting, acts: meeting.steps, teams: makeTeams(4), players: {},
    step: -1, phase: 'lobby', createdAt: Date.now(),
    gains: {}, // step -> { teamId: points } from automatic scoring, so revisiting a step never double-counts
    awards: {}, // step -> { teamId: points } given with the host's award buttons
  };
  resetStep(room);
  rooms.set(room.code, room);
  return room;
}
function resetStep(room) {
  room.answers = {};
  room.answerTimes = {};
  room.awarded = room.step >= 0 ? (room.awards[room.step] = room.awards[room.step] || {}) : {};
  room.twist = false;
  room.before = null;
  room.constraints = {};
  room.outcome = null;
  room.resolve = {}; // host-provided resolution: model word, verified prompts, bet outcome, die roll
  room.teamState = {}; // maze / tic-tac-toe state per team
  room.endsAt = null;
  Object.values(room.players).forEach((p) => (p.lastGain = 0));
}

const current = (room) => (room.step >= 0 ? room.acts[room.step] : null);
const membersOf = (room, teamId) => Object.entries(room.players).filter(([, p]) => p.teamId === teamId);
const addPoints = (room, teamId, pts) => {
  const t = room.teams.find((x) => x.id === teamId);
  if (t) t.score += pts;
};
const normWord = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}'-]+/gu, ' ').trim().split(/\s+/)[0] || '';
const wordCount = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

// Majority choice of a team's members (tie -> whichever tied option was picked first)
function teamChoice(room, teamId, n, pickOf) {
  const counts = Array(n).fill(0);
  const first = Array(n).fill(Infinity);
  for (const [tok] of membersOf(room, teamId)) {
    const v = pickOf(room.answers[tok]);
    if (!Number.isInteger(v) || v < 0 || v >= n) continue;
    counts[v]++;
    first[v] = Math.min(first[v], room.answerTimes[tok]);
  }
  const max = Math.max(...counts);
  if (max === 0) return { counts, choice: null };
  let choice = null;
  counts.forEach((c, i) => { if (c === max && (choice === null || first[i] < first[choice])) choice = i; });
  return { counts, choice };
}

function teamBet(room, teamId) {
  const { counts, choice } = teamChoice(room, teamId, 2, (a) => a && a.pick);
  if (choice === null) return { counts, choice, stake: 0 };
  const stakes = membersOf(room, teamId).map(([tok]) => room.answers[tok]).filter((a) => a && a.pick === choice).map((a) => a.stake);
  const stake = Math.max(1, Math.min(3, Math.round(stakes.reduce((x, y) => x + y, 0) / stakes.length)));
  return { counts, choice, stake };
}

function mazeOf(a) {
  return { cols: a.cols, rows: a.rows, start: a.start, goal: a.goal, walls: a.walls };
}
function ensureTeamState(room, teamId) {
  const a = current(room);
  if (!room.teamState[teamId]) room.teamState[teamId] = a.type === 'maze' ? G.newMazeState(mazeOf(a)) : G.newTttState();
  return room.teamState[teamId];
}

/* ───────── what each client may see ───────── */
function publicStep(room, forHost) {
  const a = current(room);
  if (!a) return null;
  const revealed = room.phase === 'reveal' || room.phase === 'done';
  const s = {
    index: room.step, total: room.acts.length, type: a.type, emoji: a.emoji, section: a.section,
    title: a.title, body: a.body, bullets: a.bullets, question: a.question, time: a.time,
    points: a.points, categories: a.categories, award: a.award, target: a.target, rules: a.rules, record: a.record,
    cols: a.cols, rows: a.rows, start: a.start, goal: a.goal, walls: a.walls, rankPoints: a.rankPoints,
  };
  if (a.options) {
    s.options = a.options.map((o) => {
      if (typeof o === 'string') return { text: o };
      if (a.type === 'sampler') return { ...o };
      return forHost || revealed ? { ...o } : { text: o.text };
    });
  }
  if (a.twist) s.twist = { title: a.twist.title, time: a.twist.time, text: forHost || room.twist ? a.twist.text : undefined };
  if (a.constraints && (forHost || room.twist)) s.constraints = a.constraints;
  if (forHost) s.note = a.note;
  if (forHost || revealed) {
    s.answer = a.answer;
    s.answerText = a.answerText;
    s.lesson = a.lesson;
    if (a.type === 'maze') s.shortest = G.shortestPath(mazeOf(a));
  }
  return s;
}

function optionCounts(a, answers) {
  return a.options.map((_, i) => Object.values(answers).filter((v) => v === i).length);
}

function results(room, forHost) {
  const a = current(room);
  if (!a) return null;
  const revealed = room.phase === 'reveal' || room.phase === 'done';
  const r = { answered: Object.keys(room.answers).length };
  const see = forHost || revealed;
  const named = (fn) => Object.entries(room.answers).map(([tok, v]) => {
    const p = room.players[tok];
    return { name: p ? p.name : '?', teamId: p ? p.teamId : null, ...fn(v) };
  });

  if (a.type === 'quiz' || a.type === 'poll' || a.type === 'sampler') {
    r.counts = optionCounts(a, room.answers);
    if (room.before) r.before = room.before;
  }
  if (a.type === 'decision' && forHost) {
    r.teams = Object.fromEntries(room.teams.map((t) => [t.id, teamChoice(room, t.id, a.options.length, (v) => v)]));
  }
  if (TEXT_TYPES.includes(a.type) && see) {
    r.submissions = named((text) => ({ text }));
    if (a.type === 'golf') {
      r.submissions.forEach((x) => { x.words = wordCount(x.text); x.verified = room.resolve.verify ? room.resolve.verify[x.name] : undefined; });
      r.submissions.sort((x, y) => x.words - y.words);
    }
  }
  if (a.type === 'guess' && see) {
    r.guesses = named((word) => ({ word }));
    r.word = room.resolve.word || null;
  }
  if (a.type === 'bet' && see) {
    r.teams = Object.fromEntries(room.teams.map((t) => [t.id, teamBet(room, t.id)]));
  }
  if (a.type === 'bet') r.outcome = room.resolve.outcome ?? null;
  if (a.type === 'sampler' && revealed) r.rolls = room.resolve.rolls || [];
  if (TEAM_GAMES.includes(a.type) && see) r.teamState = room.teamState;
  if (a.type === 'vote' && see) {
    r.tally = a.categories.map((_, ci) => {
      const t = {};
      Object.values(room.answers).forEach((v) => v && v[ci] && (t[v[ci]] = (t[v[ci]] || 0) + 1));
      return t;
    });
  }
  if (room.constraints && Object.keys(room.constraints).length) r.constraints = room.constraints;
  r.outcomeDetail = room.outcome;
  r.gains = room.gains[room.step] || {};
  r.awarded = room.awarded;
  return r;
}

function snapshot(room, forHost, playerToken) {
  const players = Object.entries(room.players).map(([tok, p]) => ({
    name: p.name, teamId: p.teamId, connected: p.connected, answered: tok in room.answers,
  }));
  const revealed = room.phase === 'reveal' || room.phase === 'done';
  const snap = {
    code: room.code, teams: room.teams, players, phase: room.phase, twist: room.twist, hostAway: !!room.hostAway,
    meeting: { id: room.meeting.id, title: room.meeting.title },
    step: publicStep(room, forHost), endsAt: room.endsAt, serverNow: Date.now(), total: room.acts.length,
  };
  snap.results = forHost || revealed ? results(room, forHost) : { answered: Object.keys(room.answers).length };
  if (playerToken) {
    const p = room.players[playerToken];
    if (p) {
      const a = current(room);
      snap.me = { name: p.name, teamId: p.teamId, answer: room.answers[playerToken], lastGain: p.lastGain || 0 };
      if (a && p.teamId) {
        if (a.type === 'decision') {
          snap.me.teamVotes = teamChoice(room, p.teamId, a.options.length, (v) => v);
          snap.me.teamSize = membersOf(room, p.teamId).length;
        }
        if (a.type === 'bet') { snap.me.teamBet = teamBet(room, p.teamId); snap.me.teamSize = membersOf(room, p.teamId).length; }
        if (TEAM_GAMES.includes(a.type)) snap.me.teamState = ensureTeamState(room, p.teamId);
        if (a.type === 'design' && room.twist && p.teamId in room.constraints) snap.me.constraint = a.constraints[room.constraints[p.teamId]];
        snap.me.teamGain = (room.gains[room.step] || {})[p.teamId] || 0;
      }
    } else snap.me = null;
  }
  if (forHost) snap.outline = room.acts.map((x) => ({ type: x.type, title: x.title, emoji: x.emoji, section: x.section }));
  return snap;
}

function broadcast(room) {
  for (const s of io.of('/').sockets.values()) {
    if (s.data.room !== room.code) continue;
    s.emit('state', s.data.isHost ? snapshot(room, true) : snapshot(room, false, s.data.token));
  }
}

/* ───────── scoring ─────────
   computeGains() works out this step's automatic points from scratch;
   applyGains() swaps them in for whatever this step gave before. */
function computeGains(room) {
  const a = current(room);
  const gains = {};
  const outcome = {};
  const give = (id, g) => { if (g) gains[id] = (gains[id] || 0) + g; };

  if (a.type === 'quiz') {
    for (const t of room.teams) {
      const ms = membersOf(room, t.id).filter(([tok]) => tok in room.answers);
      const right = ms.filter(([tok]) => room.answers[tok] === a.answer).length;
      const gain = ms.length && right * 2 > ms.length ? a.points || 1 : 0;
      outcome[t.id] = { right, answered: ms.length, gain };
      give(t.id, gain);
    }
  }
  if (a.type === 'decision') {
    for (const t of room.teams) {
      const { counts, choice } = teamChoice(room, t.id, a.options.length, (v) => v);
      const gain = choice === null ? 0 : a.options[choice].points;
      outcome[t.id] = { choice, counts, gain };
      give(t.id, gain);
    }
  }
  if (a.type === 'vote') {
    const tally = results(room, true).tally;
    outcome.winners = tally.map((t) => {
      const max = Math.max(0, ...Object.values(t));
      return max ? Object.keys(t).filter((id) => t[id] === max) : [];
    });
    outcome.winners.forEach((ids) => ids.forEach((id) => give(id, a.points || 1)));
  }
  if (a.type === 'guess' && room.resolve.word) {
    const w = normWord(room.resolve.word);
    for (const t of room.teams) {
      const hit = membersOf(room, t.id).some(([tok]) => normWord(room.answers[tok]) === w);
      outcome[t.id] = { hit };
      if (hit) give(t.id, a.points || 5);
    }
  }
  if (a.type === 'golf' && room.resolve.verify) {
    const best = {};
    for (const t of room.teams) {
      const words = membersOf(room, t.id)
        .filter(([tok, p]) => tok in room.answers && room.resolve.verify[p.name] === true)
        .map(([tok]) => wordCount(room.answers[tok]));
      if (words.length) best[t.id] = Math.min(...words);
    }
    const order = Object.entries(best).sort((x, y) => x[1] - y[1]);
    const pts = a.rankPoints || [5, 3, 2, 1];
    order.forEach(([id, w]) => {
      const rank = order.findIndex(([, v]) => v === w); // ties share the better rank
      outcome[id] = { words: w, rank: rank + 1 };
      give(id, pts[rank] ?? pts[pts.length - 1]);
    });
  }
  if (a.type === 'bet' && Number.isInteger(room.resolve.outcome)) {
    const prev = room.gains[room.step] || {};
    for (const t of room.teams) {
      const { choice, stake } = teamBet(room, t.id);
      if (choice === null) continue;
      const before = t.score - (prev[t.id] || 0);
      const gain = choice === room.resolve.outcome ? stake : -Math.min(stake, Math.max(0, before));
      outcome[t.id] = { choice, stake, gain };
      give(t.id, gain);
    }
  }
  if (a.type === 'maze') {
    const shortest = G.shortestPath(mazeOf(a));
    for (const t of room.teams) {
      const st = room.teamState[t.id];
      if (!st || !st.done) continue;
      const moves = st.path.length - 1;
      const isShortest = shortest && moves === shortest.length - 1;
      outcome[t.id] = { moves, explored: st.explored.length, shortest: isShortest };
      give(t.id, (a.validPoints || 5) + (isShortest ? a.shortestPoints || 2 : 0));
    }
  }
  if (a.type === 'ttt') {
    for (const t of room.teams) {
      const st = room.teamState[t.id];
      if (!st) continue;
      const drew = st.best === 'draw' || st.best === 'win';
      outcome[t.id] = { best: st.best, predRight: st.predRight };
      give(t.id, (drew ? a.drawPoints || 5 : 0) + (st.predRight > 0 ? a.predictPoints || 3 : 0));
    }
  }
  return { gains, outcome };
}

function applyGains(room) {
  const a = current(room);
  if (!a) return;
  const { gains, outcome } = computeGains(room);
  const prev = room.gains[room.step] || {};
  Object.entries(prev).forEach(([id, g]) => addPoints(room, id, -g));
  Object.entries(gains).forEach(([id, g]) => addPoints(room, id, g));
  room.gains[room.step] = gains;
  room.outcome = outcome;
  for (const p of Object.values(room.players)) p.lastGain = gains[p.teamId] || 0;
}

function rollDie(room) {
  const a = current(room);
  const roll = 1 + Math.floor(Math.random() * 6);
  const pick = a.options.findIndex((o) => o.faces.includes(roll));
  room.resolve.rolls = [...(room.resolve.rolls || []), { roll, pick }];
}

function reveal(room) {
  if (room.phase !== 'open') return;
  clearTimeout(room.timer);
  const a = current(room);
  if (a.type === 'sampler') rollDie(room);
  if (!(a.type === 'poll' && room.twist)) applyGains(room);
  room.phase = 'reveal';
  room.endsAt = null;
  broadcast(room);
}

function armTimer(room, seconds, auto) {
  clearTimeout(room.timer);
  room.endsAt = seconds ? Date.now() + seconds * 1000 : null;
  if (room.endsAt && auto) room.timer = setTimeout(() => reveal(room), seconds * 1000 + 300);
}

function goTo(room, idx) {
  clearTimeout(room.timer);
  if (idx >= room.acts.length) {
    room.phase = 'done';
    broadcast(room);
    return;
  }
  room.step = Math.max(0, idx);
  resetStep(room);
  const a = current(room);
  const interactive = INTERACTIVE.includes(a.type);
  room.phase = interactive ? 'open' : 'reveal';
  room.startedAt = Date.now();
  if (TEAM_GAMES.includes(a.type)) room.teams.forEach((t) => ensureTeamState(room, t.id));
  if (interactive) armTimer(room, a.time, AUTO_REVEAL_ON_TIMER.includes(a.type));
  broadcast(room);
}

function twist(room) {
  const a = current(room);
  if (!a || !a.twist || room.twist) return;
  if (a.type === 'poll') room.before = optionCounts(a, room.answers);
  if (a.type === 'design') {
    const off = Math.floor(Math.random() * a.constraints.length);
    room.teams.forEach((t, i) => (room.constraints[t.id] = (i + off) % a.constraints.length));
  }
  room.twist = true;
  room.phase = 'open';
  armTimer(room, a.twist.time, a.type === 'poll');
  broadcast(room);
}

/* ───────── closing a room when the host leaves ───────── */
const HOST_GRACE_MS = 10000; // lets the host refresh the page without ending the game
const hostSockets = (room) => [...io.of('/').sockets.values()].filter((s) => s.data.room === room.code && s.data.isHost);
function closeRoom(room, reason) {
  clearTimeout(room.timer);
  clearTimeout(room.hostTimer);
  for (const s of io.of('/').sockets.values()) {
    if (s.data.room !== room.code) continue;
    if (!s.data.isHost) s.emit('room:closed', { reason });
    s.data.room = null;
  }
  rooms.delete(room.code);
}
function hostBack(room) {
  clearTimeout(room.hostTimer);
  room.hostAway = false;
}

/* ───────── sockets ───────── */
io.on('connection', (socket) => {
  const room = () => rooms.get(socket.data.room);
  const isHost = () => socket.data.isHost && room();

  socket.on('host:create', (opts, cb) => {
    const t = token();
    const r = createRoom(t, opts && opts.meetingId);
    Object.assign(socket.data, { room: r.code, isHost: true });
    cb && cb({ ok: true, code: r.code, hostToken: t });
    broadcast(r);
  });

  socket.on('host:resume', ({ code, hostToken } = {}, cb) => {
    const r = rooms.get(String(code || '').toUpperCase());
    if (!r || r.hostToken !== hostToken) return cb && cb({ ok: false });
    Object.assign(socket.data, { room: r.code, isHost: true });
    hostBack(r);
    cb && cb({ ok: true, code: r.code });
    broadcast(r);
  });

  socket.on('player:join', ({ code, name, playerToken } = {}, cb) => {
    const r = rooms.get(String(code || '').trim().toUpperCase());
    if (!r) return cb && cb({ ok: false, error: 'No room with that code. Check with your club lead!' });
    let tok = playerToken && r.players[playerToken] ? playerToken : null;
    if (!tok) {
      const clean = String(name || '').trim().slice(0, 18);
      if (!clean) return cb && cb({ ok: false, error: 'Pick a name first.' });
      if (Object.values(r.players).some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
        return cb && cb({ ok: false, error: 'Someone already has that name. Try another!' });
      }
      tok = token();
      r.players[tok] = { name: clean, teamId: null, connected: true, lastGain: 0 };
    }
    r.players[tok].connected = true;
    Object.assign(socket.data, { room: r.code, isHost: false, token: tok });
    cb && cb({ ok: true, code: r.code, playerToken: tok });
    broadcast(r);
  });

  socket.on('player:team', (teamId) => {
    const r = room();
    if (!r || socket.data.isHost) return;
    const p = r.players[socket.data.token];
    if (p && r.teams.some((t) => t.id === teamId)) {
      p.teamId = teamId;
      broadcast(r);
    }
  });

  socket.on('player:answer', (ans) => {
    const r = room();
    if (!r || socket.data.isHost || r.phase !== 'open') return;
    const a = current(r);
    const tok = socket.data.token;
    const p = r.players[tok];
    if (!p) return;
    if (['quiz', 'poll', 'decision', 'sampler'].includes(a.type)) {
      const changeable = a.type === 'decision' || (a.type === 'poll' && r.twist);
      if (tok in r.answers && !changeable) return;
      if (!Number.isInteger(ans) || ans < 0 || ans >= a.options.length) return;
      r.answers[tok] = ans;
    } else if (TEXT_TYPES.includes(a.type)) {
      const text = String(ans || '').trim().slice(0, 500);
      if (!text) return;
      r.answers[tok] = text;
    } else if (a.type === 'guess') {
      if (tok in r.answers) return;
      const w = normWord(ans);
      if (!w) return;
      r.answers[tok] = w.slice(0, 30);
    } else if (a.type === 'bet') {
      const { pick, stake } = ans || {};
      if (![0, 1].includes(pick) || ![1, 2, 3].includes(stake)) return;
      r.answers[tok] = { pick, stake };
    } else if (a.type === 'vote') {
      const { cat, teamId } = ans || {};
      if (!Number.isInteger(cat) || cat < 0 || cat >= a.categories.length) return;
      if (teamId === p.teamId || !r.teams.some((t) => t.id === teamId)) return;
      r.answers[tok] = { ...(r.answers[tok] || {}), [cat]: teamId };
    } else return;
    r.answerTimes[tok] = Date.now();
    broadcast(r);
    const online = Object.values(r.players).filter((x) => x.connected).length;
    if (AUTO_REVEAL_WHEN_ALL_IN.includes(a.type) && !(a.type === 'poll' && r.twist) && Object.keys(r.answers).length >= online) {
      setTimeout(() => reveal(r), 700);
    }
  });

  // moves in the team games (maze, tic-tac-toe)
  socket.on('player:act', (act) => {
    const r = room();
    if (!r || socket.data.isHost || r.phase !== 'open' || !act) return;
    const a = current(r);
    const p = r.players[socket.data.token];
    if (!p || !p.teamId || !TEAM_GAMES.includes(a.type)) return;
    const st = ensureTeamState(r, p.teamId);
    if (a.type === 'maze') G.mazeAct(mazeOf(a), st, act);
    else G.tttAct(st, act);
    st.by = p.name;
    broadcast(r);
  });

  /* host controls */
  socket.on('host:teams', (n) => {
    const r = isHost();
    if (!r || r.step >= 0) return;
    r.teams = makeTeams(Math.max(2, Math.min(TEAM_PRESETS.length, n | 0)));
    Object.values(r.players).forEach((p) => { if (!r.teams.some((t) => t.id === p.teamId)) p.teamId = null; });
    broadcast(r);
  });
  socket.on('host:renameTeam', ({ teamId, name } = {}) => {
    const r = isHost();
    const t = r && r.teams.find((x) => x.id === teamId);
    const clean = String(name || '').trim().slice(0, 20);
    if (t && clean) { t.name = clean; broadcast(r); }
  });
  socket.on('host:shuffle', () => {
    const r = isHost();
    if (!r) return;
    Object.values(r.players).sort(() => Math.random() - 0.5).forEach((p, i) => (p.teamId = r.teams[i % r.teams.length].id));
    broadcast(r);
  });
  socket.on('host:kick', (name) => {
    const r = isHost();
    if (!r) return;
    for (const [tok, p] of Object.entries(r.players)) if (p.name === name) delete r.players[tok];
    for (const s of io.of('/').sockets.values()) {
      if (s.data.room === r.code && !s.data.isHost && !r.players[s.data.token]) s.emit('kicked');
    }
    broadcast(r);
  });
  socket.on('host:next', () => {
    const r = isHost();
    if (!r) return;
    if (r.phase === 'open') return reveal(r);
    if (r.phase === 'lobby') return goTo(r, 0);
    goTo(r, r.step + 1);
  });
  socket.on('host:prev', () => { const r = isHost(); if (r && r.step > 0) goTo(r, r.step - 1); });
  socket.on('host:goto', (i) => { const r = isHost(); if (r) goTo(r, i | 0); });
  socket.on('host:twist', () => { const r = isHost(); if (r) twist(r); });
  socket.on('host:addTime', (sec) => {
    const r = isHost();
    if (!r || r.phase !== 'open' || !r.endsAt) return;
    const a = current(r);
    const left = Math.max(0, (r.endsAt - Date.now()) / 1000) + (sec | 0);
    armTimer(r, left, AUTO_REVEAL_ON_TIMER.includes(a.type));
    broadcast(r);
  });
  // the host settles a round: the model's word, which prompts worked, what the AI did, or another die roll
  socket.on('host:resolve', (data = {}) => {
    const r = isHost();
    const a = r && current(r);
    if (!a || r.phase !== 'reveal') return;
    if (a.type === 'guess' && typeof data.word === 'string') r.resolve.word = normWord(data.word) || null;
    else if (a.type === 'golf' && typeof data.name === 'string') {
      r.resolve.verify = r.resolve.verify || {};
      if (data.pass === null) delete r.resolve.verify[data.name];
      else r.resolve.verify[data.name] = !!data.pass;
    } else if (a.type === 'bet' && [0, 1].includes(data.outcome)) r.resolve.outcome = data.outcome;
    else if (a.type === 'sampler' && data.reroll) rollDie(r);
    else return;
    applyGains(r);
    broadcast(r);
  });
  socket.on('host:award', ({ teamId, points } = {}) => {
    const r = isHost();
    if (!r || !r.teams.some((x) => x.id === teamId)) return;
    points = Math.max(-100, Math.min(100, points | 0));
    addPoints(r, teamId, points);
    r.awarded[teamId] = (r.awarded[teamId] || 0) + points;
    broadcast(r);
  });
  socket.on('host:restart', () => {
    const r = isHost();
    if (!r) return;
    clearTimeout(r.timer);
    r.teams.forEach((t) => (t.score = 0));
    r.gains = {};
    r.awards = {};
    r.step = -1;
    r.phase = 'lobby';
    resetStep(r);
    broadcast(r);
  });
  socket.on('host:end', () => {
    const r = isHost();
    if (r) closeRoom(r, 'The host ended the game.');
  });

  socket.on('disconnect', () => {
    const r = room();
    if (!r) return;
    if (socket.data.isHost) {
      if (hostSockets(r).some((s) => s.id !== socket.id)) return;
      r.hostAway = true;
      broadcast(r);
      r.hostTimer = setTimeout(() => {
        if (rooms.get(r.code) === r && r.hostAway) closeRoom(r, 'The host left the game.');
      }, HOST_GRACE_MS);
      return;
    }
    const p = r.players[socket.data.token];
    if (p) { p.connected = false; broadcast(r); }
  });
});

setInterval(() => {
  const cutoff = Date.now() - 12 * 3600 * 1000;
  for (const [code, r] of rooms) if (r.createdAt < cutoff) rooms.delete(code);
}, 3600 * 1000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`AI Club Arena running on http://localhost:${PORT}`));
