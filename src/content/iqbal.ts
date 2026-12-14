/** Iqbal supplies spare parts to three workshops and eats his lunch on the road. */
import type { Dialogue } from '../sim/dialogue';

const DONE = 'talked-iqbal';
const I = 'Iqbal';

export const IQBAL: Dialogue = {
  id: 'iqbal',
  start: (state) => (state.flags.includes(DONE) ? 'again' : 'hello'),
  lines: {
    hello: {
      speaker: I,
      text: 'You want something? I have two boxes of bearings in the jeep, I can show you.',
      // Iqbal speaks the same way to everybody, so there is no per-character wording here.
      choices: [
        { text: 'I am testing an insulated lunch box. Would you buy it?', next: 'praise' },
        { text: 'How do you manage lunch between the workshops?', next: 'habit', trust: 1 },
      ],
    },
    praise: {
      speaker: I,
      text: 'Good idea. Yes, I will buy one, my lunch is cold every single day.',
      choices: [
        { text: 'Sorry. What happens to your food out on the road?', next: 'habit', trust: 1 },
        { text: 'Alright, thank you.', next: 'end-praise' },
      ],
    },
    habit: {
      speaker: I,
      text: 'I start at one garage at nine, then two more before one o\'clock. The food sits in the jeep, the sun comes through the glass, and by the time I stop to eat it is cold. Then I eat a bun with tea.',
      choices: [
        { text: 'Have you tried anything to keep it hot?', next: 'tried', evidence: 1, trust: 1 },
        { text: 'So you would buy one?', next: 'praise' },
      ],
    },
    tried: {
      speaker: I,
      text: 'I tried a cloth cover with a hot water bottle inside, two hundred and fifty rupees. The bottle burst in my bag and everything got wet. I threw the cover away.',
      choices: [
        { text: 'What would a box need to survive your day?', next: 'success', evidence: 1, trust: 1 },
        { text: 'Thank you. Goodbye.', next: null },
      ],
    },
    success: {
      speaker: I,
      text: 'It has to be hard, not soft, because my lunch sits next to spanners and bolts. And it must not leak in a bag that goes up and down in a jeep.',
      lesson: 'Ask where the box will be kept and what will happen to it on the way.',
      choices: [
        { text: 'That is a clear list. Thank you, Iqbal.', next: null, evidence: 1, trust: 1, flag: DONE },
      ],
    },
    'end-praise': {
      speaker: I,
      text: 'Send it to the garage, I will tell the men there.',
      choices: [{ text: 'Thank you.', next: null }],
    },
    again: {
      speaker: I,
      text: 'Come back later. Ask the mechanics, they all eat at the same hour every day.',
      choices: [{ text: 'I will. Thank you.', next: null }],
    },
  },
};
