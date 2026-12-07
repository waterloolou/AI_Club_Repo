// ─────────────────────────────────────────────────────────────
//  Skyline AI Club · Meeting 8: Powering Intelligence
//  Each entry is one step the host walks the room through.
//
//  Step types:
//    info        – a slide (title, body, bullets). No answers.
//    quiz        – multiple choice check. Team scores `points` if most of
//                  its members who answered got it right.
//    poll        – opinion vote, no right answer. Optional `twist` lets the
//                  host reveal a twist and reopen voting (shows before/after).
//    decision    – Dilemma round. Each team picks an option together (majority
//                  of the team's votes, members can change their vote until
//                  reveal). Each option has its own `points`.
//    challenge   – team task with a timer; members type notes; host awards
//                  points with the buttons in `award`.
//    design      – like challenge, plus a surprise `twist` that deals one
//                  `constraints` card to every team.
//    vote        – everyone votes for the best team (not their own) in each
//                  category; each category winner gets `points`.
//    leaderboard – team standings.
//  Common optional fields: emoji, section, time (seconds), note (host only).
// ─────────────────────────────────────────────────────────────

const INNOVATION_AWARD = [-1, 1, 2];
const INNOVATION_NOTE = 'Judge each pitch: +2 practical, creative and clear · +1 promising but needs detail · 0 vague · −1 creates a major new problem.';

module.exports = [
  // ── Welcome ──
  {
    type: 'info',
    section: 'Meeting 8',
    emoji: '⚡',
    title: 'Powering Intelligence',
    body: 'Where does AI actually live? Today we go inside the data center and then run one ourselves.',
    bullets: ['UNDERSTAND servers, GPUs, storage and networks', 'BALANCE power, cooling, water, cost and reliability', 'INNOVATE better ways to build the infrastructure behind AI'],
    note: 'Key idea: more AI capability requires real-world infrastructure.',
  },

  // ── News Spotlight ──
  {
    type: 'info',
    section: 'AI News Spotlight',
    emoji: '🛰️',
    title: 'Data centers… in orbit?',
    body: 'NVIDIA and SpaceX announced “Kyber Galaxy” (Dec 1, 2026): a space-qualified Vera Rubin platform planned for 2027.',
    bullets: ['Process satellite data right where it is collected', 'Powered by solar, cooled by radiators', 'Announced, not operating yet'],
  },
  {
    type: 'info',
    section: 'AI News Spotlight',
    emoji: '🏭',
    title: 'The 100 MW “AI factory” blueprint',
    body: 'Siemens (power) + NVIDIA (compute) + STULZ (air and liquid cooling) published a shared design.',
    bullets: ['Prefab power modules', 'Could cut power deployment time by up to 50%'],
  },
  {
    type: 'info',
    section: 'AI News Spotlight',
    emoji: '🏛️',
    title: 'New US data center law',
    body: 'Signed Dec 3, 2026: new data centers must plan to pay for the extra electricity they need, or bring their own power. It also speeds up energy approvals.',
    bullets: ['Supporters: protects other electricity customers', 'Critics: weaker environmental review'],
  },
  {
    type: 'poll',
    section: 'AI News Spotlight',
    emoji: '💡',
    title: 'Your take',
    question: 'Who should pay for the new grid capacity AI data centers need?',
    options: ['The data center company', 'Everyone on the grid', 'Government / taxpayers', 'Split it between them'],
    time: 25,
    note: 'Ask one person from the biggest and smallest groups to explain.',
  },

  // ── Inside the Data Center ──
  {
    type: 'info',
    section: 'Inside the Data Center',
    emoji: '☁️',
    title: 'The cloud is a real place',
    body: 'One AI request: you → network → a server runs the model → response comes back. That last part is called inference.',
    bullets: ['Compute, storage and network', 'Plus power, cooling and backup to keep it all running'],
  },
  {
    type: 'info',
    section: 'Inside the Data Center',
    emoji: '🗄️',
    title: 'What is in a rack?',
    bullets: ['GPU servers: thousands of calculations in parallel', 'CPU + memory: coordinate the work', 'Storage: models and data', 'Network switch: connects everything', 'Power unit: feeds it all'],
    body: 'Power chain: grid → UPS + distribution → servers/GPUs → cooling. Reliability = backup power + redundant networks + monitoring.',
  },
  {
    type: 'info',
    section: 'Inside the Data Center',
    emoji: '📏',
    title: 'PUE: Power Usage Effectiveness',
    body: 'PUE = total facility energy ÷ IT equipment energy. Lower is better; a perfect score is 1.0.',
    bullets: ['Example: 100 ÷ 80 = 1.25', 'It does NOT measure water, carbon, or useful work per watt'],
  },
  {
    type: 'quiz',
    section: 'Quick check',
    emoji: '🧮',
    title: 'PUE check',
    question: 'A facility uses 150 MWh in total, and its IT equipment uses 100 MWh. What is its PUE?',
    options: ['0.67', '1.5', '2.5', '50'],
    answer: 1,
    time: 30,
    points: 1,
    note: '150 ÷ 100 = 1.5. The extra 50 goes to cooling, power conversion, lights…',
  },
  {
    type: 'quiz',
    section: 'Quick check',
    emoji: '🤖',
    title: 'Inference check',
    question: 'What is “inference”?',
    options: ['Training a brand-new model', 'Using a trained model to generate a response', 'Cooling the GPUs', 'Backing up data to storage'],
    answer: 1,
    time: 20,
    points: 1,
  },

  // ── Activity 1: The Data Center Dilemma ──
  {
    type: 'info',
    section: 'Activity 1',
    emoji: '🏢',
    title: 'The Data Center Dilemma',
    body: 'Your team runs an AI data center. Ten decisions, three innovation rounds. Every team starts at 0 Company Points.',
    bullets: ['Discuss with your team, then everyone votes on their phone', "Your team's choice = the majority vote (you can change until reveal)", 'Points are a simplified game model, not real-world truth'],
    note: 'Scores from the warm-up quizzes carry over. Use Back/Next freely; the dots at the top jump anywhere.',
  },
  {
    type: 'decision', section: 'Dilemma · Round 1', emoji: '📈', title: 'Demand is growing',
    question: 'More people want your AI. What do you do?',
    options: [
      { text: 'Expand the data center', points: 2 },
      { text: 'Train the model on current hardware', points: 0 },
    ],
    lesson: 'Training improves a model. Expansion increases capacity to serve more people.',
    time: 30,
  },
  {
    type: 'decision', section: 'Dilemma · Round 2', emoji: '📍', title: 'Choose a location',
    question: 'Where do you build?',
    options: [
      { text: 'Near a major city', points: -1, detail: 'Infrastructure +2 · Community −3' },
      { text: 'Remote rural area', points: 0, detail: 'Land +1 · Weak grid/network −1' },
    ],
    lesson: 'A site needs power, fiber, land, water and community consent.',
    time: 30,
  },
  {
    type: 'decision', section: 'Dilemma · Round 3', emoji: '🔌', title: 'Electricity source',
    question: 'How will you power the site?',
    options: [
      { text: 'Grid-first', points: 1 },
      { text: 'Renewables-first', points: 1 },
    ],
    lesson: 'Reliability and sustainability are different goals. Storage and grid planning connect them.',
    time: 30,
  },
  {
    type: 'challenge', section: 'Innovation Round 1', emoji: '☀️', title: 'Power the AI future',
    question: 'Design ONE power solution (grid, solar, wind, batteries, demand response…) and name one limitation it still has.',
    time: 180, award: INNOVATION_AWARD, note: INNOVATION_NOTE,
  },
  {
    type: 'decision', section: 'Dilemma · Round 4', emoji: '🔥', title: 'Servers are overheating',
    question: 'Dense GPU racks are running hot. Your fix?',
    options: [
      { text: 'Upgrade air cooling', points: 1 },
      { text: 'Liquid cooling (direct-to-chip)', points: 2 },
    ],
    lesson: 'Match the cooling to heat density, climate and maintenance.',
    time: 30,
  },
  { type: 'leaderboard', section: 'Halfway', emoji: '📊', title: 'Company Points so far' },
  {
    type: 'decision', section: 'Dilemma · Round 5', emoji: '💧', title: 'The community is worried about water',
    question: 'Which cooling system do you choose?',
    options: [
      { text: 'Evaporative cooling', points: 0, detail: 'Efficiency +2 · Water −2' },
      { text: 'Dry / closed-loop cooling', points: 1, detail: 'Water +2 · Energy −1' },
    ],
    lesson: 'Evaluate water AND energy, not just one.',
    time: 30,
  },
  {
    type: 'decision', section: 'Dilemma · Round 6', emoji: '♨️', title: 'All that waste heat',
    question: 'What do you do with the heat your servers produce?',
    options: [
      { text: 'Capture and reuse it', points: 1 },
      { text: 'Release it outdoors', points: 0 },
    ],
    lesson: 'A sustainability idea must match a real local need (someone has to use that heat).',
    time: 30,
  },
  {
    type: 'challenge', section: 'Innovation Round 2', emoji: '🌊', title: 'Cool more, waste less',
    question: 'Pitch a cooling, water-reuse or waste-heat idea. What resource does it save, and what is one limitation?',
    time: 180, award: INNOVATION_AWARD, note: INNOVATION_NOTE,
  },
  {
    type: 'decision', section: 'Dilemma · Round 7', emoji: '⛈️', title: 'Storm knocks out power',
    question: 'The grid goes down. What keeps you running?',
    options: [
      { text: 'Battery + UPS system', points: 2 },
      { text: 'Backup generators', points: 1 },
    ],
    lesson: 'Resilience comes from layers of backup.',
    time: 30,
  },
  {
    type: 'decision', section: 'Dilemma · Round 8', emoji: '🌐', title: 'Internet connection',
    question: 'One network path or two?',
    options: [
      { text: 'One path', points: 0 },
      { text: 'Redundant paths', points: 2 },
    ],
    lesson: 'Redundancy only works if the backup does not share the same failure point.',
    time: 30,
  },
  {
    type: 'decision', section: 'Dilemma · Round 9', emoji: '🚀', title: 'AI demand doubles',
    question: 'Requests are flooding in. How do you handle them?',
    options: [
      { text: 'Run every job immediately', points: 1 },
      { text: 'Schedule and prioritize', points: 1 },
    ],
    lesson: 'Scheduling balances response time, utilization and energy.',
    time: 30,
  },
  {
    type: 'challenge', section: 'Innovation Round 3', emoji: '🔮', title: 'Future-proof the facility',
    question: 'Improve power, cooling, network, storage, maintenance, scheduling or community impact. What changes, how, and what is the trade-off?',
    time: 180, award: INNOVATION_AWARD, note: INNOVATION_NOTE,
  },
  {
    type: 'decision', section: 'Dilemma · FINAL ROUND', emoji: '🚨', title: 'Heatwave + grid warning + rising demand',
    question: 'Everything hits at once. 30 seconds. What do you do?',
    options: [
      { text: 'Reduce nonessential computing', points: 2 },
      { text: 'Use more water for cooling', points: 0 },
      { text: 'Ignore the warnings', points: -3 },
    ],
    lesson: 'In a crisis, flexible demand protects the grid and the community.',
    time: 30,
    note: 'BONUS +1 (use the award buttons) for any team whose earlier innovation directly addresses this crisis.',
    award: [1],
  },
  { type: 'leaderboard', section: 'Activity 1 results', emoji: '🏆', title: 'Dilemma final scoreboard' },

  // ── Activity 2: Design the Data Center of 2035 ──
  {
    type: 'design', section: 'Activity 2', emoji: '🏗️', title: 'Design the Data Center of 2035',
    question: 'Build one blueprint as a team. It must cover: 1 Location · 2 Compute · 3 Power · 4 Cooling + Water · 5 Network · 6 Reliability.',
    time: 360,
    twist: { title: 'Surprise constraint!', text: 'Redesign ONE part of your blueprint to handle it. Don’t start over.', time: 120 },
    constraints: [
      { emoji: '🌡️', title: 'Heatwave', text: 'Temperatures hit record highs all summer.' },
      { emoji: '⚡', title: 'Grid limit', text: 'The local grid can’t give you any more power.' },
      { emoji: '🚱', title: 'Water restriction', text: 'Your water use is capped by the city.' },
      { emoji: '📈', title: 'Demand ×2', text: 'Twice as many users arrive on launch day.' },
    ],
    note: '6 minutes to design, then press “Drop the twist” for the 2-minute adapt. Then each team pitches for 45 s: location, systems, one trade-off.',
  },
  {
    type: 'vote', section: 'Activity 2', emoji: '🗳️', title: 'Vote on the blueprints',
    question: 'Which team (not your own) did best in each category?',
    categories: ['Engineering', 'Reliability', 'Sustainability', 'Innovation'],
    points: 2,
    time: 60,
    note: 'Each category winner gets +2. Ties all get the points.',
  },

  // ── Four-Corners Debate ──
  {
    type: 'poll', section: 'Four-Corners Debate', emoji: '🗣️', title: 'Pick your corner',
    question: 'Should communities welcome giant AI data centers?',
    options: ['Build quickly', 'Build, but pay your way', 'Build only with strict limits', 'Pause in stressed areas'],
    time: 45,
    twist: {
      title: 'Twist!',
      text: 'The company pays for the new grid, uses treated wastewater, and sends its waste heat to nearby buildings. Does your position change? You can switch.',
      time: 45,
    },
    note: 'Have people physically move to the corners too. Keep it balanced: ask each corner for its best argument, then drop the twist.',
  },

  // ── AI Debate: No AI Data Centers on Federal Lands Act ──
  // Sources (checked Dec 7, 2026): bill text https://www.govinfo.gov/app/details/BILLS-119hr9939ih
  //   sponsor release https://tlaib.house.gov/posts/rep-tlaib-introduces-a-bill-to-ban-ai-data-centers-on-federal-lands
  //   DOE sites https://www.ans.org/news/2026-07-31/article-8261/privatesector-data-center-plans-advance-for-paducah-and-savannah-river-sites/
  {
    type: 'info',
    section: 'AI Debate',
    emoji: '🏞️',
    title: 'No AI Data Centers on Federal Lands Act',
    body: 'H.R. 9939, introduced July 23, 2026 by Rep. Rashida Tlaib and 5 cosponsors. Sent to the House Natural Resources Committee; it is a proposal, not a law.',
    bullets: [
      'Bans building or running AI data centers on ANY federal land, including military bases (tribal trust land is excluded)',
      'Existing ones must stop within 30 days, be removed, and the site cleaned up',
      'Counts as an “AI data center”: runs AI models at scale, OR uses 20+ MW with dense racks or liquid cooling',
      'Why now: the Department of Energy picked 4 federal sites for AI campuses (Idaho, Oak Ridge, Paducah, Savannah River)',
    ],
    note: 'Supporters (sponsor, Center for Biological Diversity, Food & Water Watch, Win Without War): noise, air and water pollution, higher energy bills, little public input, military AI. Opponents of the ban: federal land is already secure and powered, speeds up projects, jobs and investment, national security and AI competition. Sources: govinfo.gov bill text, tlaib.house.gov release, ans.org (Jul 31, 2026).',
  },
  {
    type: 'poll', section: 'AI Debate', emoji: '⚖️', title: 'Pick your corner',
    question: 'Should Congress ban AI data centers on federal land?',
    options: ['No: federal land is the best place to build', 'Allow them, with strict environmental rules', 'Allow only for national security', 'Yes: pass the ban'],
    time: 45,
    twist: {
      title: 'Twist!',
      text: 'The real Paducah, KY plan: a 1.8 GW AI campus on an old uranium plant site, $100B+ of investment and 600 permanent jobs, but powered by 2 GW of new natural gas. The ban would stop it. Does your position change?',
      time: 45,
    },
    note: 'Same format as the Four-Corners Debate: send people to corners, ask each corner for its best argument, then drop the twist and let people switch. Paducah facts: Brookfield + NextEra plan announced July 2026, completion expected 2031 (ans.org).',
  },

  // ── Exit ticket ──
  {
    type: 'quiz', section: 'Exit ticket', emoji: '🎟️', title: 'Exit ticket 1/3',
    question: 'What is a server rack?',
    options: ['A cabinet that holds servers and their support equipment', 'A type of AI model', 'A cooling tower', 'A backup generator'],
    answer: 0, time: 20, points: 1,
  },
  {
    type: 'quiz', section: 'Exit ticket', emoji: '🎟️', title: 'Exit ticket 2/3',
    question: 'What does PUE measure?',
    options: ['How fast a GPU runs', 'Total facility energy compared to IT equipment energy', 'How much water a site uses', 'How much carbon a site emits'],
    answer: 1, time: 20, points: 1,
  },
  {
    type: 'challenge', section: 'Exit ticket', emoji: '🎟️', title: 'Exit ticket 3/3',
    question: 'Name one trade-off in running a data center.',
    time: 60, award: [1],
    note: 'Example: lower water use may need more cooling electricity.',
  },
  { type: 'leaderboard', section: 'Meeting 8', emoji: '🏆', title: 'Final standings' },
];
