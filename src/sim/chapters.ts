import type { GameState } from './save';

export const INTERVIEWS: string[] = [
  'talked-lakshmi',
  'talked-priya',
  'talked-ramesh',
  'talked-iqbal',
  'talked-devi',
  'talked-rao',
];

export const ANGLES: { id: 'hot' | 'leakproof' | 'style'; title: string; pitch: string }[] = [
  {
    id: 'hot',
    title: 'Keep lunch hot',
    pitch: 'Help people get a warm lunch when they are away from home.',
  },
  {
    id: 'leakproof',
    title: 'Stop the leaks',
    pitch: 'Make containers that do not leak in bags on the bus.',
  },
  {
    id: 'style',
    title: 'Carry it with style',
    pitch: 'Make lunch containers people are happy to carry.',
  },
];

const hasFlag = (state: GameState, prefix: string): boolean =>
  state.flags.some((flag) => flag.startsWith(prefix));

export type Chapter =
  | 'spark' | 'ask' | 'decide' | 'debrief' | 'product' | 'product-done'
  | 'money' | 'sell' | 'complaint' | 'batch' | 'aftermath' | 'returns' | 'bankrupt' | 'ending';

export function chapterOf(state: GameState): Chapter {
  if (!hasFlag(state, 'angle-')) return 'spark';
  const interviews = INTERVIEWS.filter((flag) => state.flags.includes(flag)).length;
  if (interviews < 4) return 'ask';
  if (!hasFlag(state, 'decision-')) return 'decide';
  if (state.flags.includes('decision-go') && state.flags.includes('product-started')) {
    if (!state.flags.includes('product-done')) return 'product';
    if (!state.flags.includes('money-started')) return 'product-done';
    if (!state.funding || !['accepted', 'bootstrapped'].includes(state.funding.status)) return 'money';
    // Continue an R6 save through its existing weekly sales and returns flow.
    if (!state.customerStory && state.sales) {
      if (state.sales.status === 'bankrupt') return 'bankrupt';
      if (state.sales.status !== 'complete') return 'sell';
      if (state.returnProgress?.index === 3) return 'ending';
      return 'returns';
    }
    const customerSales = state.customerStory?.roundSales ?? state.customerStory?.sales ?? [];
    if (!state.customerStory || customerSales.filter((sale) => sale.outcome === 'sold').length < 5) return 'sell';
    if (state.customerStory.complaint !== 'resolved') return 'complaint';
    if (!state.customerStory.batchChoice) return 'batch';
    if (state.customerStory.weeks.length < 3) return 'aftermath';
    if (state.returnProgress?.index === 3) return 'ending';
    return 'returns';
  }
  return 'debrief';
}

export function chooseAngle(state: GameState, id: string): GameState {
  if (chapterOf(state) !== 'spark' || !ANGLES.some((angle) => angle.id === id)) return state;
  return { ...state, flags: [...state.flags, `angle-${id}`] };
}

export function decide(state: GameState, choice: 'go' | 'change' | 'stop'): GameState {
  if (chapterOf(state) !== 'decide') return state;
  if (choice === 'change') {
    return {
      ...state,
      flags: state.flags.filter((flag) => !flag.startsWith('angle-') && !flag.startsWith('decision-')),
    };
  }
  return { ...state, flags: [...state.flags, `decision-${choice}`] };
}

export function debrief(state: GameState): { verdict: string; strong: boolean; lessons: string[] } {
  const choice = state.flags.find((flag) => flag.startsWith('decision-'))?.slice('decision-'.length);
  if (choice === 'go') {
    if (state.evidence < 8) {
      return {
        verdict: 'You are going ahead with little evidence. Test the idea before spending much.',
        strong: false,
        lessons: ['Talk to more people.', 'Look for clear signs they need this.'],
      };
    }
    return {
      verdict: 'You have evidence to support a careful first step.',
      strong: true,
      lessons: ['Start small.', 'Keep listening as you build.'],
    };
  }
  if (choice === 'stop' && state.evidence < 8) {
    return {
      verdict: 'You stopped before the evidence was strong. That is a wise founder’s choice.',
      strong: true,
      lessons: ['Protect your time and money.', 'A new idea can begin with what you learned.'],
    };
  }
  if (choice === 'stop') {
    return {
      verdict: 'You chose not to pursue this idea, even with evidence in hand.',
      strong: true,
      lessons: ['Use what you learned on your next idea.', 'You can choose a different problem.'],
    };
  }
  return {
    verdict: 'You have not made a decision yet.',
    strong: false,
    lessons: ['Listen to people.', 'Choose a next step when you are ready.'],
  };
}

export function objective(state: GameState): string {
  const chapter = chapterOf(state);
  if (chapter === 'spark') return 'Choose a problem angle to explore.';
  if (chapter === 'ask') {
    const count = INTERVIEWS.filter((flag) => state.flags.includes(flag)).length;
    return `Talk to people about the problem (${count} of 4).`;
  }
  if (chapter === 'decide') return 'Decide whether to go ahead, change the idea, or stop.';
  if (chapter === 'product') return 'Choose a supplier and plan your first product order.';
  if (chapter === 'product-done') return 'Review your first product order and remaining money.';
  if (chapter === 'money') return 'Choose how to fund the next step: bootstrap or pitch for an investment.';
  if (chapter === 'sell') {
    const progress = state.customerStory;
    const names = [
      ['lakshmi', 'Lakshmi'], ['priya', 'Priya'], ['ramesh', 'Ramesh'], ['iqbal', 'Iqbal'],
      ['devi', 'Devi'], ['rao', 'Mrs Rao'], ['stroller-east', 'Mohan'], ['stroller-west', 'Kavya'],
    ] as const;
    if (progress) {
      const roundSales = progress.roundSales ?? progress.sales;
      const bought = roundSales.filter((sale) => sale.outcome === 'sold').length;
      const possible = names.filter(([id]) => {
        const attempts = roundSales.filter((sale) => sale.customerId === id);
        return !attempts.some((sale) => sale.outcome === 'sold') && attempts.length < 2;
      }).length;
      const retryable = names.filter(([id]) => {
        const attempts = roundSales.filter((sale) => sale.customerId === id);
        return !attempts.some((sale) => sale.outcome === 'sold') && attempts.length === 1;
      }).map(([, name]) => name);
      const unasked = names.filter(([id]) => !progress.asked.includes(id)).map(([, name]) => name);
      if (bought + Math.min(possible, progress.stock) < 5) return `Only ${bought} of 5 sales can still be reached this round. Review feedback and retry.`;
      if (bought < 5) return `Find 5 customers (${bought} bought): ${[...unasked, ...retryable].join(', ') || 'review the customer feedback'}.`;
    }
    const remaining = names.filter(([id]) => !progress?.asked.includes(id)).map(([, name]) => name);
    return `Find your first 5 customers: sell to ${remaining.join(', ') || 'the people who are ready to try again'}.`;
  }
  if (chapter === 'complaint') return 'A customer says the lid leaks. Hear them out and choose how to respond.';
  if (chapter === 'batch') return 'A supplier is already making 100 boxes. Decide what to do with the batch.';
  if (chapter === 'aftermath') return `Follow the batch decision through week ${(state.customerStory?.weeks.length ?? 0) + 1} of 3.`;
  if (chapter === 'returns') return 'Inspect and decide what to do with three customer returns.';
  if (chapter === 'bankrupt') return 'The business ran out of cash and stock. Retry the selling chapter.';
  if (chapter === 'ending') return 'Review the journey, the money, and what to try next.';
  return 'Review what you learned and your decision.';
}
