/**
 * Missions: what each chapter asks of the player, as a short title, a list of
 * steps and the place in town where it happens.
 *
 * Pure rules: no DOM and no three.js. The place is named by its id string, so
 * the world can find it; the rules never need to know where it stands.
 */
import { chapterOf, INTERVIEWS, objective, type Chapter } from './chapters';
import { canOfferCustomer, STORY_CUSTOMERS } from './customers';
import type { GameState } from './save';
import { NOTICES, NOTICES_TO_DECIDE } from '../content/notices';

/** How many things the player has noticed around town. */
export function noticedCount(state: GameState): number {
  return NOTICES.filter((n) => state.flags.includes(`noticed-${n.id}`)).length;
}

/** A place in town, by the same id the map uses. */
export type MissionPlace = 'home' | 'college' | 'chai' | 'market' | 'investor' | 'workshop' | 'courier';

export interface MissionStep {
  label: string;
  done: boolean;
}

export interface Mission {
  chapter: Chapter;
  /** Chapter number for the tracker, 1-based. */
  number: number;
  title: string;
  /** One line on what to do now. */
  goal: string;
  /** Where the chapter is played, if it is played at a place. */
  place: MissionPlace | null;
  /** What pressing E at that place does, e.g. "Meet the supplier". */
  action: string | null;
  steps: MissionStep[];
}

/** The order the tracker counts chapters in. */
const ORDER: Chapter[] = [
  'spark', 'ask', 'decide', 'debrief', 'product', 'product-done', 'money', 'sell',
  'complaint', 'batch', 'aftermath', 'returns', 'ending',
];

/** Title, place and action of every chapter. */
const PLAN: Record<Chapter, { title: string; place: MissionPlace | null; action: string | null }> = {
  spark: { title: 'A town full of lunches', place: 'home', action: 'Choose your idea' },
  ask: { title: 'Ask the town', place: null, action: null },
  decide: { title: 'Go, change or stop', place: 'home', action: 'Decide at home' },
  debrief: { title: 'Look back', place: 'home', action: 'Review at home' },
  product: { title: 'Buy your first stock', place: 'workshop', action: 'Meet the supplier' },
  'product-done': { title: 'Check the order', place: 'workshop', action: 'Check the order' },
  money: { title: 'Find the money', place: 'investor', action: 'Talk money' },
  sell: { title: 'First five customers', place: null, action: null },
  complaint: { title: 'A leaky lid', place: null, action: null },
  batch: { title: '100 boxes in production', place: 'workshop', action: 'Call the supplier' },
  aftermath: { title: 'The weeks after', place: 'workshop', action: 'See the weeks ahead' },
  returns: { title: 'Returns desk', place: 'courier', action: 'Open the returns' },
  bankrupt: { title: 'Out of cash', place: 'home', action: 'Start the sales again' },
  ending: { title: 'Your story so far', place: 'home', action: 'Look back' },
};

const NAMES: Record<string, string> = {
  'talked-lakshmi': 'Lakshmi at the chai stall',
  'talked-priya': 'Priya at the college',
  'talked-ramesh': 'Ramesh at the investor office',
  'talked-iqbal': 'Iqbal at the workshop',
  'talked-devi': 'Devi at the courier',
  'talked-rao': 'Mrs Rao at the market',
};

/** The mission the player is on now. */
export function missionOf(state: GameState): Mission {
  const chapter = chapterOf(state);
  const plan = PLAN[chapter];
  const number = Math.max(1, ORDER.indexOf(chapter) + 1);
  let steps: MissionStep[] = [];
  if (chapter === 'spark') {
    const found = NOTICES.filter((n) => state.flags.includes(`noticed-${n.id}`));
    steps = found.map((n) => ({ label: n.title, done: true }));
    for (let i = found.length; i < NOTICES_TO_DECIDE; i++) steps.push({ label: 'Something to notice…', done: false });
    if (found.length < NOTICES_TO_DECIDE) {
      return {
        chapter, number, title: plan.title,
        goal: `Explore and notice how people carry and eat lunch (${found.length} of ${NOTICES_TO_DECIDE}). Look for the gold sparkles.`,
        place: null, action: null, steps,
      };
    }
    return { chapter, number, title: plan.title, goal: 'You have seen enough to start. Go home and choose your idea.', place: plan.place, action: plan.action, steps };
  }
  if (chapter === 'ask') {
    steps = INTERVIEWS.map((flag) => ({ label: NAMES[flag] ?? flag, done: state.flags.includes(flag) }));
  } else if (chapter === 'sell') {
    const progress = state.customerStory;
    const sales = progress?.roundSales ?? progress?.sales ?? [];
    steps = STORY_CUSTOMERS.map((c) => {
      const sold = sales.some((s) => s.customerId === c.id && s.outcome === 'sold');
      const open = canOfferCustomer(state, c.id);
      return { label: sold ? `${c.name} bought one` : open ? c.name : `${c.name} (not now)`, done: sold };
    });
  }
  return { chapter, number, title: plan.title, goal: objective(state), place: plan.place, action: plan.action, steps };
}
