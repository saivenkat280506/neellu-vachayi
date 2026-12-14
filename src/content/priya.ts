/** Priya is a college student. Her lunch comes from home and is cold by her last class. */
import type { Dialogue } from '../sim/dialogue';

const DONE = 'talked-priya';
const P = 'Priya';

export const PRIYA: Dialogue = {
  id: 'priya',
  start: (state) => (state.flags.includes(DONE) ? 'again' : 'hello'),
  lines: {
    hello: {
      speaker: P,
      text: 'You are not from this college. Are you looking for somebody?',
      as: {
        student: 'You are not from this college. Are you here for the admissions desk?',
        engineer: 'You are not from this college. Are you here for a workshop in this college?',
        homemaker: 'You are not from this college. Are you here to see somebody?',
      },
      choices: [
        { text: 'I am building an insulated lunch box. Would you buy it?', next: 'praise' },
        { text: 'How do you carry your lunch to college?', next: 'habit', trust: 1 },
      ],
    },
    praise: {
      speaker: P,
      text: 'It sounds good. Yes, I would buy one, if you put it on sale at the canteen.',
      choices: [
        { text: 'Sorry. I want to know what actually happens to your lunch.', next: 'habit', trust: 1 },
        { text: 'That is all I wanted to know. Thank you.', next: 'end-praise' },
      ],
    },
    habit: {
      speaker: P,
      text: 'My mother packs it in a steel tiffin inside a cloth bag. By the time my last class starts at one o\'clock, the rice has already gone cold and the dal has turned into oil and water.',
      choices: [
        { text: 'What have you already tried to keep it hot?', next: 'tried', evidence: 1, trust: 1 },
        { text: 'So you would buy a box like mine?', next: 'praise' },
      ],
    },
    tried: {
      speaker: P,
      text: 'Last year I bought a cheap steel box from a shop near the gate, three hundred and fifty rupees. The rubber ring broke and the gravy leaked into my bag and onto my notes.',
      choices: [
        { text: 'What would a good box have to do for you?', next: 'success', evidence: 1, trust: 1 },
        { text: 'Thank you, that is useful. Goodbye.', next: null },
      ],
    },
    success: {
      speaker: P,
      text: 'It has to fit inside my backpack and it must not leak. If the food is still hot at one o\'clock, I will ask my father to buy one for me.',
      lesson: 'Leaking, weight and how long it must stay hot decide the design.',
      choices: [
        { text: 'Thank you, that tells me what to build first.', next: null, evidence: 1, trust: 1, flag: DONE },
      ],
    },
    'end-praise': {
      speaker: P,
      text: 'Good luck with it. I hope the canteen stocks it.',
      choices: [{ text: 'Thank you.', next: null }],
    },
    again: {
      speaker: P,
      text: 'You again? Go and ask the canteen staff and the students near the gate. Everyone has a story about a cold lunch.',
      choices: [{ text: 'I will. Thank you.', next: null }],
    },
  },
};
