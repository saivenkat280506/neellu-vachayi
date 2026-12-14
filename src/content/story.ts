/**
 * Story text: the personal opening, a short beat for each chapter, and the
 * night hints. Narration and cards only; nobody speaks here, and the founder
 * never speaks. Pure data.
 */
import type { CharacterId } from '../sim/characters';

export const FAIR_DAY = 30;

export interface OpeningCard {
  title: string;
  text: string;
}

export const OPENINGS: Record<CharacterId, OpeningCard[]> = {
  student: [
    { title: 'Cold rice, again', text: 'The canteen runs out of rice by ten past one, so you carry lunch from home. By the time you eat it, the rice is cold and your bag smells of dal.' },
    { title: 'Amma wakes at five', text: 'Amma packs it anyway. Half her early morning ends in a soggy bag at the back of a classroom. It bothers you more than it should.' },
    { title: 'A promise to Amma', text: 'You promise her you will build a better lunch box, and earn your first real rupee of profit before the town’s Diwali fair on day 30. She laughs, then ties a few sweets into your bag.' },
  ],
  engineer: [
    { title: 'Dal on the laptop', text: 'Last month a lid gave way on the bus, and dal soaked through your office bag. The laptop survived. Your afternoon meeting did not go well.' },
    { title: 'Amma notices', text: 'Amma sees you scrubbing the bag and says nothing for a minute. Then she says that a man who can build prototypes should be able to fix a lid.' },
    { title: 'A promise to Amma', text: 'You promise her you will earn your first real rupee of profit from a better lunch box before the town’s Diwali fair on day 30. Your hours are few, so you will have to use them well.' },
  ],
  homemaker: [
    { title: 'Four tiffins every morning', text: 'You pack lunches for the whole family before sunrise, and half of them come home with a leaked lid or cold food. Every neighbour on your lane says the same.' },
    { title: 'Amma’s old kitchen', text: 'Amma ran a small tiffin kitchen once, and she taught you that people pay for food that arrives well. You think about that every time you wash a stained lid.' },
    { title: 'A promise to Amma', text: 'You promise her you will earn your first real rupee of profit from a better lunch box before the town’s Diwali fair on day 30. She presses her old tiffin key into your hand.' },
  ],
};

/** One or two sentences when a chapter begins. The spark chapter is the opening. */
export const BEATS: Record<string, { title: string; text: string }> = {
  ask: { title: 'Is it only you?', text: 'You have an idea, but one person’s annoyance is not a market. Six people in town might tell you what they really do at lunch.' },
  decide: { title: 'What did you hear?', text: 'You have listened. Now the choice is yours: go ahead, change the idea, or stop.' },
  debrief: { title: 'Look back first', text: 'Before you spend a rupee, read what your listening is really telling you.' },
  product: { title: 'Boxes in your hands', text: 'You cannot sell a promise. You need real boxes, and a supplier you can trust with Amma’s deadline.' },
  'product-done': { title: 'The order is in', text: 'The boxes are on their way. Each day of waiting is a day off the road to the fair.' },
  money: { title: 'Where does the money come from?', text: 'Stock, samples and repairs all cost cash. Choose how to fund the next step.' },
  sell: { title: 'Five who will pay', text: 'The boxes are here. Now five real people must decide a box is worth their rupees.' },
  complaint: { title: 'Word travels', text: 'In a small town news moves faster than a courier, and so does a leak.' },
  batch: { title: 'A hundred boxes', text: 'The supplier is already making a hundred boxes. If the lid problem is inside every one, the next call matters.' },
  aftermath: { title: 'The weeks after', text: 'A hard call shows what it was worth over a few weeks. Watch what it does to your cash and your name.' },
  returns: { title: 'Boxes come back', text: 'Returns land on the counter. Each one is a customer telling you what you missed.' },
  bankrupt: { title: 'The cash is gone', text: 'Running out of money is a lesson, not the end. Look at what happened and try the round again.' },
  ending: { title: 'Amma asks', text: 'You have come a long way from cold rice and leaky lids. Amma asks how it went, and you have a story to tell her.' },
};

/** A line for tomorrow, by chapter. */
export const HINTS: Record<string, string> = {
  spark: 'Tomorrow: keep an eye out for gold sparkles around town.',
  ask: 'Tomorrow: talk to more people about how they carry lunch.',
  decide: 'Tomorrow: go home and decide whether to go on.',
  debrief: 'Tomorrow: look back at what you learned, then start building.',
  product: 'Tomorrow: visit the workshop and plan your first order.',
  'product-done': 'Tomorrow: check the order at the workshop.',
  money: 'Tomorrow: talk money at the investor office.',
  sell: 'Tomorrow: find another customer for your boxes.',
  complaint: 'Tomorrow: a customer may come looking for you.',
  batch: 'Tomorrow: call the supplier about the batch.',
  aftermath: 'Tomorrow: see how the weeks after your call turned out.',
  returns: 'Tomorrow: open the returns at the courier office.',
  bankrupt: 'Tomorrow: start the sales round again.',
  ending: 'Tomorrow: go home and look back on the whole story.',
};

/** Small daily living cost in rupees, by founder. */
export const LIVING_COST: Record<CharacterId, number> = { student: 30, engineer: 60, homemaker: 45 };
