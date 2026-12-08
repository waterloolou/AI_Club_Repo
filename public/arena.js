/* AI Arena mini-games (Meeting 9): Be the LM, die sampler, Prompt Golf,
   Bet on the Bot, A* Maze Race, Beat Minimax.
   Uses helpers defined in app.js (esc, team, S, socket, statusCard, …). */

const ARENA_TYPES = ['guess', 'sampler', 'golf', 'bet', 'maze', 'ttt'];
const ARENA_LABEL = { guess: 'Predict the token', sampler: 'Sampler demo', golf: 'Prompt Golf', bet: 'Bet on the Bot', maze: 'A* search', ttt: 'Minimax' };
const ARENA_PRIMARY = { guess: 'Reveal guesses', sampler: 'Roll the die 🎲', golf: 'Stop & test prompts', bet: 'Lock bets', maze: 'End the race', ttt: 'End the games' };
const DIE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
let tttPending = null; // move chosen, waiting for the AI-reply prediction
let betStake = 1;

/* ───────── shared bits ───────── */
const colOf = (c) => c.charCodeAt(0) - 65;
const rowOf = (c) => parseInt(c.slice(1), 10) - 1;
const cellName = (x, y) => String.fromCharCode(65 + x) + (y + 1);
const manh = (a, b) => Math.abs(colOf(a) - colOf(b)) + Math.abs(rowOf(a) - rowOf(b));
function mazeNeighbors(s, cell) {
  const c = colOf(cell), r = rowOf(cell);
  return [[c, r - 1], [c + 1, r], [c, r + 1], [c - 1, r]]
    .filter(([x, y]) => x >= 0 && y >= 0 && x < s.cols && y < s.rows)
    .map(([x, y]) => cellName(x, y)).filter((n) => !s.walls.includes(n));
}

function gainsStrip() {
  const g = (S.results && S.results.gains) || {};
  if (!Object.keys(g).length) return '';
  return `<div class="team-results">${S.teams.filter((t) => g[t.id]).map((t) => `<span class="tres win" style="--tc:${t.color}">${t.emoji} ${esc(t.name)} ${signed(g[t.id])}</span>`).join('')}</div>`;
}
function myGainCard(me, good, bad) {
  const g = me.teamGain || 0;
  const t = team(me.teamId);
  if (g > 0) return statusCard('good', '🎉', `${t ? t.emoji : ''} ${pts(g)}`, good || 'Nice work!');
  if (g < 0) return statusCard('bad', '📉', `${t ? t.emoji : ''} ${pts(g)}`, bad || '');
  return '';
}

function wordCloud(guesses, word, big) {
  const counts = {};
  guesses.forEach((g) => (counts[g.word] = (counts[g.word] || 0) + 1));
  const max = Math.max(1, ...Object.values(counts));
  const words = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!words.length) return '<p class="muted">No guesses came in.</p>';
  return `<div class="cloud ${big ? 'big' : ''}">${words.map(([w, c], i) => `<span class="cw pop ${word && w === word ? 'hit' : ''}" style="font-size:${(big ? 22 : 15) + (c / max) * (big ? 30 : 14)}px;animation-delay:${i * 0.04}s">${esc(w)}${c > 1 ? `<sup>×${c}</sup>` : ''}</span>`).join('')}</div>`;
}

function samplerBars(s, highlight) {
  return `<div class="sampler">${s.options.map((o, i) => `
    <div class="sb ${highlight === i ? 'hit' : ''}">
      <div class="sb-top"><b>${esc(o.text)}</b><span class="faces">${o.faces.map((f) => DIE[f]).join(' ')}</span><span class="pct">${Math.round((o.faces.length / 6) * 100)}%</span></div>
      <div class="sb-bar"><div style="width:${(o.faces.length / 6) * 100}%"></div></div></div>`).join('')}</div>`;
}

function recordCard(s) {
  if (!s.record) return '';
  return `<div class="record"><div class="kicker">Fictional event record</div>${s.record.map((l, i) => `<div class="${i === 0 ? 'rec-title' : ''}">${esc(l)}</div>`).join('')}</div>`;
}
const targetBox = (s) => `<div class="target"><div class="kicker">Target output</div><pre>${esc(s.target)}</pre></div>`;
const rulesList = (s) => (s.rules ? `<div class="rules">${s.rules.map((r) => `<span>✓ ${esc(r)}</span>`).join('')}</div>` : '');

/* maze grid: mode 'play' (phone), 'mini' (host overview), 'big' (host answer) */
function mazeGrid(s, st, mode, overlay) {
  const path = st ? st.path : [s.start];
  const end = path[path.length - 1];
  const frontier = mode === 'play' && st && !st.done ? mazeNeighbors(s, end).filter((n) => !path.includes(n)) : [];
  const g = path.length; // g for a next square = moves so far + 1
  let html = `<div class="maze ${mode}" style="--cols:${s.cols}">`;
  if (mode !== 'mini') html += `<span></span>${Array.from({ length: s.cols }, (_, x) => `<span class="lbl">${String.fromCharCode(65 + x)}</span>`).join('')}`;
  for (let y = 0; y < s.rows; y++) {
    if (mode !== 'mini') html += `<span class="lbl">${y + 1}</span>`;
    for (let x = 0; x < s.cols; x++) {
      const c = cellName(x, y);
      const wall = s.walls.includes(c);
      const idx = path.indexOf(c);
      const fr = frontier.includes(c);
      const ov = overlay && overlay.includes(c);
      const cls = ['mc', wall && 'blk', idx >= 0 && 'path', c === end && 'end', fr && 'frontier', ov && 'sp', c === s.start && 'start', c === s.goal && 'goal'].filter(Boolean).join(' ');
      let inner = wall ? '×' : c === s.goal ? 'G' : c === s.start && idx <= 0 ? 'S' : idx > 0 ? (mode === 'mini' ? '' : idx) : '';
      if (fr) {
        const h = manh(c, s.goal);
        inner = `<b>f ${g + h}</b><small>${g}+${h}</small>`;
      }
      html += fr ? `<button class="${cls}" data-maze="${c}">${inner}</button>` : `<span class="${cls}">${inner}</span>`;
    }
  }
  return html + '</div>';
}

function tttBoard(st, mode) {
  const b = st ? st.board : Array(9).fill(null);
  return `<div class="ttt ${mode}">${b.map((v, i) => {
    const pend = mode === 'play' && tttPending !== null;
    const cls = ['tc', v && 'filled', v === 'X' && 'x', v === 'O' && 'o', st && st.lastAi === i && 'last', tttPending === i && 'pending'].filter(Boolean).join(' ');
    const label = v || (tttPending === i ? 'X' : '');
    const clickable = mode === 'play' && st && st.status === 'playing' && !v && !(pend && tttPending === i);
    return clickable ? `<button class="${cls} ${pend ? 'predict' : ''}" data-ttt="${i}">${pend ? '?' : ''}</button>` : `<span class="${cls}">${label}</span>`;
  }).join('')}</div>`;
}
const TTT_STATUS = { playing: 'In play', win: 'You won?!', draw: 'Draw: perfect!', loss: 'AI won' };
const TTT_EMOJI = { playing: '⏳', win: '🤯', draw: '🤝', loss: '🤖' };

/* ═════════ PLAYER ═════════ */
function arenaPlayer(s, me, head) {
  const open = S.phase === 'open';
  const R = S.results || {};
  const myTeam = team(me.teamId);

  if (s.type === 'guess') {
    if (open && me.answer === undefined) {
      return head + `<div class="card" style="padding:16px;display:flex;flex-direction:column;gap:12px">
        <label class="muted" for="resp" style="font-size:14px">ONE word, hidden until the reveal</label>
        <input class="input" id="resp" maxlength="30" autocomplete="off" autocapitalize="off" placeholder="your word" value="${esc(draft)}" />
        <button class="btn" id="sendGuess">Lock it in 🔒</button></div>`;
    }
    if (open) return head + statusCard('', '🔒', `“${esc(me.answer)}”`, `Locked in · ${R.answered}/${S.players.length} guessed`);
    const word = R.word;
    const top = word
      ? (me.teamGain > 0 ? statusCard('good', '🎯', `The AI said “${esc(word)}”`, `${myTeam ? myTeam.emoji : ''} Your team matched it: ${pts(me.teamGain)}`)
        : statusCard('', '🤖', `The AI said “${esc(word)}”`, me.answer === word ? '' : `You guessed “${esc(me.answer || '–')}”`))
      : statusCard('', '⏳', 'Asking the AI…', `You guessed “${esc(me.answer || '–')}”`);
    return head + top + wordCloud(R.guesses || [], word, false);
  }

  if (s.type === 'sampler') {
    const rolls = R.rolls || [];
    const last = rolls[rolls.length - 1];
    if (open) {
      return head + samplerBars(s, me.answer) + `<div class="options one">${s.options.map((o, i) => `
        <button class="opt o${i} ${me.answer === i ? 'picked' : me.answer !== undefined ? 'dim' : ''}" ${me.answer !== undefined ? 'disabled' : ''} data-opt="${i}" style="min-height:64px">${esc(o.text)}</button>`).join('')}</div>
        <div class="center muted">${me.answer === undefined ? 'Bet on the word the die will pick' : 'Locked in! Watch the big screen.'}</div>`;
    }
    const hit = last && last.pick === me.answer;
    return head + (last ? statusCard(hit ? 'good' : '', DIE[last.roll], `“${esc(s.options[last.pick].text)}”`, hit ? 'You called it!' : 'The die picked a different word') : '') + samplerBars(s, last && last.pick) +
      (s.lesson ? `<div class="lesson">💡 ${esc(s.lesson)}</div>` : '');
  }

  if (s.type === 'golf') {
    const extra = targetBox(s) + rulesList(s);
    if (open) {
      const sent = me.answer;
      const val = draft || sent || '';
      return head + extra + `<div class="card" style="padding:16px;display:flex;flex-direction:column;gap:10px">
        <label class="muted" for="resp" style="font-size:14px">Your prompt · <b id="wc">${wordCount(val)}</b> words (fewer is better)</label>
        <textarea class="input textarea" id="resp" maxlength="500" style="min-height:90px" placeholder="Shortest prompt that works…">${esc(val)}</textarea>
        <button class="btn" id="sendResp">${sent ? 'Update ✓' : 'Submit'}</button>
        ${sent ? '<div class="center" style="color:var(--good);font-weight:600">Submitted! Shorter is better, you can still edit.</div>' : ''}</div>`;
    }
    return head + (myGainCard(me, 'Your shortest working prompt placed!') || statusCard('', '🧪', 'Testing prompts…', 'The host is running the shortest prompts now.')) + golfList(R.submissions || [], false);
  }

  if (s.type === 'bet') {
    if (!me.teamId) return head + statusCard('', '🙋', 'Join a team to bet', '');
    const tb = me.teamBet || {};
    if (open) {
      const mine = me.answer || {};
      if (mine.stake) betStake = mine.stake;
      return head + recordCard(s) + `<div class="dec-opts">${s.options.map((o, i) => `
        <button class="dec-opt ${mine.pick === i ? 'picked' : ''}" data-bet="${i}"><span class="letter">${i === 0 ? '✅' : '❌'}</span><span>${esc(o.text)}</span></button>`).join('')}</div>
        <div class="stakes"><span class="muted">Stake</span>${[1, 2, 3].map((n) => `<button class="stake ${betStake === n ? 'sel' : ''}" data-stake="${n}">${n}</button>`).join('')}</div>
        ${tb.counts ? `<div class="team-tally"><span>${myTeam.emoji} Team bet</span><span class="tv ${tb.choice === 0 ? 'lead' : ''}">✅ <b>${tb.counts[0]}</b></span><span class="tv ${tb.choice === 1 ? 'lead' : ''}">❌ <b>${tb.counts[1]}</b></span>${tb.choice !== null ? `<span>· stake ${tb.stake}</span>` : ''}</div>` : ''}
        <div class="center muted" style="font-size:14px">Majority sets the team's forecast; stake is the team's average.</div>`;
    }
    const outcome = R.outcome;
    const yourBet = tb.choice !== null && tb.choice !== undefined ? `Your team bet ${tb.choice === 0 ? '✅ RIGHT' : '❌ WRONG'} for ${tb.stake}` : 'Your team did not bet';
    if (outcome === null || outcome === undefined) return head + recordCard(s) + statusCard('', '🎰', 'Bets are locked!', `${yourBet}. The host is asking the AI…`);
    return head + (myGainCard(me, `${yourBet}. Good call!`, `${yourBet}. The AI was ${outcome === 0 ? 'right' : 'wrong'}.`) || statusCard('', '➖', 'No change', yourBet)) +
      `<div class="lesson">✔️ Answer: <b>${esc(s.answerText || '')}</b>${s.lesson ? `<br>💡 ${esc(s.lesson)}` : ''}</div>`;
  }

  if (s.type === 'maze') {
    if (!me.teamId) return head + statusCard('', '🙋', 'Join a team to play', '');
    const st = me.teamState;
    const moves = st.path.length - 1;
    if (!open) {
      return head + (myGainCard(me, `Route found in ${moves} moves`) || statusCard('', '🧱', 'Race over', 'Your team did not reach the goal.')) +
        mazeGrid(s, st, 'big', s.shortest) + `<div class="lesson">💡 ${esc(s.lesson || '')}</div>`;
    }
    return `<div class="center"><span class="pill">${s.emoji} ${esc(s.section)}</span></div>${timerBar()}
      <div class="center muted" style="font-size:14px">${esc(s.question)}</div>
      ${mazeGrid(s, st, 'play')}
      <div class="maze-stats"><span>🚶 ${moves} moves</span><span>🔍 ${st.explored.length} explored</span>${st.done ? '<span class="good">🏁 Goal!</span>' : '<span>Tap the lowest f</span>'}</div>
      <div class="row-btns"><button class="btn ghost" id="mazeUndo" ${moves ? '' : 'disabled'}>↶ Undo</button><button class="btn ghost" id="mazeReset" ${moves ? '' : 'disabled'}>⟲ Reset</button></div>
      ${st.done ? statusCard('good', '🏁', `Goal in ${moves} moves!`, 'Can your Pathfinder explain the f-scores? That earns +3.') : ''}`;
  }

  if (s.type === 'ttt') {
    if (!me.teamId) return head + statusCard('', '🙋', 'Join a team to play', '');
    const st = me.teamState;
    const predMsg = st.lastAi !== null && st.lastPredict !== null ? (st.lastPredict === st.lastAi ? '🔮 You predicted the AI’s move!' : '🔮 Prediction missed') : '';
    let prompt;
    if (st.status !== 'playing') prompt = '';
    else if (tttPending === null) prompt = 'Your team is ❌. Tap your move.';
    else prompt = 'Where will the AI reply? Tap a square to predict.';
    return `<div class="center"><span class="pill">${s.emoji} ${esc(s.section)}</span></div>${open ? timerBar() : ''}
      <div class="center" style="font-weight:700;font-size:18px;min-height:24px">${prompt}</div>
      ${tttBoard(st, open ? 'play' : 'view')}
      ${tttPending !== null ? `<div class="row-btns"><button class="btn ghost" id="tttCancel">Change move</button><button class="btn" id="tttSkip">Skip prediction</button></div>` : ''}
      <div class="center muted">${predMsg}</div>
      ${st.status !== 'playing' ? statusCard(st.status === 'loss' ? 'bad' : 'good', TTT_EMOJI[st.status], TTT_STATUS[st.status], st.status === 'loss' ? 'Minimax found a win. Try again!' : 'Against perfect play, a draw is the best result.') : ''}
      <div class="maze-stats"><span>Best: ${st.best ? TTT_STATUS[st.best] : '–'}</span><span>🔮 ${st.predRight}/${st.predTotal} predictions</span><span>Game ${st.games}</span></div>
      ${open && st.status !== 'playing' ? '<div class="row-btns"><button class="btn" id="tttNew">Play again ↺</button></div>' : ''}
      ${!open ? myGainCard(me, 'Draw and/or a correct prediction!') + `<div class="lesson">💡 ${esc(s.lesson || '')}</div>` : ''}`;
  }
  return '';
}
const wordCount = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

function golfList(subs, host) {
  if (!subs.length) return '<p class="muted">No prompts came in.</p>';
  return `<div class="golf-list">${subs.map((x, i) => {
    const t = team(x.teamId);
    const v = x.verified;
    return `<div class="gl pop ${v === true ? 'ok' : v === false ? 'bad' : ''}" style="--tc:${t ? t.color : '#888'};animation-delay:${Math.min(i, 10) * 0.04}s">
      <span class="gw">${x.words}<small>words</small></span>
      <div class="gt"><div class="who">${t ? t.emoji : ''} ${esc(x.name)}</div><div class="txt">${esc(x.text)}</div></div>
      ${host ? `<span class="gv"><button data-golf="${esc(x.name)}" data-pass="1" class="${v === true ? 'on' : ''}">✓</button><button data-golf="${esc(x.name)}" data-pass="0" class="${v === false ? 'on' : ''}">✗</button></span>` : `<span class="gv">${v === true ? '✅' : v === false ? '❌' : '⏳'}</span>`}
    </div>`;
  }).join('')}</div>`;
}

function wireArenaPlayer() {
  const ta = document.getElementById('resp');
  const wc = document.getElementById('wc');
  if (ta && wc) ta.addEventListener('input', () => (wc.textContent = wordCount(ta.value)));
  const sg = document.getElementById('sendGuess');
  if (sg) {
    const send = () => {
      const w = ta.value.trim().split(/\s+/)[0];
      if (!w) return toast('Type a word first!');
      socket.emit('player:answer', w);
    };
    sg.onclick = send;
    ta.onkeydown = (e) => { if (e.key === 'Enter') send(); };
  }
  document.querySelectorAll('[data-bet]').forEach((b) => (b.onclick = () => socket.emit('player:answer', { pick: +b.dataset.bet, stake: betStake })));
  document.querySelectorAll('[data-stake]').forEach((b) => (b.onclick = () => {
    betStake = +b.dataset.stake;
    const mine = S.me && S.me.answer;
    if (mine && Number.isInteger(mine.pick)) socket.emit('player:answer', { pick: mine.pick, stake: betStake });
    else renderPlayer();
  }));
  document.querySelectorAll('[data-maze]').forEach((b) => (b.onclick = () => { if (navigator.vibrate) navigator.vibrate(15); socket.emit('player:act', { cell: b.dataset.maze }); }));
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('mazeUndo', () => socket.emit('player:act', { undo: true }));
  on('mazeReset', () => socket.emit('player:act', { reset: true }));
  document.querySelectorAll('[data-ttt]').forEach((b) => (b.onclick = () => {
    const i = +b.dataset.ttt;
    if (tttPending === null) { tttPending = i; renderPlayer(); return; }
    socket.emit('player:act', { move: tttPending, predict: i });
    tttPending = null;
  }));
  on('tttSkip', () => { socket.emit('player:act', { move: tttPending }); tttPending = null; });
  on('tttCancel', () => { tttPending = null; renderPlayer(); });
  on('tttNew', () => socket.emit('player:act', { newGame: true }));
}

/* ═════════ HOST ═════════ */
function arenaStage(s, head, bottom) {
  const R = S.results || {};
  const open = S.phase === 'open';

  if (s.type === 'guess') {
    const sentence = esc(s.question).replace('____', '<span class="blank">____</span>');
    if (open) return head + `<div class="stage-q big-sentence fade-in">${sentence}</div>${bottom}`;
    return head + `<div class="stage-q big-sentence">${R.word ? sentence.replace('<span class="blank">____</span>', `<span class="blank filled pop">${esc(R.word)}</span>`) : sentence}</div>
      ${wordCloud(R.guesses || [], R.word, true)}${R.word ? gainsStrip() : '<p class="muted" style="font-size:18px">Ask the AI, then type its word in the side panel →</p>'}`;
  }
  if (s.type === 'sampler') {
    const rolls = R.rolls || [];
    const last = rolls[rolls.length - 1];
    if (open) return head + `<div class="stage-q fade-in" style="font-size:30px">${esc(s.question)}</div>${samplerBars(s)}${bottom}`;
    return head + `<div class="roll-row"><div class="die pop" key="${rolls.length}">${DIE[last.roll]}</div>
      <div><div class="kicker">Rolled a ${last.roll}</div><div class="display" style="font-size:44px">“${esc(s.options[last.pick].text)}”</div>
      <div class="muted">Previous rolls: ${rolls.slice(0, -1).map((x) => `${DIE[x.roll]} ${esc(s.options[x.pick].text)}`).join(' · ') || '–'}</div></div></div>
      ${samplerBars(s, last.pick)}${s.lesson ? `<div class="lesson big">💡 ${esc(s.lesson)}</div>` : ''}`;
  }
  if (s.type === 'golf') {
    const top = `<div class="golf-head">${targetBox(s)}<div>${rulesList(s)}</div></div>`;
    if (open) return head + `<div class="stage-q fade-in" style="font-size:30px">${esc(s.question)}</div>${top}${bottom}`;
    return head + `<div class="golf-head">${targetBox(s)}<div class="muted" style="font-size:15px">Shortest first. Run each in a fresh chat, then mark ✓ exact or ✗.</div></div>
      ${golfList(R.submissions || [], true)}${gainsStrip()}${s.lesson && Object.keys(R.gains || {}).length ? `<div class="lesson">💡 ${esc(s.lesson)}</div>` : ''}`;
  }
  if (s.type === 'bet') {
    const q = `<div class="bet-q">${recordCard(s)}<div class="stage-q" style="margin:0">${esc(s.question)}</div></div>`;
    if (open) return head + q + betStrip(false) + bottom;
    const outcome = R.outcome;
    return head + q + betStrip(true) + (outcome !== null && outcome !== undefined ? `
      <div class="lesson big pop">The AI was <b>${outcome === 0 ? 'RIGHT ✅' : 'WRONG ❌'}</b> · Answer: <b>${esc(s.answerText || '')}</b>${s.lesson ? `<br>💡 ${esc(s.lesson)}` : ''}</div>${gainsStrip()}` : '<p class="muted" style="font-size:18px">Run the prompt, then pick what the AI did in the side panel →</p>');
  }
  if (s.type === 'maze') {
    const ts = R.teamState || {};
    const out = R.outcomeDetail || {};
    const cards = S.teams.map((t) => {
      const st = ts[t.id];
      const moves = st ? st.path.length - 1 : 0;
      const o = out[t.id];
      return `<div class="team-board" style="--tc:${t.color}"><div class="tb-head">${t.emoji} ${esc(t.name)} ${st && st.done ? '🏁' : ''}</div>${mazeGrid(s, st, 'mini')}
        <div class="tb-foot">${moves} moves · ${st ? st.explored.length : 1} explored${o ? ` · <b>${signed(R.gains[t.id] || 0)}</b>${o.shortest ? ' ⭐' : ''}` : ''}</div></div>`;
    }).join('');
    if (open) return head + `<div class="team-boards">${cards}</div>${bottom}`;
    return head + `<div class="maze-reveal">${mazeGrid(s, null, 'big', s.shortest)}<div><div class="kicker">Shortest route</div><div class="display" style="font-size:40px">${s.shortest.length - 1} moves</div>
      <div class="muted">${s.shortest.join(' → ')}</div>${s.lesson ? `<div class="lesson" style="margin-top:12px">💡 ${esc(s.lesson)}</div>` : ''}</div></div><div class="team-boards">${cards}</div>`;
  }
  if (s.type === 'ttt') {
    const ts = R.teamState || {};
    const cards = S.teams.map((t) => {
      const st = ts[t.id];
      return `<div class="team-board" style="--tc:${t.color}"><div class="tb-head">${t.emoji} ${esc(t.name)}</div>${tttBoard(st, 'mini')}
        <div class="tb-foot">${st ? `${TTT_EMOJI[st.status]} ${TTT_STATUS[st.status]} · best ${st.best ? TTT_STATUS[st.best] : '–'} · 🔮 ${st.predRight}/${st.predTotal}` : '–'}${!open && R.gains[t.id] ? ` · <b>${signed(R.gains[t.id])}</b>` : ''}</div></div>`;
    }).join('');
    return head + (open ? `<div class="stage-q fade-in" style="font-size:26px">${esc(s.question)}</div>` : '') + `<div class="team-boards">${cards}</div>` + (open ? bottom : `<div class="lesson big">💡 ${esc(s.lesson || '')}</div>`);
  }
  return head;
}

function betStrip(revealed) {
  const tb = (S.results && S.results.teams) || {};
  return `<div class="bet-strip">${S.teams.map((t) => {
    const b = tb[t.id];
    const size = S.players.filter((p) => p.teamId === t.id).length;
    const voted = b ? b.counts[0] + b.counts[1] : 0;
    const label = !b || b.choice === null ? (revealed ? 'no bet' : `${voted}/${size} in`) : revealed ? `${b.choice === 0 ? '✅ RIGHT' : '❌ WRONG'} · ${b.stake}` : `${voted}/${size} in`;
    return `<div class="bs" style="--tc:${t.color}"><span>${t.emoji} ${esc(t.name)}</span><b>${label}</b></div>`;
  }).join('')}</div>`;
}

function arenaSide(s) {
  const R = S.results || {};
  if (S.phase !== 'reveal') {
    if (s.type === 'guess' && R.guesses) return `<div class="card"><h3>Guesses so far (${R.guesses.length})</h3>${wordCloud(R.guesses, null, false)}</div>`;
    if (s.type === 'golf' && R.submissions) return `<div class="card"><h3>Prompts so far (${R.submissions.length})</h3><div class="sub-list">${golfList(R.submissions, false)}</div></div>`;
    return '';
  }
  if (s.type === 'guess') {
    return `<div class="card"><h3>The AI's word</h3><form id="wordForm" class="row-btns" style="justify-content:stretch">
      <input class="input" id="aiWord" data-keep="1" autocomplete="off" placeholder="e.g. lab" value="${esc(R.word || '')}" style="padding:10px 12px;font-size:16px" />
      <button class="btn" type="submit">Score</button></form><div class="muted" style="font-size:13px;margin-top:8px">Teams with an exact match get ${s.points || 5}. Retyping rescoring is safe.</div></div>`;
  }
  if (s.type === 'sampler') return `<div class="card"><h3>Sampler</h3><button class="btn cyan" id="reroll" style="width:100%">🎲 Roll again</button></div>`;
  if (s.type === 'bet') {
    return `<div class="card"><h3>What did the AI do?</h3><div class="row-btns" style="flex-direction:column">
      <button class="btn ${R.outcome === 0 ? '' : 'ghost'}" data-outcome="0">✅ AI was RIGHT</button>
      <button class="btn ${R.outcome === 1 ? '' : 'ghost'}" data-outcome="1">❌ AI was WRONG</button></div>
      <div class="note" style="margin-top:10px">Correct answer: <b>${esc(s.answerText || '')}</b></div></div>`;
  }
  if (s.type === 'golf') return `<div class="card"><h3>Scoring</h3><div class="muted" style="font-size:14px">Points update as you mark prompts: shortest verified team ${(s.rankPoints || [5, 3, 2, 1]).join(' / ')}.</div></div>`;
  return '';
}

function wireArenaHost() {
  const f = document.getElementById('wordForm');
  if (f) {
    const inp = document.getElementById('aiWord');
    f.onsubmit = (e) => { e.preventDefault(); socket.emit('host:resolve', { word: inp.value }); inp.blur(); };
    inp.onblur = () => { if (pendingRender) { pendingRender = false; setTimeout(render, 0); } };
  }
  const rr = document.getElementById('reroll');
  if (rr) rr.onclick = () => socket.emit('host:resolve', { reroll: true });
  document.querySelectorAll('[data-outcome]').forEach((b) => (b.onclick = () => socket.emit('host:resolve', { outcome: +b.dataset.outcome })));
  document.querySelectorAll('[data-golf]').forEach((b) => (b.onclick = () => {
    const sub = (S.results.submissions || []).find((x) => x.name === b.dataset.golf);
    const pass = b.dataset.pass === '1';
    socket.emit('host:resolve', { name: b.dataset.golf, pass: sub && sub.verified === pass ? null : pass });
  }));
}
