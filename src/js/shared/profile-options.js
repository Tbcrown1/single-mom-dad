// Choices for the matchmaking fields. Used by the app, the demo backend and the server.
export const QUESTIONS = [
  { key: 'faithImportance', label: 'How important is shared faith?', options: ['Very important', 'Somewhat', 'Not important'] },
  { key: 'pace', label: 'How fast would you like things to move?', options: ['Take it slowly', 'Steady', 'Ready to settle down'] },
  { key: 'relocate', label: 'Would you move to another state for love?', options: ['Yes', 'Maybe', 'No'] },
  { key: 'partnerRole', label: 'A partner and your children', options: ['Actively co-parenting', 'Supportive friend first', 'We will see'] },
];

export const PROMPTS = [
  'My children would describe me as',
  'A perfect Saturday for us looks like',
  'What I learned from being a single parent',
  'I feel most loved when',
  'The meal I cook best',
  'What I want my next chapter to feel like',
];
export const MAX_PROMPTS = 3;
export const PROMPT_ANSWER_MAX = 160;

export const AVAILABILITY = ['Weekday mornings', 'School hours', 'Weekday evenings', "After the children's bedtime", 'Saturdays', 'Sundays'];

export const DAILY_PICKS = 5;
export const DISCOVER_PAGE = 20;
export const MESSAGE_PAGE = 30;
export const ONLINE_WINDOW_MS = 2 * 60_000;
