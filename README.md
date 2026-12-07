# AI Club Arena

A multiplayer activity game for AI Club meetings. A club lead hosts a room on the projector, members join on their phones with a 4-letter code, pick teams, and the host guides everyone through the activities step by step.

## Current content: Meeting 8 activities
`activities.js` holds just the activities (no lecture slides):
- Activity 1: The Data Center Dilemma (10 team decisions + 3 innovation rounds, Company Points)
- Activity 2: Design the Data Center of 2035 (surprise constraints + room vote)
- Four-Corners Debate (with twist)
- AI Debate: No AI Data Centers on Federal Lands Act (H.R. 9939), four corners with a twist

Step types: info, quiz, poll, decision, challenge, design, vote, leaderboard. They are documented at the top of `activities.js`; edit that file to make a new meeting.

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
