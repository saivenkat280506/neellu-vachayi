/** Mrs Rao shops at the market and packs the lunch for her family at home. */
import type { Dialogue } from '../sim/dialogue';

const DONE = 'talked-rao';
const M = 'Mrs Rao';

export const RAO: Dialogue = {
  id: 'rao',
  start: (state) => (state.flags.includes(DONE) ? 'again' : 'hello'),
  lines: {
    hello: {
      speaker: M,
      text: 'Come, come. The vegetables are fresh this time only. Do you want something?',
      as: {
        student: 'Come, come. The vegetables are fresh this time only. Are you buying for the hostel?',
        engineer: 'Come, come. The vegetables are fresh this time only. Are you buying for the house?',
        homemaker: 'Come, come. The vegetables are fresh this time only. Do you want anything?',
      },
      choices: [
        { text: 'I am putting together an insulated lunch box for families. Would you buy it?', next: 'praise' },
        { text: 'How does lunch reach your family from the market?', next: 'habit', trust: 1 },
      ],
    },
    praise: {
      speaker: M,
      text: 'Yes, of course, it sounds good. Bring it to the market, my neighbours will ask for one too.',
      choices: [
        { text: 'Sorry. What actually happens to the lunch at home?', next: 'habit', trust: 1 },
        { text: 'Thank you, I will not take your time.', next: 'end-praise' },
      ],
    },
    habit: {
      speaker: M,
      text: 'I pack my husband\'s lunch at half past ten, and he eats at one. By the time he opens it the rice has gone cold. Some days I buy hot food on the way back, it costs forty rupees for three people.',
      choices: [
        { text: 'Have you tried anything to keep it hot?', next: 'tried', evidence: 1, trust: 1 },
        { text: 'So you would buy a box like that?', next: 'praise' },
      ],
    },
    tried: {
      speaker: M,
      text: 'I bought a steel set with two jars, one thousand two hundred rupees. It keeps food hot, I will say that. But it is heavy to carry and I did not want to spend that much.',
      choices: [
        { text: 'What would make you buy a smaller one?', next: 'success', evidence: 1, trust: 1 },
        { text: 'Thank you, that is useful. Goodbye.', next: null },
      ],
    },
    success: {
      speaker: M,
      text: 'Around seven hundred rupees, it must wash easily and it must have a full year of warranty. My husband is careful with money. I am not, but seven hundred is fair.',
      lesson: 'Ask about price, cleaning and warranty. Those decide the sale, not the idea.',
      choices: [
        { text: 'That is a fair list. Thank you, Mrs Rao.', next: null, evidence: 1, trust: 1, flag: DONE },
      ],
    },
    'end-praise': {
      speaker: M,
      text: 'Good. Show it to me when it is ready.',
      choices: [{ text: 'Thank you.', next: null }],
    },
    again: {
      speaker: M,
      text: 'Come again. Ask the other women in the market, they will tell you more than I can.',
      choices: [{ text: 'I will. Thank you.', next: null }],
    },
  },
};
