/**
 * Day events: something that happens in the morning, with two or three
 * choices. Each choice has an immediate "because you" result and may leave a
 * delayed consequence a few days later. Narration only.
 */
import type { Effect } from './errands';

export interface DelayedResult {
  afterDays: number;
  /** Shown in a later morning. */
  text: string;
  effect?: Effect;
}

export interface EventOption {
  label: string;
  /** Starts "Because you ...". */
  because: string;
  effect?: Effect;
  /** Hours lost tomorrow (never below one hour left). */
  hoursLost?: number;
  delayed?: DelayedResult;
}

export interface DayEvent {
  id: string;
  title: string;
  text: string;
  /** Chapter ids this makes sense in. */
  chapters: string[];
  minDay: number;
  /** Last day it can happen, for events tied to the fair. */
  maxDay?: number;
  options: EventOption[];
}

export const DAY_EVENTS: DayEvent[] = [
  {
    id: 'rival-box', title: 'A cheaper box in the shop',
    text: 'A shop on the main road now sells a plain steel box for ₹90 less than anything you have in mind. People are looking at it.',
    chapters: ['ask', 'decide', 'debrief', 'product', 'product-done', 'money'], minDay: 2,
    options: [
      { label: 'Go and look at it closely', because: 'Because you went to look, you saw its lid has no seal at all.', effect: { evidence: 1 } },
      { label: 'Ignore it and stay on your plan', because: 'Because you ignored it, you saved the hour but lost the chance to learn from it.', delayed: { afterDays: 2, text: 'A neighbour asks why your idea costs more than the shop box. You had no answer ready.', effect: { trust: -1 } } },
      { label: 'Ask three people why they would pay more', because: 'Because you asked, you now know what people would pay extra for.', hoursLost: 1, delayed: { afterDays: 2, text: 'One of the three people stops you to say they told a friend about your idea.', effect: { trust: 1 } } },
    ],
  },
  {
    id: 'rain-delay', title: 'Heavy rain',
    text: 'It poured all night. Roads are slow and deliveries around town are late.',
    chapters: ['product-done', 'money', 'sell', 'complaint', 'batch'], minDay: 3,
    options: [
      { label: 'Pay ₹60 for a rickshaw to keep your appointments', because: 'Because you paid for the rickshaw, you kept your plans on time.', effect: { cash: -60 } },
      { label: 'Wait it out and plan at home', because: 'Because you waited, you lost part of today but spent nothing.', hoursLost: 1 },
      { label: 'Spend the wet morning at the chai stall listening', because: 'Because you sat with the regulars, you heard how rain ruins their bags.', effect: { evidence: 1 }, delayed: { afterDays: 1, text: 'Lakshmi tells her morning customers to expect your boxes. A few say they will look.', effect: { trust: 1 } } },
    ],
  },
  {
    id: 'college-order', title: 'A college club wants boxes',
    text: 'The college cultural club needs tiffins for an event and has heard about your idea. They want a quote.',
    chapters: ['sell', 'complaint', 'batch', 'aftermath'], minDay: 6,
    options: [
      { label: 'Quote a fair price and ask for a written order', because: 'Because you asked for a written order, they took you seriously and told you exactly what they need.', effect: { evidence: 1 }, delayed: { afterDays: 3, text: 'The club tells others you ask for a fair price and keep promises.', effect: { trust: 1 } } },
      { label: 'Promise a big discount to win it', because: 'Because you cut your price to win it, they agreed, but your margin is thin.', delayed: { afterDays: 2, text: 'Other customers hear about the discount and ask for it too. Holding your price is hard.', effect: { trust: -1 } } },
      { label: 'Say you need to check stock first', because: 'Because you checked stock, you promised only what you could deliver.', effect: { evidence: 1 } },
    ],
  },
  {
    id: 'price-rise', title: 'The supplier raises a price',
    text: 'A message from the supplier says raw steel has gone up, and freight is now extra. Quotes made last week no longer hold.',
    chapters: ['product', 'product-done', 'money', 'sell'], minDay: 4,
    options: [
      { label: 'Pay the ₹150 freight and keep the order', because: 'Because you paid the freight, your order stayed on schedule.', effect: { cash: -150, trust: 1 } },
      { label: 'Negotiate for a smaller increase', because: 'Because you negotiated, you saved part of it but spent time on calls.', hoursLost: 1, effect: { cash: -60 } },
      { label: 'Ask two other suppliers for quotes', because: 'Because you compared quotes, you now have real numbers for your next order.', effect: { evidence: 1 }, delayed: { afterDays: 2, text: 'The first supplier hears you compared quotes and sharpens a later offer.', effect: { trust: 1 } } },
    ],
  },
  {
    id: 'review-spreads', title: 'A review spreads',
    text: 'A customer has told half the lane what they thought of your box, and people stop you in the street about it.',
    chapters: ['complaint', 'batch', 'aftermath', 'returns'], minDay: 8,
    options: [
      { label: 'Thank them and ask what to improve', because: 'Because you thanked and asked, they gave you a clear list of fixes.', effect: { evidence: 1 }, delayed: { afterDays: 2, text: 'The review gets kinder after you fixed the first thing on the list.', effect: { trust: 1 } } },
      { label: 'Argue the points you disagree with', because: 'Because you argued, the story spread further and sounded worse.', effect: { trust: -1 }, delayed: { afterDays: 2, text: 'Neighbours still repeat the argument and not the review.', effect: { trust: -1 } } },
      { label: 'Say nothing and let it settle', because: 'Because you said nothing, the talk drifted on its own.' },
    ],
  },
  {
    id: 'festival-rush', title: 'The Diwali fair rush',
    text: 'The town is buying sweets and lamps, and the fair committee has a few spare tables at the edge of the square.',
    chapters: ['sell', 'complaint', 'batch', 'aftermath', 'returns'], minDay: 10, maxDay: 29,
    options: [
      { label: 'Book a small table for ₹150', because: 'Because you booked a table, strangers saw your box in daylight.', effect: { cash: -150 }, delayed: { afterDays: 2, text: 'Several fair visitors stop you to ask about the box they saw at your table, and what they ask tells you what they want.', effect: { evidence: 1, trust: 1 } } },
      { label: 'Ask Mrs Rao to put one out on her stall', because: 'Because you asked Mrs Rao, your box sat among everyday things people already trust.', effect: { trust: 1 } },
      { label: 'Skip the fair rush', because: 'Because you skipped it, you saved money, but the festival crowd walked by without knowing you.' },
    ],
  },
  {
    id: 'power-cut', title: 'A power cut',
    text: 'The lights are out across the lane. Shops are shut early and the street is full of people with nothing to do.',
    chapters: ['ask', 'decide', 'product', 'sell', 'aftermath'], minDay: 3,
    options: [
      { label: 'Walk the lane and talk to people', because: 'Because you walked and talked, you heard about lunch habits in the dark.', effect: { evidence: 1 } },
      { label: 'Stay in and rest', because: 'Because you rested, you start tomorrow fresh.' },
      { label: 'Help a neighbour carry water', because: 'Because you helped, a neighbour will remember you.', effect: { trust: 1 }, hoursLost: 1 },
    ],
  },
  {
    id: 'amma-call', title: 'Amma asks how it is going',
    text: 'Amma phones from the village and wants to know if the lunch box is real yet. She does not push, but you can hear the hope.',
    chapters: ['ask', 'decide', 'debrief', 'product', 'product-done', 'money', 'sell'], minDay: 5,
    options: [
      { label: 'Tell her the truth, including what has not worked', because: 'Because you told the truth, she gave you a plain piece of advice about listening.', effect: { evidence: 1 } },
      { label: 'Tell her everything is perfect', because: 'Because you said everything is perfect, she relaxed, but you carry that now.', delayed: { afterDays: 3, text: 'Amma tells aunties the lunch box is ready. Now you have to deliver.', effect: { trust: -1 } } },
      { label: 'Ask her how she handled slow months in her kitchen', because: 'Because you asked, she told you she always set aside a week of cash.', effect: { trust: 1 } },
    ],
  },
  {
    id: 'rival-stall', title: 'Another founder visits',
    text: 'A young man from the next town is asking people about lunch boxes. He is polite, and he has a notebook like yours.',
    chapters: ['ask', 'decide', 'debrief', 'sell', 'aftermath', 'returns'], minDay: 4,
    options: [
      { label: 'Share notes honestly', because: 'Because you shared notes, you each learned something you had missed.', effect: { evidence: 1 } },
      { label: 'Keep your plans close', because: 'Because you kept your plans close, nothing was lost but nothing was gained.' },
      { label: 'Offer to introduce him to Iqbal', because: 'Because you introduced him, Iqbal was glad you brought work his way.', effect: { trust: 1 } },
    ],
  },
  {
    id: 'bag-day', title: 'A market day crowd',
    text: 'It is the weekly market day. Everyone carries bags, baskets and lunch, and the lanes are full.',
    chapters: ['ask', 'decide', 'sell', 'complaint', 'batch', 'aftermath', 'returns'], minDay: 2,
    options: [
      { label: 'Watch how people carry lunch for an hour', because: 'Because you watched, you counted how many bags were already damp.', effect: { evidence: 1 }, hoursLost: 1 },
      { label: 'Walk through, noting prices', because: 'Because you noted prices, you know what people really spend on a lunch box.', delayed: { afterDays: 1, text: 'Your notes on market prices help you set a clearer number.', effect: { evidence: 1 } } },
      { label: 'Treat yourself to a chai and rest', because: 'Because you rested, you start tomorrow in a good mood.' },
    ],
  },
];
