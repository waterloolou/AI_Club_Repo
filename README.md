# AI Club Arena

A multiplayer activity game for AI Club meetings. A club lead hosts a room on the projector, members join on their phones with a 4-letter code, pick teams, and the host guides everyone through the activities step by step.

## Meetings
The host picks a meeting when creating a room. Each meeting is one file in `meetings/` (only the activities, no lecture/news slides):

- **Meeting 9 · AI Arena** (`meetings/meeting9.js`): five mini-games
  1. Be the Language Model: everyone guesses the next word, the host types the live model's word, exact matches score 5. Plus a die "sampler" demo.
  2. Prompt Golf: shortest prompt that produces BANANA / the exact 3-line format. Word count is automatic; host marks ✓/✗ and verified teams are ranked 5/3/2/1.
  3. Bet on the Bot: teams forecast right/wrong and stake 1–3 points on three tests (math, counting from a record, missing detail). Scores never go below zero.
  4. A* Maze Race: each team steers a shared robot on their phones; frontier squares show f = g + h. +5 valid route, +2 shortest (12 moves).
  5. Can You Beat Minimax?: tic-tac-toe against a perfect Minimax AI, predicting its replies. +5 draw, +3 correct prediction.
- **Meeting 8 · Data Center Dilemma** (`meetings/meeting8.js`): the Dilemma, Design 2035, and two four-corners debates.

Step types are documented at the top of each meeting file. To add a meeting, copy one, edit it, and list it in `meetings/index.js`. Game logic for the maze and tic-tac-toe lives in `games.js`.

## Run locally
    npm install
    npm start            # http://localhost:3000

Open the site, click **Create room** on the laptop driving the projector, and have members join on their phones.

## Host controls
Next / Reveal (→ or Space), Back (←), +30s, Drop the twist, award points per team, jump to any step from the dropdown, click a team name in the lobby to rename it, **End game** (top right) sends everyone back to the home screen. If the host closes the tab, players see a warning and are sent home after 10 seconds unless the host reconnects (a refresh is fine). Host notes and the points key appear only in the host's side panel.

## Hosting
The game needs a running Node server (it uses Socket.IO for live rooms), so **GitHub Pages cannot host it**; Pages only serves static files.

Easiest option, Render (free tier):
1. Sign in at render.com with GitHub.
2. New → Blueprint → pick this repo. `render.yaml` sets everything up.
3. Share the `*.onrender.com` URL with members.

Note: free Render instances sleep after ~15 min idle and take ~30-60 s to wake, so open the site a minute before the meeting. Rooms live in memory, so a restart clears open rooms.
