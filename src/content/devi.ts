/** Devi makes deliveries on a two-wheeler and also handles returns for a shop. */
import type { Dialogue } from '../sim/dialogue';

const DONE = 'talked-devi';
const D = 'Devi';

export const DEVI: Dialogue = {
  id: 'devi',
  start: (state) => (state.flags.includes(DONE) ? 'again' : 'hello'),
  lines: {
    hello: {
      speaker: D,
      text: 'Careful, I am on a delivery run. What do you want?',
      as: {
        student: 'Careful, I am on a delivery run to the college. What do you want?',
        engineer: 'Careful, I am on a delivery run. What do you want?',
        homemaker: 'Careful, I am on a delivery run to the market. What do you want?',
      },
      choices: [
        { text: 'I am trying out an insulated lunch box for delivery riders. Would you buy it?', next: 'praise' },
        { text: 'How do you handle lunch between deliveries?', next: 'habit', trust: 1 },
      ],
    },
    praise: {
      speaker: D,
      text: 'Nice. Yes, tell me the price and I will take one.',
      choices: [
        { text: 'Sorry. What actually happens to your food on the road?', next: 'habit', trust: 1 },
        { text: 'Thank you, goodbye.', next: 'end-praise' },
      ],
    },
    habit: {
      speaker: D,
      text: 'I ride the two-wheeler all morning, ten deliveries, then more after lunch. My food is in a steel box, and by the time I stop it is only room temperature. Often I just drink tea instead.',
      choices: [
        { text: 'Have you tried anything to keep it hot?', next: 'tried', evidence: 1, trust: 1 },
        { text: 'So you would buy one?', next: 'praise' },
      ],
    },
    tried: {
      speaker: D,
      text: 'Last year I carried a hot water bag in a cloth pouch. By noon the water was cold and the food was only lukewarm. I did not buy another one.',
      choices: [
        { text: 'What would make it worth carrying every day?', next: 'success', evidence: 1, trust: 1 },
        { text: 'Thanks for telling me. Goodbye.', next: null },
      ],
    },
    success: {
      speaker: D,
      text: 'It must be light, because I carry it all day on the bike. And if it fails I want to be able to return it. I handle returns for other people, I know how shopkeepers treat a customer who comes back.',
      lesson: 'A return promise is part of the product, and weight matters for people on the move.',
      choices: [
        { text: 'That is a fair list. Thank you, Devi.', next: null, evidence: 1, trust: 1, flag: DONE },
      ],
    },
    'end-praise': {
      speaker: D,
      text: 'Okay. I will think about it. Ride safe.',
      choices: [{ text: 'Thank you.', next: null }],
    },
    again: {
      speaker: D,
      text: 'You again. Ask the shopkeepers near the market, they eat at noon and complain every day.',
      choices: [{ text: 'I will. Thank you.', next: null }],
    },
  },
};
