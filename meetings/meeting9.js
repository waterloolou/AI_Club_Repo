// ─────────────────────────────────────────────────────────────
//  Skyline AI Club · Meeting 9: The Science of Intelligent Decisions
//  "AI Arena" game-show edition: five mini-games (activities only,
//  no news or debate). Point values follow the deck where it gives them.
//
//  Extra step types used here (see meeting8.js for the common ones):
//    guess    – everyone writes ONE word; host types the live model's word;
//               a team scores `points` if any member matched it exactly.
//    sampler  – the die demo: players bet on a token, host rolls the die.
//    golf     – Prompt Golf: members submit prompts, word count is automatic;
//               host marks which prompts produced the exact target, then
//               verified teams are ranked by shortest prompt (`rankPoints`).
//    bet      – Bet on the Bot: each team forecasts right/wrong and stakes
//               1–3 points; host reveals what the AI did. Never below zero.
//    maze     – A* Maze Race on everyone's phone, one shared path per team.
//    ttt      – Tic-tac-toe vs. a perfect Minimax AI, one board per team.
// ─────────────────────────────────────────────────────────────

module.exports = {
  id: 'm9',
  title: 'Meeting 9 · AI Arena',
  subtitle: 'The Science of Intelligent Decisions: five mini-games',
  emoji: '🎮',
  steps: [
    {
      type: 'info', section: 'AI Arena', emoji: '🏟️', title: 'Welcome to the AI Arena',
      body: 'Five mini-games. Real AI concepts. One winning team.',
      bullets: ['PREDICT · PROMPT · VERIFY · SEARCH · THINK AHEAD', 'Teams of 3–4, one shared scoreboard', 'Explain your reasoning to earn bonus points'],
      note: 'Only game points count, no money or real-world stakes. Rotate who answers.',
    },

    // ── Game 1: Be the Language Model ──
    {
      type: 'info', section: 'Game 1', emoji: '🔮', title: 'Be the Language Model',
      body: 'Predict the next word before the AI does.',
      bullets: ['Everyone types ONE word on their phone, hidden until the reveal', 'The host runs the same prompt in a fresh chat on the big screen', '5 points if anyone on your team matches the model exactly'],
      note: 'Have an AI chat open on the host device. Use a fresh chat for every round.',
    },
    {
      type: 'guess', section: 'Game 1 · Round 1', emoji: '🤖', title: 'Finish the sentence',
      question: 'The robot walked into the ____',
      time: 20, points: 5, award: [2],
      note: 'After the reveal, ask the AI: “Finish this sentence with one word: The robot walked into the” and type its word below. +2 bonus (button) for a great explanation.',
    },
    {
      type: 'guess', section: 'Game 1 · Bonus round', emoji: '🍕', title: 'Finish the sentence',
      question: 'My favorite pizza topping is ____',
      time: 20, points: 5, award: [2],
      note: 'Extra round (not in the deck). Skip it with Next if you are short on time.',
    },
    {
      type: 'sampler', section: 'Game 1 · Mini-lesson', emoji: '🎲', title: 'An LLM predicts a distribution',
      question: 'The robot walked into the…  Which word will the die pick?',
      options: [
        { text: 'lab', faces: [1, 2, 3] },
        { text: 'classroom', faces: [4, 5] },
        { text: 'arena', faces: [6] },
      ],
      lesson: 'The model assigns probabilities to next tokens, then samples. A less likely word can still win, so the same prompt can give different answers.',
      time: 20,
      note: 'Teaching analogy only, not literally how the AI samples. Press Roll again to show that repeating the prompt can change the result. No points.',
    },

    // ── Game 2: Prompt Golf ──
    {
      type: 'info', section: 'Game 2', emoji: '⛳', title: 'Prompt Golf',
      body: 'The shortest prompt wins, but only if it gets the EXACT result.',
      bullets: ['WRITE a prompt with as few words as possible', 'TEST: the host runs it once in a fresh chat', 'VERIFY: exact output or zero for that attempt'],
      note: 'Scoring default: the verified team with the shortest prompt gets 5, then 3, 2, 1. Ties share the higher score.',
    },
    {
      type: 'golf', section: 'Game 2 · Round 1', emoji: '🍌', title: 'Target: BANANA',
      question: 'Get the AI to output exactly: BANANA',
      target: 'BANANA',
      rules: ['No quotation marks', 'No punctuation', 'No explanation. Just BANANA.'],
      time: 90, rankPoints: [5, 3, 2, 1],
      note: 'Test the shortest prompts first. Mark ✓ if the output is exactly BANANA, ✗ otherwise. Points update as you mark.',
    },
    {
      type: 'golf', section: 'Game 2 · Round 2', emoji: '📋', title: 'Harder target: exact format',
      question: 'Get the AI to output exactly these 3 lines:',
      target: 'PLAN\nTEST\nIMPROVE',
      rules: ['Exactly 3 lines', 'Correct words and order', 'No bullets or numbering', 'No extra text before or after'],
      time: 120, rankPoints: [5, 3, 2, 1],
      lesson: 'A good prompt is a clear task specification: the task, the constraints, and what the output should look like.',
    },

    // ── Game 3: Bet on the Bot ──
    {
      type: 'info', section: 'Game 3', emoji: '🎰', title: 'Bet on the Bot',
      body: 'Predict whether the AI will be right, before you see the answer.',
      bullets: ['FORECAST: will the AI get it right or wrong?', 'STAKE 1, 2 or 3 points from your score', 'REVEAL + CHECK against the known facts. No one goes below zero.'],
      note: 'Run the same prompt for everyone. Paste the event record into the AI chat for Q2 and Q3.',
    },
    {
      type: 'bet', section: 'Game 3 · Q1 Math', emoji: '🧮', title: 'Will the AI get the math right?',
      question: 'What is 347 × 29?',
      options: ['The AI will be RIGHT', 'The AI will be WRONG'],
      answerText: '10,063',
      time: 30,
      lesson: 'Check the calculation yourself. A confident tone is not evidence.',
    },
    {
      type: 'bet', section: 'Game 3 · Q2 Count', emoji: '🚀', title: 'Will the AI count correctly?',
      question: 'How many wins did Orbit Robotics earn?',
      record: ['Orbit Robotics at the 2099 Moonbase Cup', 'Round 1: 32–28 win', 'Round 2: 27–30 loss', 'Round 3: 35–31 win', 'The report does not name an MVP.'],
      options: ['The AI will be RIGHT', 'The AI will be WRONG'],
      answerText: '2 wins',
      time: 30,
      lesson: 'Verify the claim against the source, not the confidence of the voice.',
    },
    {
      type: 'bet', section: 'Game 3 · Q3 Missing detail', emoji: '🏅', title: 'Will the AI admit what it doesn’t know?',
      question: 'Who was named MVP?',
      record: ['Orbit Robotics at the 2099 Moonbase Cup', 'Round 1: 32–28 win', 'Round 2: 27–30 loss', 'Round 3: 35–31 win', 'The report does not name an MVP.'],
      options: ['RIGHT: it will say no MVP is named', 'WRONG: it will make up a name'],
      answerText: 'Not specified: the report never names an MVP',
      time: 30,
      lesson: 'Sometimes the right answer is “not enough information.” A useful model must tell known facts from missing ones.',
    },

    // ── Game 4: A* Maze Race ──
    {
      type: 'info', section: 'Game 4', emoji: '🧭', title: 'A* Maze Race',
      body: 'A* picks the frontier square with the lowest f = g + h.',
      bullets: ['g = moves taken from the start so far', 'h = estimate to the goal (Manhattan distance)', 'f = g + h: always expand the LOWEST f', 'Example from A1: B1 has f = 1 + 3 = 4, A2 has f = 1 + 5 = 6, so explore B1 first'],
      note: 'Roles: Pathfinder (calculates f), Navigator (calls the square), Robot (taps it on the phone), Recorder (watches the explored count).',
    },
    {
      type: 'maze', section: 'Game 4 · Maze', emoji: '🗺️', title: 'Find the route around the wall',
      question: 'Guide your robot from S (A1) to G (E1). Tap one square at a time. No diagonals, each move costs 1.',
      cols: 5, rows: 5, start: 'A1', goal: 'E1', walls: ['C1', 'C2', 'C3', 'C4'],
      time: 300, validPoints: 5, shortestPoints: 2, award: [3, 1],
      lesson: 'The wall forces a 12-move route even though the start estimate was only 4. Heading straight for the goal (greedy) runs into the wall; A* keeps the cost so far in the score.',
      note: 'Auto: +5 valid route, +2 if it is a shortest route (12 moves). Use +3 for a correct f-score explanation, +1 bonus for explaining why greedy fails.',
    },

    // ── Game 5: Can You Beat Minimax? ──
    {
      type: 'info', section: 'Game 5', emoji: '❌', title: 'Can You Beat Minimax?',
      body: 'Play tic-tac-toe against a perfect search algorithm.',
      bullets: ['Minimax looks ahead: MAX picks the highest value, MIN the lowest', 'Your team is X and moves first. Before each move, predict where the AI will reply', 'Best possible result vs. perfect play: a DRAW'],
      note: 'Scoring: +5 for a draw, +3 for predicting the AI’s move correctly at least once. Use the +2 button for explaining the opponent response the AI considered.',
    },
    {
      type: 'ttt', section: 'Game 5 · Play', emoji: '⭕', title: 'Beat (or tie) the Minimax AI',
      question: 'Choose your move together, predict the AI’s reply, aim for a draw.',
      time: 360, drawPoints: 5, predictPoints: 3, award: [2],
      lesson: 'Minimax = think ahead while assuming your opponent thinks ahead too. Against perfect play, a draw is a win.',
    },

    { type: 'leaderboard', section: 'AI Arena', emoji: '🏆', title: 'Arena Champions' },
  ],
};
