/** Lakshmi runs the chai stall. The first lesson: ask what people did, not what they think. */
import type { Dialogue } from '../sim/dialogue';

const DONE = 'talked-lakshmi';
const L = 'Lakshmi';

export const LAKSHMI: Dialogue = {
  id: 'lakshmi',
  start: (state) => (state.flags.includes(DONE) ? 'again' : 'hello'),
  lines: {
    hello: {
      speaker: L,
      text: 'Chai? Sit. You look like someone with something on their mind.',
      as: {
        student: 'Chai? No classes today? You look like someone with something on their mind.',
        engineer: 'Chai, saab? Long day at the office? Something is on your mind.',
        homemaker: 'Meera! The usual? You look like you have been planning something.',
      },
      choices: [
        { text: 'I want to sell a lunch box that keeps food hot. Would you buy it?', next: 'praise' },
        { text: 'How do you bring your own lunch to the stall?', next: 'lunch', trust: 1 },
        { text: 'My lunch box will be the best in India. You must buy one!', next: 'push', trust: -1 },
      ],
    },
    praise: {
      speaker: L,
      text: 'Arre, very nice idea! Of course I would buy. All the best!',
      lesson: 'Kind words cost nothing. "I would buy it" is an opinion, not proof.',
      choices: [
        { text: 'Great, I have my first customer!', next: 'end-praise' },
        { text: 'Thank you. But tell me, how did you carry lunch yesterday?', next: 'lunch', trust: 1 },
      ],
    },
    push: {
      speaker: L,
      text: 'Hmm. Everyone who sits here has the best thing in India. Drink your chai.',
      lesson: 'Pushing a product ends the chance to learn about the person.',
      choices: [
        { text: 'Sorry. May I ask how you carry your own lunch?', next: 'lunch', trust: 1 },
        { text: 'You will see.', next: 'end-push' },
      ],
    },
    lunch: {
      speaker: L,
      text: 'A steel dabba from home. By one o’clock the rice is cold, and there is no time to heat it.',
      lesson: 'A real habit and a real problem. This is evidence.',
      choices: [
        { text: 'What have you tried to fix that?', next: 'tried', evidence: 1, trust: 1 },
        { text: 'So you would pay for a box that keeps it hot, right?', next: 'praise' },
      ],
    },
    tried: {
      speaker: L,
      text: 'Last winter I bought an insulated box for ₹450. The lid leaked dal into my bag. Back to steel.',
      lesson: 'Money already spent shows the problem matters, and shows what failed.',
      choices: [
        { text: 'Where did it leak, and what did you do then?', next: 'detail', evidence: 1, trust: 1 },
        { text: 'Mine will not leak. Promise you will buy it.', next: 'push', trust: -1 },
      ],
    },
    detail: {
      speaker: L,
      text: 'At the rubber ring. The shop would not take it back. If a box does not leak, and I can return it if it does, I would try one.',
      lesson: 'Two things to solve: the seal and returns. Now ask others before you spend money.',
      choices: [{ text: 'That helps a lot. Thank you, Lakshmi.', next: null, evidence: 1, trust: 1, flag: DONE }],
    },
    'end-praise': {
      speaker: L,
      text: 'Yes, yes. Come again!',
      lesson: 'You learned nothing you can build on. Talk to her again and ask about what she actually does.',
      choices: [{ text: 'Leave', next: null }],
    },
    'end-push': {
      speaker: L,
      text: 'Mm. Next customer!',
      lesson: 'Talk to her again, and ask before you tell.',
      choices: [{ text: 'Leave', next: null }],
    },
    again: {
      speaker: L,
      text: 'Back again? Remember: the lid must not leak. Go and ask a few more people.',
      choices: [{ text: 'I will. See you.', next: null }],
    },
  },
};
