/* AI Club Arena — client */
const socket = io();
const $app = document.getElementById('app');
const SHAPES = ['▲', '◆', '●', '■'];
const LETTERS = ['A', 'B', 'C', 'D'];
const store = {
  get: (k) => { try { return JSON.parse(localStorage.getItem('aica:' + k)); } catch { return null; } },
  set: (k, v) => localStorage.setItem('aica:' + k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem('aica:' + k),
};

let role = null; // 'host' | 'player' | null
let S = null;
let clockOffset = 0;
let draft = '';
let lastKey = '';
let pendingRender = false;
let endArmed = false;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const team = (id) => S && S.teams.find((t) => t.id === id);
const now = () => Date.now() + clockOffset;
const secsLeft = () => (S && S.endsAt ? Math.max(0, Math.ceil((S.endsAt - now()) / 1000)) : null);
const timeTotal = () => (S.twist && S.step.twist ? S.step.twist.time : S.step.time) || 1;
const signed = (n) => (n > 0 ? '+' + n : String(n));
const pts = (n) => `${signed(n)} pt${Math.abs(n) === 1 ? '' : 's'}`;
const teamBadge = (t) => (t ? `<span class="tbadge" style="--tc:${t.color}">${t.emoji} ${esc(t.name)}</span>` : '');

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ─────────── boot ─────────── */
function boot() {
  const params = new URLSearchParams(location.search);
  const host = store.get('host');
  const player = store.get('player');
  if (location.hash === '#host' && host) {
    socket.emit('host:resume', host, (r) => { if (r.ok) role = 'host'; else { store.del('host'); renderHome(); } });
    return;
  }
  if (player && (!params.get('code') || params.get('code').toUpperCase() === player.code)) {
    socket.emit('player:join', { code: player.code, playerToken: player.playerToken }, (r) => {
      if (r.ok) role = 'player'; else { store.del('player'); renderHome(params.get('code')); }
    });
    return;
  }
  renderHome(params.get('code'));
}
socket.on('connect', () => { if (role) boot(); });

socket.on('state', (st) => {
  clockOffset = st.serverNow - Date.now();
  const prev = S;
  S = st;
  if (prev && prev.phase === 'open' && st.phase === 'reveal' && st.step) {
    if (role === 'player' && st.me && st.me.lastGain > 0) confetti(90);
    if (role === 'host' && ['quiz', 'decision', 'vote'].includes(st.step.type)) confetti(110);
  }
  if (st.step && st.step.type === 'leaderboard' && (!prev || !prev.step || prev.step.index !== st.step.index) && st.step.index === st.total - 1) confetti(220);
  if (st.phase === 'done' && (!prev || prev.phase !== 'done')) confetti(260);
  if (prev && !prev.twist && st.twist) toast('🎲 ' + (st.step.twist.title || 'Twist!'));
  const key = `${st.step ? st.step.index : -1}:${st.twist}`;
  if (key !== lastKey) { draft = ''; lastKey = key; tttPending = null; }
  if (role === 'player' && prev && prev.phase === 'reveal' && st.phase === 'reveal' && st.me && prev.me && st.me.teamGain > (prev.me.teamGain || 0)) confetti(90);
  if (role === 'player' && prev && prev.phase === 'open' && st.phase === 'open' && st.me && st.me.teamState && prev.me && prev.me.teamState) {
    const a = prev.me.teamState, b = st.me.teamState;
    if ((b.done && !a.done) || (b.status && b.status !== 'playing' && a.status === 'playing' && b.status !== 'loss')) confetti(90);
  }
  render();
});
socket.on('room:closed', ({ reason } = {}) => {
  store.del('player');
  role = null;
  S = null;
  renderHome();
  toast('👋 ' + (reason || 'The game has ended.'));
});
socket.on('kicked', () => { store.del('player'); role = null; S = null; renderHome(); toast('You were removed from the room.'); });

function render() {
  const ae = document.activeElement;
  if (ae && (ae.isContentEditable || ae.dataset.keep)) { pendingRender = true; return; }
  if (role === 'host') renderHost();
  else if (role === 'player') renderPlayer();
}

/* ─────────── home ─────────── */
function renderHome(code) {
  document.body.classList.remove('host-mode');
  role = null;
  history.replaceState(null, '', location.pathname + (code ? '?code=' + code : ''));
  const lastName = store.get('name') || '';
  $app.innerHTML = `
  <div class="home">
    <div class="logo fade-in">
      <div class="bot">🤖</div>
      <h1>AI Club Arena</h1>
      <p>Team up, make the calls, build the future of AI.</p>
    </div>
    <div class="home-cards">
      <form class="card fade-in" id="joinForm" style="animation-delay:.08s">
        <h2>🎮 Join a game</h2>
        <input class="input code-input" id="code" maxlength="4" placeholder="CODE" autocomplete="off" value="${esc(code || '')}" />
        <input class="input" id="name" maxlength="18" placeholder="Your name" autocomplete="off" value="${esc(lastName)}" />
        <div class="err" id="err"></div>
        <button class="btn lg" type="submit">Let's go →</button>
      </form>
      <div class="card fade-in" style="animation-delay:.16s">
        <h2>🎤 Host a game</h2>
        <p class="muted" style="margin:0;line-height:1.5">For club leads. Pick a meeting, put the room on the projector and guide everyone through it.</p>
        <div class="meetings" id="meetings"><span class="muted">Loading meetings…</span></div>
      </div>
    </div>
  </div>`;
  const codeEl = document.getElementById('code');
  (code ? document.getElementById('name') : codeEl).focus();
  codeEl.addEventListener('input', () => (codeEl.value = codeEl.value.toUpperCase().replace(/[^A-Z]/g, '')));
  document.getElementById('joinForm').onsubmit = (e) => {
    e.preventDefault();
    const c = codeEl.value.trim();
    const name = document.getElementById('name').value.trim();
    const err = document.getElementById('err');
    if (c.length !== 4) return (err.textContent = 'Room codes are 4 letters.');
    if (!name) return (err.textContent = 'Pick a name first.');
    store.set('name', name);
    socket.emit('player:join', { code: c, name }, (r) => {
      if (!r.ok) return (err.textContent = r.error);
      store.set('player', { code: r.code, playerToken: r.playerToken });
      role = 'player';
      history.replaceState(null, '', location.pathname + '?code=' + r.code);
    });
  };
  fetch('/api/meetings').then((r) => r.json()).then((list) => {
    const box = document.getElementById('meetings');
    if (!box) return;
    box.innerHTML = list.map((m) => `
      <button class="meeting" data-meeting="${esc(m.id)}"><span class="me-emoji">${m.emoji}</span>
        <span><b>${esc(m.title)}</b><small>${esc(m.subtitle)}</small></span><span class="go">Host ▶</span></button>`).join('');
    box.querySelectorAll('[data-meeting]').forEach((b) => (b.onclick = () => {
      socket.emit('host:create', { meetingId: b.dataset.meeting }, (r) => {
        store.set('host', { code: r.code, hostToken: r.hostToken });
        role = 'host';
        history.replaceState(null, '', location.pathname + '#host');
      });
    }));
  }).catch(() => { const box = document.getElementById('meetings'); if (box) box.innerHTML = '<span class="err">Could not load meetings. Refresh to try again.</span>'; });
}

/* ═════════════════ PLAYER ═════════════════ */
function renderPlayer() {
  document.body.classList.remove('host-mode');
  const me = S.me;
  if (!me) return;
  const t = team(me.teamId);
  const top = `
    <div class="p-top">
      <div class="me">
        <div class="avatar" style="background:${t ? t.color + '33' : 'var(--panel-2)'}">${t ? t.emoji : '🙂'}</div>
        <div><div>${esc(me.name)}</div><div class="muted" style="font-size:13px;font-weight:500">${t ? esc(t.name) : 'No team yet'}</div></div>
      </div>
      <div style="display:flex;gap:8px">
        ${S.step ? `<span class="pill">${S.step.index + 1}/${S.total}</span>` : ''}
        ${t ? `<span class="pill">⭐ ${t.score}</span>` : ''}
      </div>
    </div>`;
  let body;
  if (S.phase === 'lobby') body = playerLobby(me);
  else if (S.phase === 'done') body = playerDone(me);
  else body = playerStep(me);
  const keepFocus = document.activeElement && document.activeElement.id === 'resp';
  const away = S.hostAway ? '<div class="host-away">📡 The host lost connection. Hang tight…</div>' : '';
  $app.innerHTML = `<div class="player">${top}${away}<div class="p-body">${body}</div></div>`;
  wirePlayer(keepFocus);
}

function playerLobby(me) {
  const counts = {};
  S.players.forEach((p) => p.teamId && (counts[p.teamId] = (counts[p.teamId] || 0) + 1));
  return `
    <div class="center fade-in">
      <div class="big-emoji">${me.teamId ? '✅' : '👋'}</div>
      <h2 style="font-size:28px;margin-top:10px">${me.teamId ? "You're in! Waiting for the host…" : 'Pick your team'}</h2>
      <p class="muted">${S.players.length} player${S.players.length === 1 ? '' : 's'} in room <b>${S.code}</b>${me.teamId ? ' · you can still switch' : ''}</p>
    </div>
    <div class="team-pick">
      ${S.teams.map((t, i) => `
        <button class="team-card fade-in ${me.teamId === t.id ? 'sel' : ''}" style="--tc:${t.color};animation-delay:${i * 0.04}s" data-team="${t.id}">
          <span class="te">${t.emoji}</span><span class="tn">${esc(t.name)}</span>
          <span class="tm">${counts[t.id] || 0} member${counts[t.id] === 1 ? '' : 's'}</span>
        </button>`).join('')}
    </div>`;
}

function timerBar() {
  if (!S.endsAt || S.phase !== 'open') return '';
  const left = secsLeft();
  return `<div class="timer-bar ${left <= 5 ? 'low' : ''}" data-timerbar><div style="width:${(left / timeTotal()) * 100}%"></div></div>`;
}

function statusCard(kind, emoji, title, sub) {
  return `<div class="card status-big ${kind} pop"><div class="big-emoji" style="font-size:58px">${emoji}</div><div class="display">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
}

function playerStep(me) {
  const s = S.step;
  if (!s) return '';
  const myTeam = team(me.teamId);
  if (s.type === 'info') {
    return `<div class="center fade-in">
      ${s.section ? `<span class="pill">${esc(s.section)}</span>` : ''}
      <div class="big-emoji" style="margin-top:14px">${s.emoji || '✨'}</div>
      <h1 style="font-size:30px;margin:12px 0 8px">${esc(s.title)}</h1>
      ${s.body ? `<p class="muted" style="font-size:17px;line-height:1.5">${esc(s.body)}</p>` : ''}</div>
      ${s.bullets ? `<ul class="bullets small">${s.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
      <div class="center"><span class="pill">👀 Eyes on the big screen</span></div>`;
  }
  if (s.type === 'leaderboard') return `<h2 class="center">${s.emoji || '🏆'} ${esc(s.title)}</h2>${board(false)}`;

  const twistCard = s.twist && S.twist && s.twist.text ? `<div class="card twist-card pop"><b>🎲 ${esc(s.twist.title)}</b><div>${esc(s.twist.text)}</div></div>` : '';
  const head = `<div class="center"><span class="pill">${s.emoji || ''} ${esc(s.section || s.title)}</span></div>${timerBar()}${twistCard}<div class="question fade-in">${esc(s.question)}</div>`;
  const open = S.phase === 'open';
  if (ARENA_TYPES.includes(s.type)) return arenaPlayer(s, me, head);

  if (s.type === 'quiz' || s.type === 'poll') {
    const picked = me.answer;
    const changeable = s.type === 'poll' && S.twist;
    if (open && (picked === undefined || changeable)) {
      return head + `<div class="options">${s.options.map((o, i) => `
        <button class="opt o${i} pop ${picked === i ? 'picked' : ''}" style="animation-delay:${i * 0.05}s" data-opt="${i}"><span class="shape">${SHAPES[i]}</span>${esc(o.text)}</button>`).join('')}</div>
        ${changeable && picked !== undefined ? '<div class="center muted">Tap another corner to switch.</div>' : ''}`;
    }
    if (open) {
      return head + statusCard('', '🔒', 'Locked in!', `${S.results.answered}/${S.players.length} answered`) +
        `<div class="options">${s.options.map((o, i) => `<div class="opt o${i} ${i === picked ? 'picked' : 'dim'}"><span class="shape">${SHAPES[i]}</span>${esc(o.text)}</div>`).join('')}</div>`;
    }
    if (s.type === 'poll') return head + pollBars(S.results.counts, s.options, picked, S.results.before);
    const right = picked === s.answer;
    const ans = `Answer: <b>${esc(s.options[s.answer].text)}</b>`;
    const teamLine = me.lastGain > 0 ? `${myTeam ? myTeam.emoji : ''} Your team scored ${pts(me.lastGain)}` : 'Your team did not score this one';
    return head + statusCard(right ? 'good' : 'bad', right ? '🎉' : picked === undefined ? '⏰' : '😬',
      right ? 'Correct!' : picked === undefined ? "Time's up" : 'Not quite', `${right ? '' : ans + '<br>'}${teamLine}`);
  }

  if (s.type === 'decision') {
    const tv = me.teamVotes;
    if (!me.teamId) return head + statusCard('', '🙋', 'Join a team to vote', 'Ask the host to put you on a team.');
    if (open) {
      const tally = tv ? `<div class="team-tally"><span>${myTeam.emoji} Team vote</span>${s.options.map((o, i) => `<span class="tv ${tv.choice === i ? 'lead' : ''}">${LETTERS[i]} <b>${tv.counts[i]}</b></span>`).join('')}<span class="muted">of ${me.teamSize}</span></div>` : '';
      return head + `<div class="dec-opts">${s.options.map((o, i) => `
        <button class="dec-opt pop ${me.answer === i ? 'picked' : ''}" style="animation-delay:${i * 0.05}s" data-opt="${i}">
          <span class="letter">${LETTERS[i]}</span><span>${esc(o.text)}</span></button>`).join('')}</div>
        ${tally}<div class="center muted" style="font-size:14px">Talk it over! You can change your vote until the reveal.</div>`;
    }
    const choice = tv ? tv.choice : null;
    const opt = choice !== null ? s.options[choice] : null;
    return head + statusCard(me.lastGain > 0 ? 'good' : me.lastGain < 0 ? 'bad' : '', opt ? (me.lastGain > 0 ? '📈' : me.lastGain < 0 ? '📉' : '➖') : '⏰',
      opt ? `${myTeam.emoji} ${pts(me.lastGain)}` : 'No team vote',
      opt ? `Your team chose <b>${LETTERS[choice]}: ${esc(opt.text)}</b>${opt.detail ? `<br><span class="muted">${esc(opt.detail)}</span>` : ''}` : '') +
      (s.lesson ? `<div class="lesson">💡 ${esc(s.lesson)}</div>` : '');
  }

  if (s.type === 'challenge' || s.type === 'design') {
    const constraint = me.constraint ? `<div class="card constraint pop"><div class="big-emoji" style="font-size:44px">${me.constraint.emoji}</div><div><div class="kicker">Your surprise constraint</div><div class="display" style="font-size:24px">${esc(me.constraint.title)}</div><div class="muted">${esc(me.constraint.text)}</div></div></div>` : '';
    if (open) {
      const sent = me.answer;
      const label = s.type === 'design' ? 'Your team’s blueprint notes' : s.award && s.award.length > 1 ? 'Your team’s idea (you’ll pitch it out loud)' : 'Your answer';
      return head + constraint + `
        <div class="card" style="padding:16px;display:flex;flex-direction:column;gap:12px">
          <label class="muted" for="resp" style="font-size:14px">${label}</label>
          <textarea class="input textarea" id="resp" maxlength="500" placeholder="Type here…">${esc(draft || sent || '')}</textarea>
          <button class="btn" id="sendResp">${sent ? 'Update ✓' : 'Submit'}</button>
          ${sent ? '<div class="center" style="color:var(--good);font-weight:600">Sent! You can still edit it.</div>' : ''}
        </div>`;
    }
    return head + constraint + statusCard('', '🎤', 'Pencils down!', 'Pitch time. Watch the big screen.');
  }

  if (s.type === 'vote') {
    if (!me.teamId) return head + statusCard('', '🙋', 'Join a team to vote', '');
    const mine = me.answer || {};
    if (open) {
      const others = S.teams.filter((t) => t.id !== me.teamId);
      return head + s.categories.map((c, ci) => `
        <div class="vote-cat"><div class="vc-title">${esc(c)} ${mine[ci] ? '✓' : ''}</div>
        <div class="vote-teams">${others.map((t) => `<button class="vote-team ${mine[ci] === t.id ? 'sel' : ''}" style="--tc:${t.color}" data-vote="${ci}" data-vteam="${t.id}">${t.emoji} ${esc(t.name)}</button>`).join('')}</div></div>`).join('');
    }
    return head + voteResults(s);
  }
  return '';
}

function playerDone(me) {
  const ranked = [...S.teams].sort((a, b) => b.score - a.score);
  const won = ranked[0] && ranked[0].id === me.teamId;
  return `<div class="center pop"><div class="big-emoji">${won ? '🏆' : '🎊'}</div><h1 style="font-size:36px;margin:12px 0">${won ? 'Your team won!' : 'Great game!'}</h1></div>${board(false)}`;
}

function wirePlayer(keepFocus) {
  document.querySelectorAll('[data-team]').forEach((b) => (b.onclick = () => socket.emit('player:team', b.dataset.team)));
  document.querySelectorAll('[data-opt]').forEach((b) => (b.onclick = () => {
    if (navigator.vibrate) navigator.vibrate(25);
    socket.emit('player:answer', +b.dataset.opt);
  }));
  document.querySelectorAll('[data-vote]').forEach((b) => (b.onclick = () => socket.emit('player:answer', { cat: +b.dataset.vote, teamId: b.dataset.vteam })));
  const ta = document.getElementById('resp');
  if (ta) {
    ta.oninput = () => (draft = ta.value);
    if (keepFocus) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }
  wireArenaPlayer();
  const sendBtn = document.getElementById('sendResp');
  if (ta && sendBtn) {
    sendBtn.onclick = () => {
      if (!ta.value.trim()) return toast('Write something first!');
      socket.emit('player:answer', ta.value);
      draft = ta.value;
      toast('Sent ✓');
    };
  }
}

/* ═════════════════ SHARED ═════════════════ */
function board(big) {
  const ranked = [...S.teams].sort((a, b) => b.score - a.score);
  const max = Math.max(1, ...ranked.map((t) => t.score));
  const medals = ['🥇', '🥈', '🥉'];
  return `<div class="board ${big ? 'big' : ''}">${ranked.map((t, i) => `
    <div class="board-row" style="--tc:${t.color};animation-delay:${i * 0.08}s">
      <div class="bar" style="width:${Math.max(6, (Math.max(0, t.score) / max) * 100)}%;animation-delay:${0.2 + i * 0.08}s"></div>
      <span class="rank">${medals[i] || i + 1}</span><span class="te">${t.emoji}</span><span class="tn">${esc(t.name)}</span><span class="ts">${t.score}</span>
    </div>`).join('')}</div>`;
}

function pollBars(counts, options, picked, before) {
  const total = Math.max(1, counts.reduce((a, b) => a + b, 0));
  const btotal = before ? Math.max(1, before.reduce((a, b) => a + b, 0)) : 1;
  return `<div class="stage-opts one">${options.map((o, i) => {
    const pct = Math.round((counts[i] / total) * 100);
    const delta = before ? pct - Math.round((before[i] / btotal) * 100) : 0;
    return `<div class="stage-opt" style="background:var(--o${i});${picked === i ? 'outline:3px solid #fff;outline-offset:2px' : ''}">
      <div class="fill" style="transform:scaleX(${counts[i] / total})"></div>
      <span>${SHAPES[i]}</span><span>${esc(o.text)}</span>
      <span class="cnt">${before ? `<small class="delta">${delta > 0 ? '▲' : delta < 0 ? '▼' : ''}${delta ? Math.abs(delta) : ''}</small> ` : ''}${pct}%</span></div>`;
  }).join('')}</div>`;
}

function voteResults(s) {
  const R = S.results || {};
  const winners = (R.outcome && R.outcome.winners) || [];
  return `<div class="vote-results">${s.categories.map((c, ci) => {
    const w = winners[ci] || [];
    const votes = R.tally ? R.tally[ci] : {};
    return `<div class="vr pop" style="animation-delay:${ci * 0.12}s"><div class="vc-title">${esc(c)}</div>
      <div>${w.length ? w.map((id) => teamBadge(team(id))).join(' ') : '<span class="muted">No votes</span>'}</div>
      ${w.length ? `<div class="muted" style="font-size:13px">${votes[w[0]]} vote${votes[w[0]] === 1 ? '' : 's'} · ${signed(s.points || 1)}</div>` : ''}</div>`;
  }).join('')}</div>`;
}

function ring(left, total) {
  const r = 42, c = 2 * Math.PI * r;
  return `<div class="ring" data-ring>
    <svg width="96" height="96"><circle cx="48" cy="48" r="${r}" stroke="rgba(255,255,255,.12)" stroke-width="8" fill="none"/>
    <circle cx="48" cy="48" r="${r}" stroke="${left <= 5 ? '#fb7185' : '#22d3ee'}" stroke-width="8" fill="none" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - left / total)}" style="transition:stroke-dashoffset 1s linear"/></svg>
    <div class="num">${fmtTime(left)}</div></div>`;
}
const fmtTime = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s));

/* ═════════════════ HOST ═════════════════ */
const TYPE_LABEL = { quiz: 'Quick check', poll: 'Poll', decision: 'Team decision', challenge: 'Team challenge', design: 'Team design', vote: 'Vote', info: '', leaderboard: 'Scores', ...ARENA_LABEL };

function renderHost() {
  document.body.classList.add('host-mode');
  const s = S.step;
  let stage;
  if (S.phase === 'lobby') stage = hostLobby();
  else if (S.phase === 'done') stage = `<div class="intro-stage"><div class="big-emoji pop">🏆</div><h1>${esc([...S.teams].sort((a, b) => b.score - a.score)[0].name)} win!</h1><div style="width:min(760px,100%)">${board(true)}</div></div>`;
  else stage = hostStage(s);

  let primary = '';
  if (S.phase === 'lobby') primary = 'Start meeting ▶';
  else if (S.phase === 'open') primary = { challenge: 'End & show ideas', design: 'Pencils down', vote: 'Show winners', decision: 'Reveal choices', poll: 'Show results', ...ARENA_PRIMARY }[s.type] || 'Reveal answer';
  else if (S.phase !== 'done') primary = s.index + 1 >= S.total ? 'Finish 🏁' : 'Next ▶';

  const canTwist = s && s.twist && !S.twist && (s.type === 'design' || S.phase === 'reveal');
  const progress = s ? ((s.index + (S.phase === 'reveal' ? 1 : 0.5)) / S.total) * 100 : 0;

  $app.innerHTML = `
  <div class="host">
    <div class="card h-top">
      <div class="brand">🤖 AI Club Arena ${s && s.section ? `<span class="sect">${esc(s.section)}</span>` : ''}</div>
      <div style="display:flex;align-items:center;gap:10px">
        <span class="pill">👥 ${S.players.filter((p) => p.connected).length}</span>
        <span class="muted" style="font-size:14px">join with</span><span class="room-code" title="Room code">${S.code}</span>
        <button class="btn ghost sm" id="endRoom" title="Sends everyone back to the home screen">${endArmed ? 'Click again to end' : '⏻ End game'}</button>
      </div>
      <div class="top-progress"><div style="width:${progress}%"></div></div>
    </div>
    <div class="card stage">${stage}</div>
    <div class="card controls">
      ${S.phase !== 'lobby' && S.phase !== 'done' ? `<button class="btn ghost" id="prev" ${s.index === 0 ? 'disabled' : ''} title="← key">◀</button>` : ''}
      ${S.phase !== 'lobby' ? `<select class="jump" id="jump">${jumpOptions(s)}</select>` : ''}
      ${S.phase === 'open' && S.endsAt ? `<button class="btn ghost" id="addTime">+30s</button>` : ''}
      <div class="spacer"></div>
      ${S.phase === 'done' ? `<button class="btn ghost" id="restart">↺ Play again</button>` : ''}
      ${canTwist ? `<button class="btn pink" id="twist">🎲 Drop the twist</button>` : ''}
      ${primary ? `<button class="btn lg" id="next" ${S.phase === 'lobby' && S.players.length === 0 ? 'disabled' : ''} title="→ or Space">${primary}</button>` : ''}
    </div>
    <div class="side">${hostSide(s)}</div>
  </div>`;
  wireHost();
}

function jumpOptions(s) {
  let html = '', sec = null;
  S.outline.forEach((o, i) => {
    const group = (o.section || '').replace(/ · .*/, '');
    if (group !== sec) { if (sec !== null) html += '</optgroup>'; html += `<optgroup label="${esc(group || 'Other')}">`; sec = group; }
    html += `<option value="${i}" ${s && s.index === i ? 'selected' : ''}>${i + 1}. ${o.emoji || ''} ${esc(o.title)}</option>`;
  });
  return html + '</optgroup>';
}

function hostLobby() {
  const joinUrl = location.origin.replace(/^https?:\/\//, '');
  return `
  <div class="join-hero fade-in">
    <div class="pill" style="font-size:16px">${esc(S.meeting.title)}</div>
    <div class="url">On your phone, go to <b>${esc(joinUrl)}</b> and enter</div>
    <div class="code">${S.code}</div>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center">
      <span class="muted">Teams</span>
      <button class="btn ghost sm" id="teamsMinus">−</button><b style="font-size:20px">${S.teams.length}</b><button class="btn ghost sm" id="teamsPlus">+</button>
      <button class="btn ghost sm" id="shuffle">🔀 Shuffle everyone</button>
      <button class="btn ghost sm" id="copyLink">🔗 Copy invite link</button>
    </div>
    <div class="lobby-teams">
      ${S.teams.map((t) => `
      <div class="lobby-team" style="--tc:${t.color}">
        <div class="tn"><span>${t.emoji}</span><span contenteditable="true" spellcheck="false" data-rename="${t.id}" title="Click to rename">${esc(t.name)}</span></div>
        <div class="chips">${S.players.filter((p) => p.teamId === t.id).map(chip).join('') || '<span class="muted" style="font-size:14px">Waiting for players…</span>'}</div>
      </div>`).join('')}
    </div>
    ${S.players.some((p) => !p.teamId) ? `<div><div class="muted" style="margin-bottom:6px">Still choosing</div><div class="chips" style="justify-content:center">${S.players.filter((p) => !p.teamId).map(chip).join('')}</div></div>` : ''}
  </div>`;
}
const chip = (p) => `<span class="chip ${p.connected ? '' : 'off'}">${esc(p.name)}<button class="x" data-kick="${esc(p.name)}" title="Remove">✕</button></span>`;

function hostStage(s) {
  const kicker = [s.section, TYPE_LABEL[s.type]].filter(Boolean).join(' · ');
  const head = `<div class="stage-head fade-in"><span class="emoji">${s.emoji || '✨'}</span><div><div class="kicker">${esc(kicker)}</div><h2>${esc(s.title)}</h2></div></div>`;
  const R = S.results || {};
  const open = S.phase === 'open';
  const revealed = S.phase === 'reveal';

  if (s.type === 'info') {
    return `<div class="intro-stage fade-in">
      ${s.section ? `<div class="kicker">${esc(s.section)}</div>` : ''}
      <div class="big-emoji pop" style="font-size:${s.title.length > 28 ? 64 : 96}px">${s.emoji || "✨"}</div><h1 class="${s.title.length > 28 ? "long" : ""}">${esc(s.title)}</h1>
      ${s.body ? `<p>${esc(s.body)}</p>` : ''}
      ${s.bullets ? `<ul class="bullets">${s.bullets.map((b, i) => `<li style="animation-delay:${0.15 + i * 0.1}s">${esc(b)}</li>`).join('')}</ul>` : ''}</div>`;
  }
  if (s.type === 'leaderboard') return head + board(true);

  const left = secsLeft();
  const twistBanner = s.twist && S.twist ? `<div class="twist-card big pop"><b>🎲 ${esc(s.twist.title)}</b> ${esc(s.twist.text)}</div>` : '';
  const bottom = open ? `
    <div class="stage-bottom">
      ${S.endsAt ? ring(left, timeTotal()) : ''}
      ${['maze', 'ttt'].includes(s.type) ? '' : `<div class="answered-count"><b>${R.answered || 0}</b> / ${S.players.length} ${s.type === 'design' || s.type === 'challenge' ? 'have written notes' : s.type === 'golf' ? 'prompts in' : s.type === 'guess' ? 'guessed' : 'voted'}</div>`}
      ${s.type === 'decision' ? teamVoteStrip() : ''}
    </div>` : '';

  if (ARENA_TYPES.includes(s.type)) return arenaStage(s, head, bottom);

  if (s.type === 'quiz' || s.type === 'poll') {
    const counts = R.counts || s.options.map(() => 0);
    if (revealed && s.type === 'poll') {
      return head + twistBanner + `<div class="stage-q">${esc(s.question)}</div>${pollBars(counts, s.options, -1, R.before)}
        ${R.before ? '<div class="muted" style="margin-top:12px">▲▼ shows how much each corner changed after the twist.</div>' : ''}`;
    }
    const total = Math.max(1, counts.reduce((a, b) => a + b, 0));
    return head + twistBanner + `<div class="stage-q fade-in">${esc(s.question)}</div>
      <div class="stage-opts">${s.options.map((o, i) => {
        const cls = revealed ? (i === s.answer ? 'right' : 'wrong') : '';
        return `<div class="stage-opt ${cls} pop" style="background:var(--o${i});animation-delay:${i * 0.06}s">
          ${revealed ? `<div class="fill" style="transform:scaleX(${counts[i] / total})"></div>` : ''}
          <span>${SHAPES[i]}</span><span>${esc(o.text)}</span>${revealed ? `<span class="cnt">${counts[i]}</span>` : ''}</div>`;
      }).join('')}</div>
      ${revealed && s.type === 'quiz' && R.outcome ? `<div class="team-results">${S.teams.map((t) => {
        const o = R.outcome[t.id] || {};
        return `<span class="tres ${o.gain ? 'win' : ''}" style="--tc:${t.color}">${t.emoji} ${o.answered ? `${o.right}/${o.answered}` : '–'} ${o.gain ? signed(o.gain) : ''}</span>`;
      }).join('')}</div>` : ''}${bottom}`;
  }

  if (s.type === 'decision') {
    if (open) {
      return head + `<div class="stage-q fade-in">${esc(s.question)}</div>
        <div class="dec-stage">${s.options.map((o, i) => `<div class="dec-card pop" style="animation-delay:${i * 0.07}s"><span class="letter">${LETTERS[i]}</span><span>${esc(o.text)}</span></div>`).join('')}</div>${bottom}`;
    }
    const out = R.outcome || {};
    return head + `<div class="stage-q" style="font-size:28px">${esc(s.question)}</div>
      <div class="dec-stage">${s.options.map((o, i) => {
        const chose = S.teams.filter((t) => out[t.id] && out[t.id].choice === i);
        return `<div class="dec-card revealed pop ${o.points > 0 ? 'pos' : o.points < 0 ? 'neg' : ''}" style="animation-delay:${i * 0.12}s">
          <div class="dc-top"><span class="letter">${LETTERS[i]}</span><span>${esc(o.text)}</span><span class="dc-pts">${signed(o.points)}</span></div>
          ${o.detail ? `<div class="dc-detail">${esc(o.detail)}</div>` : ''}
          <div class="dc-teams">${chose.map((t) => teamBadge(t)).join('') || '<span class="muted" style="font-size:14px">No teams</span>'}</div></div>`;
      }).join('')}</div>
      ${s.lesson ? `<div class="lesson big fade-in" style="animation-delay:.5s">💡 ${esc(s.lesson)}</div>` : ''}`;
  }

  if (s.type === 'challenge' || s.type === 'design') {
    const checklist = s.type === 'design' ? `<div class="blueprint">${['📍 Location', '🧠 Compute', '⚡ Power', '💧 Cooling + Water', '🌐 Network', '🛡️ Reliability'].map((x, i) => `<span style="animation-delay:${i * 0.05}s">${i + 1}. ${x}</span>`).join('')}</div>` : '';
    const constraints = s.type === 'design' && S.twist && R.constraints ? `<div class="constraint-grid">${S.teams.map((t, i) => {
      const c = s.constraints[R.constraints[t.id]];
      return `<div class="cg pop" style="--tc:${t.color};animation-delay:${i * 0.1}s"><div class="cg-team">${t.emoji} ${esc(t.name)}</div><div class="cg-c">${c.emoji} ${esc(c.title)}</div><div class="muted" style="font-size:14px">${esc(c.text)}</div></div>`;
    }).join('')}</div>` : '';
    if (open) return head + twistBanner + `<div class="stage-q fade-in" ${s.type === 'design' ? 'style="font-size:30px"' : ''}>${esc(s.question)}</div>${S.twist ? constraints : checklist}${bottom}`;
    const subs = R.submissions || [];
    return head + `<div class="stage-q" style="font-size:24px;margin-bottom:16px">${esc(s.question)}</div>${constraints}
      ${subs.length ? `<div class="wall">${groupedWall(subs)}</div>` : `<p class="muted" style="font-size:20px">Pitch time! Award points on the right →</p>`}`;
  }

  if (s.type === 'vote') {
    if (open) return head + `<div class="stage-q fade-in">${esc(s.question)}</div><div class="blueprint">${s.categories.map((c) => `<span>${esc(c)} · ${signed(s.points || 1)}</span>`).join('')}</div>${bottom}`;
    return head + voteResults(s);
  }
  return head;
}

function teamVoteStrip() {
  const tv = (S.results && S.results.teams) || {};
  return `<div class="team-results" style="margin:0">${S.teams.map((t) => {
    const size = S.players.filter((p) => p.teamId === t.id).length;
    const voted = tv[t.id] ? tv[t.id].counts.reduce((a, b) => a + b, 0) : 0;
    return `<span class="tres ${size && voted >= size ? 'win' : ''}" style="--tc:${t.color}">${t.emoji} ${voted}/${size}</span>`;
  }).join('')}</div>`;
}

function groupedWall(subs) {
  return S.teams.map((t) => subs.filter((x) => x.teamId === t.id)).concat([subs.filter((x) => !team(x.teamId))])
    .flat().map((x, i) => sticky(x, i)).join('');
}
const sticky = (x, i) => {
  const t = team(x.teamId);
  return `<div class="sticky" style="--tc:${t ? t.color : '#888'};animation-delay:${Math.min(i, 12) * 0.05}s"><div class="who">${t ? t.emoji : ''} ${esc(x.name)}</div><div class="txt">${esc(x.text)}</div></div>`;
};

function hostSide(s) {
  const ranked = [...S.teams].sort((a, b) => b.score - a.score);
  const canAward = S.phase !== 'lobby' && S.phase !== 'done';
  const award = (s && s.award) || [-1, 1, 2];
  let html = `<div class="card"><h3>${S.meeting && S.meeting.id === 'm8' ? 'Company Points' : 'Scoreboard'}</h3>${ranked.map((t) => `
    <div class="side-team" style="--tc:${t.color}">
      <span class="dot"></span><span class="nm">${t.emoji} ${esc(t.name)}</span>
      ${S.phase === 'lobby' ? `<span class="muted" style="font-size:13px">${S.players.filter((p) => p.teamId === t.id).length} 👤</span>` : ''}
      <span class="sc">${t.score}</span>
      ${canAward ? `<span class="award">${award.map((p) => `<button data-award="${t.id}" data-pts="${p}">${signed(p)}</button>`).join('')}</span>` : ''}
    </div>`).join('')}
    ${s && S.results && S.results.awarded && Object.keys(S.results.awarded).length ? `<div class="muted" style="font-size:13px;margin-top:8px">Awarded this step: ${Object.entries(S.results.awarded).map(([id, p]) => `${team(id)?.emoji} ${signed(p)}`).join(' · ')}</div>` : ''}
  </div>`;
  if (S.phase === 'lobby') {
    html += `<div class="card"><h3>How it works</h3><ol class="muted" style="margin:0;padding-left:18px;line-height:1.7;font-size:15px">
      <li>Put this screen on the projector.</li><li>Members join on their phones with the code.</li><li>They pick a team of 3–4 (or hit Shuffle).</li><li>Press <b>Start</b>, then <b>Next</b> (or → / Space) through the meeting.</li></ol></div>`;
  }
  if (s && ARENA_TYPES.includes(s.type)) html += arenaSide(s);
  if (s && s.note) html += `<div class="card"><h3>Host notes 🔒</h3><div class="note">${esc(s.note)}</div></div>`;
  if (s && s.type === 'quiz' && S.phase === 'open') html += `<div class="card"><h3>Answer 🔒</h3><div class="note">${SHAPES[s.answer]} ${esc(s.options[s.answer].text)}</div></div>`;
  if (s && s.type === 'decision' && S.phase === 'open') {
    const tv = (S.results && S.results.teams) || {};
    html += `<div class="card"><h3>Points key 🔒</h3>${s.options.map((o, i) => `<div class="note" style="margin-bottom:6px"><b>${LETTERS[i]}</b> ${esc(o.text)} → <b>${signed(o.points)}</b>${o.detail ? `<br><small>${esc(o.detail)}</small>` : ''}</div>`).join('')}
      <h3 style="margin-top:12px">Team leaning</h3>${S.teams.map((t) => `<div class="muted" style="font-size:14px">${t.emoji} ${esc(t.name)}: ${tv[t.id] && tv[t.id].choice !== null ? LETTERS[tv[t.id].choice] : '–'}</div>`).join('')}</div>`;
  }
  if (s && (s.type === 'challenge' || s.type === 'design') && S.phase === 'open') {
    const subs = (S.results && S.results.submissions) || [];
    html += `<div class="card"><h3>Live notes (${subs.length})</h3><div class="sub-list">${subs.map(sticky).join('') || '<span class="muted">Nothing yet…</span>'}</div></div>`;
  }
  return html;
}

function wireHost() {
  wireArenaHost();
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('next', () => socket.emit('host:next'));
  on('prev', () => socket.emit('host:prev'));
  on('addTime', () => socket.emit('host:addTime', 30));
  on('twist', () => socket.emit('host:twist'));
  on('restart', () => socket.emit('host:restart'));
  on('endRoom', () => {
    if (!endArmed) {
      endArmed = true;
      renderHost();
      setTimeout(() => { if (endArmed) { endArmed = false; if (role === 'host') renderHost(); } }, 3000);
      return;
    }
    endArmed = false;
    socket.emit('host:end');
    store.del('host');
    role = null;
    S = null;
    renderHome();
    toast('Game ended. Everyone was sent home.');
  });
  on('teamsMinus', () => socket.emit('host:teams', S.teams.length - 1));
  on('teamsPlus', () => socket.emit('host:teams', S.teams.length + 1));
  on('shuffle', () => socket.emit('host:shuffle'));
  on('copyLink', () => {
    const link = `${location.origin}/?code=${S.code}`;
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast('Invite link copied!'), () => toast(link));
  });
  const jump = document.getElementById('jump');
  if (jump) jump.onchange = () => socket.emit('host:goto', +jump.value);
  document.querySelectorAll('[data-award]').forEach((b) => (b.onclick = () => socket.emit('host:award', { teamId: b.dataset.award, points: +b.dataset.pts })));
  document.querySelectorAll('[data-kick]').forEach((b) => (b.onclick = () => socket.emit('host:kick', b.dataset.kick)));
  document.querySelectorAll('[data-rename]').forEach((el) => {
    el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
    el.onblur = () => {
      socket.emit('host:renameTeam', { teamId: el.dataset.rename, name: el.textContent });
      if (pendingRender) { pendingRender = false; setTimeout(render, 0); }
    };
  });
}

document.addEventListener('keydown', (e) => {
  if (role !== 'host' || e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); const b = document.getElementById('next'); if (b && !b.disabled) b.click(); }
  if (e.key === 'ArrowLeft') socket.emit('host:prev');
});

/* ─────────── ticking timers ─────────── */
setInterval(() => {
  if (!S || !S.endsAt || S.phase !== 'open') return;
  const left = secsLeft();
  const total = timeTotal();
  document.querySelectorAll('[data-ring]').forEach((el) => {
    const c = 2 * Math.PI * 42;
    const circ = el.querySelectorAll('circle')[1];
    circ.setAttribute('stroke-dashoffset', c * (1 - left / total));
    circ.setAttribute('stroke', left <= 5 ? '#fb7185' : '#22d3ee');
    el.querySelector('.num').textContent = fmtTime(left);
  });
  document.querySelectorAll('[data-timerbar]').forEach((el) => {
    el.firstElementChild.style.width = (left / total) * 100 + '%';
    el.classList.toggle('low', left <= 5);
  });
}, 250);

/* ─────────── confetti ─────────── */
const cv = document.getElementById('confetti');
const cx = cv.getContext('2d');
let bits = [];
function confetti(n) {
  cv.width = innerWidth; cv.height = innerHeight;
  const colors = ['#8b5cf6', '#22d3ee', '#f472b6', '#facc15', '#34d399', '#fb7185'];
  const start = bits.length === 0;
  for (let i = 0; i < n; i++) {
    bits.push({ x: innerWidth / 2 + (Math.random() - 0.5) * 240, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 4,
      s: 6 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[i % colors.length], life: 150 + Math.random() * 60 });
  }
  if (start) requestAnimationFrame(tick);
}
function tick() {
  cx.clearRect(0, 0, cv.width, cv.height);
  bits = bits.filter((b) => b.life-- > 0 && b.y < cv.height + 40);
  for (const b of bits) {
    b.vy += 0.35; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
    cx.save(); cx.translate(b.x, b.y); cx.rotate(b.r); cx.fillStyle = b.c; cx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); cx.restore();
  }
  if (bits.length) requestAnimationFrame(tick); else cx.clearRect(0, 0, cv.width, cv.height);
}

boot();
