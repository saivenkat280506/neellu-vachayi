/** The five-day story: pure data and rules, no DOM. */
import { POT_LITRES, type ObstacleKind } from './rules';

export type Speaker = 'warden' | 'ravi' | 'chinna' | 'anna' | 'you';
export type Mood = 'smile' | 'worried' | 'joy';
export interface Line { who: Speaker; text: string; mood?: Mood }
export interface Day {
  title: string;
  goal: number;
  seconds: number;
  kinds: ObstacleKind[];
  rush: boolean;
  dark: boolean;
  before: Line[];
  after: Line[];
}

export const NAMES: Record<Speaker, string> = { warden: 'Warden Sir', ravi: 'Ravi (roommate)', chinna: 'Chinna (at the tap)', anna: 'Chai Anna', you: 'You' };

export const DAYS: Day[] = [
  {
    title: 'Day 1 · The motor is dead', goal: 30, seconds: 120, kinds: ['slipper'], rush: false, dark: false,
    before: [
      { who: 'warden', text: 'Ayyo! The motor burnt out again. Tank is empty, boys.', mood: 'worried' },
      { who: 'ravi', text: 'No water means no bath. No bath means... I am skipping class.', mood: 'smile' },
      { who: 'warden', text: 'You. Yes, you with the pot. Water duty. Tap is downstairs, tank is upstairs. Simple.', mood: 'worried' },
    ],
    after: [
      { who: 'warden', text: 'Hmm. Not bad. Tomorrow also, ok?', mood: 'smile' },
      { who: 'ravi', text: 'Bro, you are the hostel\'s new motor.', mood: 'joy' },
    ],
  },
  {
    title: 'Day 2 · Freshly mopped', goal: 45, seconds: 150, kinds: ['slipper', 'wet'], rush: false, dark: false,
    before: [
      { who: 'chinna', text: 'Anna, I mopped the stairs. Very shiny now.', mood: 'smile' },
      { who: 'you', text: 'Chinna... why would you mop TODAY?' },
      { who: 'chinna', text: 'Cleanliness is next to godliness, anna.', mood: 'joy' },
    ],
    after: [{ who: 'chinna', text: 'See? Stairs are clean AND you are clean. Double service.', mood: 'joy' }],
  },
  {
    title: 'Day 3 · The colony dog', goal: 60, seconds: 150, kinds: ['slipper', 'wet', 'dog'], rush: false, dark: false,
    before: [
      { who: 'anna', text: 'Water carrier! One cutting chai on the house.', mood: 'smile' },
      { who: 'anna', text: 'Careful ra, the colony dog thinks that staircase is his.', mood: 'worried' },
      { who: 'ravi', text: 'He took one of my slippers last week. Only one. He has taste.', mood: 'smile' },
    ],
    after: [{ who: 'anna', text: 'Dog respects you now. Chala rare honour.', mood: 'joy' }],
  },
  {
    title: 'Day 4 · Exam rush hour', goal: 75, seconds: 180, kinds: ['slipper', 'wet', 'dog', 'roommate'], rush: true, dark: false,
    before: [
      { who: 'warden', text: 'Exams tomorrow. Everybody bathing at once. Rush hour on the stairs.', mood: 'worried' },
      { who: 'ravi', text: 'I will help! ...by staying out of your way. Mostly.', mood: 'smile' },
    ],
    after: [
      { who: 'ravi', text: 'Seventy-five litres, bro. Even the motor never did that.', mood: 'joy' },
      { who: 'warden', text: 'Electrician comes day after. One more day, ok?', mood: 'smile' },
    ],
  },
  {
    title: 'Day 5 · Power cut', goal: 90, seconds: 180, kinds: ['slipper', 'wet', 'dog', 'roommate'], rush: true, dark: true,
    before: [
      { who: 'warden', text: 'Power cut! Full building dark. Abba, what a week.', mood: 'worried' },
      { who: 'chinna', text: 'Anna, use your phone torch... oh. Your hands are full.', mood: 'smile' },
      { who: 'you', text: 'One last tank. For the hostel.' },
    ],
    after: [
      { who: 'warden', text: 'The electrician fixed the motor. Water is coming by itself now.', mood: 'smile' },
      { who: 'ravi', text: 'Neellu vachayi! Neellu vachayi!', mood: 'joy' },
      { who: 'warden', text: 'And you: hostel captain from tomorrow. Smile, it is a promotion.', mood: 'joy' },
    ],
  },
];

/** 0 for a lost day; 1 for finishing, +1 for a tidy carry, +1 for time to spare. */
export function stars(day: Day, won: boolean, spilledPots: number, timeLeft: number): number {
  if (!won) return 0;
  return 1 + (spilledPots * POT_LITRES <= day.goal * 0.2 ? 1 : 0) + (timeLeft >= day.seconds * 0.2 ? 1 : 0);
}

export interface Progress { unlocked: number; stars: number[] }
const KEY = 'neellu:story';
export const fresh = (): Progress => ({ unlocked: 0, stars: DAYS.map(() => 0) });

/** Record a finished day: unlock the next one and keep the best stars. */
export function record(p: Progress, day: number, earned: number): Progress {
  const next = { unlocked: p.unlocked, stars: [...p.stars] };
  next.stars[day] = Math.max(next.stars[day] ?? 0, earned);
  if (earned > 0) next.unlocked = Math.min(DAYS.length - 1, Math.max(next.unlocked, day + 1));
  return next;
}

export function load(store: Pick<Storage, 'getItem'> | null): Progress {
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? 'null') as Partial<Progress> | null;
    if (!raw || typeof raw.unlocked !== 'number' || !Array.isArray(raw.stars)) return fresh();
    const base = fresh();
    return { unlocked: Math.max(0, Math.min(DAYS.length - 1, Math.floor(raw.unlocked))), stars: base.stars.map((_, i) => Math.max(0, Math.min(3, Number(raw.stars![i]) || 0))) };
  } catch { return fresh(); }
}
export function save(store: Pick<Storage, 'setItem'> | null, p: Progress): void {
  try { store?.setItem(KEY, JSON.stringify(p)); } catch { /* storage blocked */ }
}
