/**
 * Optional errands around town. Each one starts by arriving at a place, has
 * two to four steps, a small choice, a small reward and a one-line lesson.
 * Narration only: nobody is voiced and the founder never speaks.
 */
export type ErrandPlace = 'home' | 'college' | 'chai' | 'market' | 'investor' | 'workshop' | 'courier';

export interface Effect {
  cash?: number;
  trust?: number;
  evidence?: number;
}

export interface ErrandChoice {
  id: string;
  label: string;
  /** What happens, starting "Because you ...". */
  result: string;
  effect?: Effect;
}

export interface ErrandStep {
  place: ErrandPlace;
  text: string;
  hours: number;
  choices?: ErrandChoice[];
}

export interface Errand {
  id: string;
  title: string;
  steps: ErrandStep[];
  reward: Effect;
  rewardText: string;
  lesson: string;
}

export const ERRANDS: Errand[] = [
  {
    id: 'chai-run', title: 'Deliver chai to Iqbal',
    steps: [
      { place: 'chai', text: 'Lakshmi has two glasses of chai ready and a customer waiting at the workshop who will not leave his lathe. She asks if you can carry them over before they go cold.', hours: 1 },
      { place: 'workshop', text: 'Iqbal wipes his hands and takes a glass. The second one is for his apprentice, who is not here.', hours: 0, choices: [
        { id: 'leave', label: 'Leave the second glass on the bench', result: 'Because you left it on the bench, it went cold before the apprentice came back.' },
        { id: 'find', label: 'Wait for the apprentice to arrive', result: 'Because you waited a few minutes, the apprentice got it hot and Iqbal noticed you stayed.', effect: { trust: 1 } },
      ] },
    ],
    reward: { cash: 40 }, rewardText: 'Lakshmi presses ₹40 into your hand for the trip.',
    lesson: 'Small favours build trust, and trust is how people start to buy from you.',
  },
  {
    id: 'umbrella', title: 'The lost umbrella',
    steps: [
      { place: 'market', text: 'A red umbrella is hooked on the corner of Mrs Rao’s stall. A stallholder says a student left it two days ago in the rain.', hours: 1 },
      { place: 'college', text: 'At the college gate a girl is looking for it, soaked. It is hers.', hours: 0, choices: [
        { id: 'return', label: 'Hand it back without asking for anything', result: 'Because you returned it freely, she told her classmates the new founder is easy to trust.', effect: { trust: 1 } },
        { id: 'ask', label: 'Ask her what she carries lunch in', result: 'Because you asked, she described the plastic box that leaks in her bag every week.', effect: { evidence: 1 } },
      ] },
    ],
    reward: { trust: 1 }, rewardText: 'She smiles and promises to tell her friends about you.',
    lesson: 'Helping first earns you the chance to ask second.',
  },
  {
    id: 'parcels', title: 'Carry parcels for Devi',
    steps: [
      { place: 'courier', text: 'Devi’s riders are short today. She asks you to carry three parcels to the market before noon.', hours: 1 },
      { place: 'market', text: 'You hand the parcels over at the market. The stallholder offers ₹120, or a free stack of packing cloth.', hours: 1, choices: [
        { id: 'cash', label: 'Take the ₹120', result: 'Because you took the cash, your money grew a little.', effect: { cash: 120 } },
        { id: 'cloth', label: 'Take the packing cloth for later boxes', result: 'Because you took the cloth, you will pack the first boxes neatly and customers will see the care.', effect: { trust: 1 } },
      ] },
    ],
    reward: { cash: 30 }, rewardText: 'Devi adds ₹30 for the extra stop.',
    lesson: 'Your time costs something every hour, so count it when you price a job.',
  },
  {
    id: 'tiffin-photo', title: 'Photograph a tiffin for Priya',
    steps: [
      { place: 'college', text: 'Priya is making a poster for the college notice board about lunch. She asks you to photograph real tiffins around town.', hours: 1 },
      { place: 'chai', text: 'At the chai stall a worker is eating from a battered steel tiffin. Lakshmi says she can arrange the shot.', hours: 1, choices: [
        { id: 'honest', label: 'Photograph the tiffin as it is, dents and all', result: 'Because you showed it honestly, the photo looks real and people recognise it.', effect: { evidence: 1 } },
        { id: 'tidy', label: 'Wipe it clean and arrange it nicely', result: 'Because you tidied it, the photo looks pretty, but nobody sees the real problem in it.' },
      ] },
      { place: 'college', text: 'You bring the photo back and Priya pins it to her poster with a small note: where it came from.', hours: 0 },
    ],
    reward: { trust: 1 }, rewardText: 'The poster gets your name in small print.',
    lesson: 'A true picture of the problem teaches more than a pretty one.',
  },
  {
    id: 'lid-test', title: 'Help Iqbal test a lid',
    steps: [
      { place: 'workshop', text: 'Iqbal has a new lid he wants tested properly. He hands you a sample box with a piece of coloured tape on it.', hours: 1 },
      { place: 'home', text: 'At home you fill the box with water and tuck it into your bag on its side for a whole afternoon.', hours: 1, choices: [
        { id: 'shake', label: 'Shake the bag around like a bus ride', result: 'Because you shook it hard, a thin line of water crept out of the seal.', effect: { evidence: 1 } },
        { id: 'still', label: 'Leave the bag still on the table', result: 'Because you left it still, it looked fine, but a bus ride is not still.' },
      ] },
      { place: 'workshop', text: 'You tell Iqbal what you saw, exactly as it happened. He writes it on the lid.', hours: 0 },
    ],
    reward: { trust: 1, evidence: 1 }, rewardText: 'Iqbal says your test is the first honest one he has had.',
    lesson: 'Test the way the product is really used, not the way you hope it is used.',
  },
  {
    id: 'ledger', title: 'Sort Ramesh’s receipts',
    steps: [
      { place: 'investor', text: 'Ramesh has a shoebox of paper receipts and a deadline. He asks for an hour of your time, in exchange for a coffee and a proper chat about money.', hours: 1 },
      { place: 'investor', text: 'Halfway through, you notice one receipt is for money that came in, and the rest are money that went out.', hours: 1, choices: [
        { id: 'cash', label: 'Sort them by what was spent and what came in', result: 'Because you separated money in from money out, he finally saw which weeks he had made a profit.', effect: { evidence: 1 } },
        { id: 'date', label: 'Just stack them by date', result: 'Because you only sorted by date, the pile looked tidy but told him nothing new.' },
      ] },
    ],
    reward: { cash: 100 }, rewardText: 'Ramesh slides ₹100 across the desk for your time.',
    lesson: 'Cash coming in and cash going out are two different stories; keep them apart.',
  },
  {
    id: 'rao-count', title: 'Count stock for Mrs Rao',
    steps: [
      { place: 'market', text: 'Mrs Rao’s stall has slow sales and she cannot tell why. She asks you to count what is on her shelves.', hours: 1 },
      { place: 'courier', text: 'You ask Devi which items her riders carry most often to this stall. Parcels from the market are mostly lunch boxes.', hours: 1, choices: [
        { id: 'tell', label: 'Tell Mrs Rao which items sell fastest', result: 'Because you shared the pattern, she moved the fast sellers to the front.', effect: { trust: 1 } },
        { id: 'keep', label: 'Keep it to yourself for your own plans', result: 'Because you kept it quiet, you now know a little more than the stall does.', effect: { evidence: 1 } },
      ] },
      { place: 'market', text: 'You go back to the stall with the count. Mrs Rao checks it twice and nods.', hours: 0 },
    ],
    reward: { cash: 60 }, rewardText: 'Mrs Rao pays you ₹60 for the count.',
    lesson: 'Knowing what really sells is worth more than guessing.',
  },
  {
    id: 'flyers', title: 'Put up flyers at the college',
    steps: [
      { place: 'market', text: 'A printer at the market will print twenty flyers for you. You can pay for good paper or use plain sheets.', hours: 1, choices: [
        { id: 'good', label: 'Pay ₹60 for good paper', result: 'Because you paid for good paper, the flyers look professional.', effect: { cash: -60, trust: 1 } },
        { id: 'plain', label: 'Use plain sheets', result: 'Because you used plain sheets, the flyers were cheap but easy to overlook.' },
      ] },
      { place: 'college', text: 'You pin the flyers around the college gate. A few students stop to read.', hours: 1 },
    ],
    reward: { evidence: 1 }, rewardText: 'Two students write down their names to hear about your box.',
    lesson: 'Spending a little on how you look can pay back, but only if people who see it can act on it.',
  },
  {
    id: 'amma-dal', title: 'Fetch Amma’s spices',
    steps: [
      { place: 'home', text: 'Amma gives you a list: cumin, turmeric and one jar of her favourite pickle from the market.', hours: 1 },
      { place: 'market', text: 'The pickle seller shows two jars: the small jar at ₹80, or a bigger one at ₹130 that Amma says goes bad before it is finished.', hours: 1, choices: [
        { id: 'small', label: 'Take the small jar at ₹80', result: 'Because you chose the small jar, nothing was wasted and Amma was pleased.', effect: { trust: 1 } },
        { id: 'big', label: 'Take the big jar for ₹130', result: 'Because you chose the big jar, half of it went bad a week later.' },
      ] },
      { place: 'home', text: 'Amma checks the list and smiles. She asks how your lunch box is coming along.', hours: 0 },
    ],
    reward: { cash: 50 }, rewardText: 'Amma gives you ₹50 from the kitchen tin, for the trip and a sweet.',
    lesson: 'Buying only what you can use before it spoils is the quiet start of good stock planning.',
  },
  {
    id: 'night-chai', title: 'Late chai for the night shift',
    steps: [
      { place: 'chai', text: 'Lakshmi is shutting up, but the night riders at the courier office still want chai. She asks you to carry a flask over.', hours: 1 },
      { place: 'courier', text: 'The riders eat as they stand and talk about a customer who returned a box last week because the lid would not shut.', hours: 1, choices: [
        { id: 'listen', label: 'Listen to the whole story', result: 'Because you listened, you learned exactly where that lid failed.', effect: { evidence: 1 } },
        { id: 'pitch', label: 'Tell them your box will never fail', result: 'Because you pitched instead of listening, they turned back to their chai.' },
      ] },
    ],
    reward: { cash: 40 }, rewardText: 'Lakshmi pays ₹40 for the late trip.',
    lesson: 'Listening to a complaint about someone else’s product is free research on your own.',
  },
];
