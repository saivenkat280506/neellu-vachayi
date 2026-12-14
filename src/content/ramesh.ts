/** Ramesh works in an office where the food goes cold before the lunch break ends. */
import type { Dialogue } from '../sim/dialogue';

const DONE = 'talked-ramesh';
const R = 'Ramesh';

export const RAMESH: Dialogue = {
  id: 'ramesh',
  start: (state) => (state.flags.includes(DONE) ? 'again' : 'hello'),
  lines: {
    hello: {
      speaker: R,
      text: 'Do not stand in the gate, the trucks come at eleven. Are you here for some delivery?',
      as: {
        student: 'Do not stand in the gate, the trucks come at eleven. Are you here for the office?',
        engineer: 'Do not stand in the gate, the trucks come at eleven. Are you here for a delivery?',
        homemaker: 'Do not stand in the gate, the trucks come at eleven. Are you here to see somebody?',
      },
      choices: [
        { text: 'I am working on an insulated lunch box that stays hot for hours. Would you buy it?', next: 'praise' },
        { text: 'How do you carry your lunch to the office?', next: 'habit', trust: 1 },
      ],
    },
    praise: {
      speaker: R,
      text: 'Good product, I am sure. Yes, I would buy one. Everyone at my desk complains about cold food.',
      choices: [
        { text: 'Sorry. What actually happens to your lunch during the day?', next: 'habit', trust: 1 },
        { text: 'That is fine. Thank you.', next: 'end-praise' },
      ],
    },
    habit: {
      speaker: R,
      text: 'A steel tiffin in a cloth bag, the same as my father carried. We eat at one o\'clock, and by half past the dal is cold and the rice is dry.',
      choices: [
        { text: 'Have you tried anything to keep the food hot?', next: 'tried', evidence: 1, trust: 1 },
        { text: 'So you would buy one like mine?', next: 'praise' },
      ],
    },
    tried: {
      speaker: R,
      text: 'Yes. An electric box from an online advert, eighteen hundred rupees. It wanted a plug at my desk, and there was no socket there. I returned it after a month.',
      choices: [
        { text: 'What would work in a normal office day?', next: 'success', evidence: 1, trust: 1 },
        { text: 'Thanks, that is useful. Goodbye.', next: null },
      ],
    },
    success: {
      speaker: R,
      text: 'Four hours of hot food, no electricity and no microwave in the office. If it does that, I will buy one for me and for the two men in my cabin.',
      lesson: 'Ask how long the food must stay hot and how it can be heated at work.',
      choices: [
        { text: 'That is a clear list. Thank you, Ramesh.', next: null, evidence: 1, trust: 1, flag: DONE },
      ],
    },
    'end-praise': {
      speaker: R,
      text: 'Do it. No harm in trying. I am going inside now.',
      choices: [{ text: 'Thank you.', next: null }],
    },
    again: {
      speaker: R,
      text: 'You are still here. Ask the delivery boys and the tea stall man, they carry food all day as well.',
      choices: [{ text: 'I will. Thank you.', next: null }],
    },
  },
};
