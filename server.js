const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const ACTIVITIES = require('./activities');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(path.join(__dirname, 'public')));
app.get('/healthz', (_, res) => res.send('ok'));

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
const INTERACTIVE = ['quiz', 'poll', 'decision', 'challenge', 'design', 'vote'];
const TEXT_TYPES = ['challenge', 'design'];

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

function createRoom(hostToken) {
  const room = {
    code: newCode(), hostToken, teams: makeTeams(4), players: {},
    step: -1, phase: 'lobby', createdAt: Date.now(),
    gains: {}, // step -> { teamId: points } from auto-scoring, so revisiting a step never double-counts
    awards: {}, // step -> { teamId: points } given by the host
  };
  resetStep(room);
  rooms.set(room.code, room);
  return room;
}
function resetStep(room) {
  room.answers = {};
  room.answerTimes = {};
  room.awarded = room.awards ? (room.awards[room.step] = room.awards[room.step] || {}) : {};
  room.twist = false;
  room.before = null;
  room.constraints = {};
  room.outcome = null;
  room.endsAt = null;
  Object.values(room.players).forEach((p) => (p.lastGain = 0));
}

const current = (room) => (room.step >= 0 ? ACTIVITIES[room.step] : null);
const optText = (o) => (typeof o === 'string' ? o : o.text);
const membersOf = (room, teamId) => Object.entries(room.players).filter(([, p]) => p.teamId === teamId);
const addPoints = (room, teamId, pts) => {
  const t = room.teams.find((x) => x.id === teamId);
  if (t) t.score += pts;
};

/* ───────── what each client may see ───────── */
function publicStep(room, forHost) {
  const a = current(room);
  if (!a) return null;
  const revealed = room.phase === 'reveal' || room.phase === 'done';
  const s = {
    index: room.step, total: ACTIVITIES.length, type: a.type, emoji: a.emoji, section: a.section,
    title: a.title, body: a.body, bullets: a.bullets, question: a.question, time: a.time,
    points: a.points, categories: a.categories, award: a.award,
  };
  if (a.options) {
    s.options = a.options.map((o) => {
      if (typeof o === 'string') return { text: o };
      return forHost || revealed ? { ...o } : { text: o.text };
    });
  }
  if (a.twist) s.twist = { title: a.twist.title, time: a.twist.time, text: forHost || room.twist ? a.twist.text : undefined };
  if (a.constraints && (forHost || room.twist)) s.constraints = a.constraints;
  if (forHost) s.note = a.note;
  if (forHost || revealed) {
    s.answer = a.answer;
    s.lesson = a.lesson;
  }
  return s;
}

function optionCounts(room, a, answers) {
  return a.options.map((_, i) => Object.values(answers).filter((v) => v === i).length);
}

function teamDecisionVotes(room, a, teamId) {
  const counts = a.options.map(() => 0);
  const first = a.options.map(() => Infinity);
  for (const [tok, p] of membersOf(room, teamId)) {
    const v = room.answers[tok];
    if (v === undefined) continue;
    counts[v]++;
    first[v] = Math.min(first[v], room.answerTimes[tok]);
  }
  const max = Math.max(...counts);
  if (max === 0) return { counts, choice: null };
  // tie -> whichever tied option was picked first
  let choice = null;
  counts.forEach((c, i) => { if (c === max && (choice === null || first[i] < first[choice])) choice = i; });
  return { counts, choice };
}

function results(room, forHost) {
  const a = current(room);
  if (!a) return null;
  const r = { answered: Object.keys(room.answers).length };
  const revealed = room.phase === 'reveal' || room.phase === 'done';
  if (a.type === 'quiz' || a.type === 'poll') {
    r.counts = optionCounts(room, a, room.answers);
    if (room.before) r.before = room.before;
  }
  if (a.type === 'decision' && forHost) {
    r.teams = Object.fromEntries(room.teams.map((t) => [t.id, teamDecisionVotes(room, a, t.id)]));
  }
  if (TEXT_TYPES.includes(a.type)) {
    r.submissions = Object.entries(room.answers).map(([tok, text]) => {
      const p = room.players[tok];
      return { name: p ? p.name : '?', teamId: p ? p.teamId : null, text };
    });
  }
  if (a.type === 'vote' && (forHost || revealed)) {
    r.tally = a.categories.map((_, ci) => {
      const t = {};
      Object.values(room.answers).forEach((v) => v && v[ci] && (t[v[ci]] = (t[v[ci]] || 0) + 1));
      return t;
    });
  }
  if (room.constraints && Object.keys(room.constraints).length) r.constraints = room.constraints;
  r.outcome = room.outcome;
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
    step: publicStep(room, forHost), endsAt: room.endsAt, serverNow: Date.now(), total: ACTIVITIES.length,
  };
  snap.results = forHost || revealed ? results(room, forHost) : { answered: Object.keys(room.answers).length };
  if (playerToken) {
    const p = room.players[playerToken];
    if (p) {
      snap.me = { name: p.name, teamId: p.teamId, answer: room.answers[playerToken], lastGain: p.lastGain || 0 };
      const a = current(room);
      if (a && a.type === 'decision' && p.teamId) {
        snap.me.teamVotes = teamDecisionVotes(room, a, p.teamId);
        snap.me.teamSize = membersOf(room, p.teamId).length;
      }
      if (a && a.type === 'design' && room.twist && p.teamId in room.constraints) {
        snap.me.constraint = a.constraints[room.constraints[p.teamId]];
      }
    } else snap.me = null;
  }
  if (forHost) snap.outline = ACTIVITIES.map((x) => ({ type: x.type, title: x.title, emoji: x.emoji, section: x.section }));
  return snap;
}

function broadcast(room) {
  for (const [, s] of io.of('/').sockets) {
    if (s.data.room !== room.code) continue;
    s.emit('state', s.data.isHost ? snapshot(room, true) : snapshot(room, false, s.data.token));
  }
}

/* ───────── scoring ───────── */
function score(room) {
  const a = current(room);
  if (!a || room.outcome) return;
  // undo this step's earlier auto-score if the host came back to it
  const prevGains = room.gains[room.step] || {};
  Object.entries(prevGains).forEach(([id, g]) => addPoints(room, id, -g));
  const gains = (room.gains[room.step] = {});
  const give = (id, g) => { if (g) { addPoints(room, id, g); gains[id] = (gains[id] || 0) + g; } };
  const outcome = {};
  if (a.type === 'quiz') {
    // team earns the points if most of its members who answered were right
    for (const t of room.teams) {
      const ms = membersOf(room, t.id).filter(([tok]) => tok in room.answers);
      const right = ms.filter(([tok]) => room.answers[tok] === a.answer).length;
      const gain = ms.length && right * 2 > ms.length ? a.points || 1 : 0;
      outcome[t.id] = { right, answered: ms.length, gain };
      give(t.id, gain);
      membersOf(room, t.id).forEach(([, p]) => (p.lastGain = gain));
    }
  }
  if (a.type === 'decision') {
    for (const t of room.teams) {
      const { counts, choice } = teamDecisionVotes(room, a, t.id);
      const gain = choice === null ? 0 : a.options[choice].points;
      outcome[t.id] = { choice, counts, gain };
      give(t.id, gain);
      membersOf(room, t.id).forEach(([, p]) => (p.lastGain = gain));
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
  room.outcome = outcome;
}

function reveal(room) {
  if (room.phase !== 'open') return;
  clearTimeout(room.timer);
  const a = current(room);
  if (!(a.type === 'poll' && room.twist)) score(room);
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
  if (idx >= ACTIVITIES.length) {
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
  if (interactive) armTimer(room, a.time, !TEXT_TYPES.includes(a.type));
  broadcast(room);
}

function twist(room) {
  const a = current(room);
  if (!a || !a.twist || room.twist) return;
  if (a.type === 'poll') {
    room.before = optionCounts(room, a, room.answers);
  }
  if (a.type === 'design') {
    // deal constraint cards round-robin from a random start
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
function hostSockets(room) {
  return [...io.of('/').sockets.values()].filter((s) => s.data.room === room.code && s.data.isHost);
}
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
  if (!room.hostAway) return;
  clearTimeout(room.hostTimer);
  room.hostAway = false;
}

/* ───────── sockets ───────── */
io.on('connection', (socket) => {
  const room = () => rooms.get(socket.data.room);
  const isHost = () => socket.data.isHost && room();

  socket.on('host:create', (_, cb) => {
    const t = token();
    const r = createRoom(t);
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
    if (a.type === 'quiz' || a.type === 'poll' || a.type === 'decision') {
      const changeable = a.type === 'decision' || (a.type === 'poll' && r.twist);
      if (tok in r.answers && !changeable) return;
      if (!Number.isInteger(ans) || ans < 0 || ans >= a.options.length) return;
      r.answers[tok] = ans;
    } else if (TEXT_TYPES.includes(a.type)) {
      const text = String(ans || '').trim().slice(0, 500);
      if (!text) return;
      r.answers[tok] = text;
    } else if (a.type === 'vote') {
      const { cat, teamId } = ans || {};
      if (!Number.isInteger(cat) || cat < 0 || cat >= a.categories.length) return;
      if (teamId === p.teamId || !r.teams.some((t) => t.id === teamId)) return;
      r.answers[tok] = { ...(r.answers[tok] || {}), [cat]: teamId };
    } else return;
    r.answerTimes[tok] = Date.now();
    broadcast(r);
    // everyone answered a quiz / first poll -> reveal
    const online = Object.values(r.players).filter((x) => x.connected).length;
    if ((a.type === 'quiz' || (a.type === 'poll' && !r.twist)) && Object.keys(r.answers).length >= online) {
      setTimeout(() => reveal(r), 700);
    }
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
    for (const [, s] of io.of('/').sockets) {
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
    armTimer(r, left, !TEXT_TYPES.includes(a.type));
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
    if (r && socket.data.isHost) {
      if (hostSockets(r).some((s) => s.id !== socket.id)) return;
      r.hostAway = true;
      broadcast(r);
      r.hostTimer = setTimeout(() => {
        if (rooms.get(r.code) === r && r.hostAway) closeRoom(r, 'The host left the game.');
      }, HOST_GRACE_MS);
      return;
    }
    if (!r) return;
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
