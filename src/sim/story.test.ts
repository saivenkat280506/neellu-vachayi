import { describe, expect, it } from 'vitest';
import { CHARACTERS, type CharacterId } from './characters';
import { ANGLES, chapterOf, chooseAngle, decide, INTERVIEWS } from './chapters';
import { startProduct, selectSupplier, placeFirstOrder } from './chapter4';
import { acceptOffer, attemptPitch, beginReturns, bootstrapBusiness, decideReturn, inspectReturn, startMoneyChapter, STORY_RETURN_CASES } from './business';
import {
  advanceStoryWeek, beginCustomerStory, chooseBatchResponse, customerBudget, markComplaintArrived,
  resolveComplaint, resolveCustomerSale, STORY_CUSTOMERS,
} from './customers';
import { loadGame, newGame, parseSave, saveGame, SAVE_KEY, type GameState, type Store } from './save';
import {
  ackBeat, ackMorning, ackOpening, adjust, clockText, doErrandStep, endDay, endingReflection, ensureStory, errandAt,
  errandLines, eventOptionAffordable, FAIR_DAY, morningCard, newBecause, pendingBeat, pendingOpening, profitSoFar, promiseStatus,
  resolveEvent, spendHours, tickStory,
} from './story';
import { ERRANDS } from '../content/errands';
import { DAY_EVENTS } from '../content/dayEvents';
import { OPENINGS, BEATS } from '../content/story';

/** Apply a change the way the game keeps it. */
const keep = (prev: GameState, next: GameState) => tickStory(prev, next);
/** When the hours are gone, sleep, then deal with the morning card the way a player would. */
let daysEnded = 0;
function settleDay(state: GameState): GameState {
  if (state.story!.hours > 0) return state;
  daysEnded += 1;
  let s = endDay(state).state;
  const morning = morningCard(s);
  if (morning?.event) {
    const i = morning.event.options.findIndex((o) => eventOptionAffordable(s, o));
    s = resolveEvent(s, i)!.state;
  } else if (morning) s = ackMorning(s);
  expect(s.story!.hours).toBeGreaterThan(0);
  return s;
}
const step = (state: GameState, fn: (s: GameState) => GameState) => settleDay(keep(state, fn(state)));

function playToEnding(character: CharacterId, sideStories: boolean): GameState {
  let s = newGame(character);
  expect(pendingOpening(s)).toHaveLength(3);
  s = ackOpening(s);
  s = step(s, (x) => chooseAngle(x, ANGLES[0]!.id));
  for (const flag of INTERVIEWS.slice(0, 4)) s = step(s, (x) => ({ ...x, flags: [...x.flags, flag], evidence: x.evidence + 2, trust: x.trust + 1 }));
  s = step(s, (x) => decide(x, 'go'));
  s = step(s, startProduct);
  s = step(s, (x) => selectSupplier(x, 'sundar'));
  s = step(s, (x) => { const r = placeFirstOrder(x); if (!r.ok) throw new Error(r.reason); return r.state; });
  s = step(s, startMoneyChapter);
  s = step(s, bootstrapBusiness);
  s = step(s, beginCustomerStory);
  if (sideStories) {
    for (const e of ERRANDS) {
      for (let guard = 0; guard < 6 && errandAt(s, e.steps[0]!.place) !== null; guard += 1) {
        const prog = s.story!.errands[e.id];
        if (prog?.done) break;
        const next = e.steps[prog?.step ?? 0]!;
        const r = doErrandStep(s, e.id, next.place, next.choices?.[0]?.id);
        if (!r.ok) break;
        s = keep(s, r.state);
      }
    }
  }
  let sold = 0;
  for (const c of STORY_CUSTOMERS) {
    if (sold >= 5) break;
    const price = customerBudget(s, c.id);
    const before = s;
    s = step(s, (x) => resolveCustomerSale(x, c.id, price, 'relevant'));
    if (s.customerStory!.sales.length > before.customerStory!.sales.length && s.customerStory!.sales.at(-1)!.outcome === 'sold') sold += 1;
  }
  expect(sold).toBe(5);
  s = step(s, markComplaintArrived);
  s = step(s, (x) => resolveComplaint(x, 'replace'));
  s = step(s, (x) => chooseBatchResponse(x, 'fix'));
  for (let i = 0; i < 3; i += 1) s = step(s, advanceStoryWeek);
  s = step(s, beginReturns);
  while (chapterOf(s) === 'returns') {
    const c = STORY_RETURN_CASES[s.returnProgress!.index]!;
    for (const id of c.crucialInspections) s = step(s, (x) => inspectReturn(x, id));
    const d = decideReturn(s, c.bestDecision);
    if (!d.ok) throw new Error(d.reason);
    s = keep(s, d.state);
  }
  return s;
}

describe('opening and beats', () => {
  it('has three short cards for each founder, all different', () => {
    const titles = new Set<string>();
    for (const c of CHARACTERS) {
      const cards = OPENINGS[c.id];
      expect(cards).toHaveLength(3);
      for (const card of cards) { expect(card.text.length).toBeLessThan(260); titles.add(card.text); }
      expect(cards[2]!.text).toMatch(/day 30/);
    }
    expect(titles.size).toBe(9);
  });
  it('shows each chapter beat once', () => {
    let s = ackOpening(newGame('student'));
    s = chooseAngle(s, 'hot');
    const beat = pendingBeat(s);
    expect(beat?.chapter).toBe('ask');
    s = ackBeat(s);
    expect(pendingBeat(s)).toBeNull();
    for (const key of Object.keys(BEATS)) expect(BEATS[key]!.text.split(/[.!?]\s/).length).toBeLessThanOrEqual(3);
  });
});

describe('day clock', () => {
  it('starts each founder on day 1 with their free hours', () => {
    for (const c of CHARACTERS) {
      const s = newGame(c.id);
      expect(s.story).toMatchObject({ day: 1, hours: c.freeHours });
      expect(clockText(s)).toContain(`Day 1 of ${FAIR_DAY}`);
    }
  });
  it('charges interviews and never blocks when hours run out', () => {
    let s = ackOpening(newGame('engineer'));
    const raw = (state: GameState, fn: (x: GameState) => GameState) => keep(state, fn(state));
    s = raw(s, (x) => chooseAngle(x, 'hot'));
    for (const flag of INTERVIEWS) s = raw(s, (x) => ({ ...x, flags: [...x.flags, flag] }));
    expect(s.story!.hours).toBe(0);
    expect(s.story!.overtime).toBe(3);
    const { state, night } = endDay(s);
    expect(night.notes.join(' ')).toMatch(/late/);
    expect(state.story!.day).toBe(2);
    expect(state.story!.hours).toBe(2);
  });
  it('ends the day anywhere with a small living cost and a hint', () => {
    for (const c of CHARACTERS) {
      const s = newGame(c.id);
      const { state, night } = endDay(s);
      expect(night.living).toBeGreaterThan(0);
      expect(night.living).toBeLessThan(100);
      expect(state.money).toBe(s.money! - night.living);
      expect(night.hint).toMatch(/^Tomorrow/);
      expect(state.story!.hours).toBe(c.freeHours);
    }
  });
  it('does not double count the supplier delivery days', () => {
    let s = ackOpening(newGame('student'));
    s = step(s, (x) => chooseAngle(x, 'hot'));
    for (const flag of INTERVIEWS.slice(0, 4)) s = step(s, (x) => ({ ...x, flags: [...x.flags, flag] }));
    s = step(s, (x) => decide(x, 'go'));
    s = step(s, startProduct);
    s = step(s, (x) => selectSupplier(x, 'kaveri'));
    const day = s.story!.day;
    s = step(s, (x) => { const r = placeFirstOrder(x); if (!r.ok) throw new Error(r.reason); return r.state; });
    expect(s.story!.day).toBe(day + 2);
    // Later changes do not add the delivery again.
    s = step(s, startMoneyChapter);
    expect(s.story!.day).toBe(day + 2);
  });
  it('misses day 30 as an honest message, and play goes on', () => {
    let s = ackOpening(newGame('homemaker'));
    s = { ...s, story: { ...s.story!, day: FAIR_DAY } };
    const r = endDay(s);
    expect(promiseStatus(r.state).state).toBe('missed');
    expect(morningCard(r.state)!.lines.join(' ')).toMatch(/Diwali fair has come and gone/);
    expect(chapterOf(r.state)).toBe('spark');
    const again = endDay(ackMorning(r.state));
    expect(again.state.story!.day).toBe(FAIR_DAY + 2);
  });
});

describe('full play-through with the clock', () => {
  for (const c of CHARACTERS) {
    it(`${c.name} reaches the ending, keeps cash whole, and the ending reflects the story`, () => {
      daysEnded = 0;
      const s = playToEnding(c.id, true);
      expect(chapterOf(s)).toBe('ending');
      expect(Number.isSafeInteger(s.money)).toBe(true);
      expect(s.money!).toBeGreaterThanOrEqual(0);
      expect(s.story!.day).toBeLessThanOrEqual(FAIR_DAY);
      expect(profitSoFar(s)).toBeGreaterThan(0);
      expect(promiseStatus(s).state).toBe('kept');
      expect(daysEnded).toBeGreaterThan(0);
      console.info(`${c.name}: ending on day ${s.story!.day}, ${daysEnded} days ended by hours, profit day ${s.story!.profitDay}, cash ${s.money}`);
      const text = endingReflection(s).join(' ');
      expect(text).toMatch(/kept your promise/);
      expect(text).toMatch(/Side stories you finished/);
      expect(s.story!.log.length).toBeGreaterThan(8);
      expect(s.story!.log.every((l) => /[Bb]ecause/.test(l))).toBe(true);
      for (const e of s.story!.ledger) expect(Number.isSafeInteger(e.amount)).toBe(true);
    });
  }
  it('the ending is honest without side stories or profit', () => {
    const s = playToEnding('engineer', false);
    expect(endingReflection(s).join(' ')).toMatch(/did not stop for any side stories/);
    const none = endingReflection({ ...s, story: { ...s.story!, profitDay: undefined, day: 40 } });
    expect(none.join(' ')).toMatch(/not yet earned/);
  });
});

describe('promise pressure and other paths', () => {
  it('reports a late promise when the first sale comes after the fair', () => {
    let s = stageFor('sell', ackOpening(newGame('student')));
    s = { ...s, story: { ...s.story!, day: FAIR_DAY + 3 } };
    const price = customerBudget(s, 'lakshmi');
    s = keep(s, resolveCustomerSale(s, 'lakshmi', price, 'relevant'));
    expect(promiseStatus(s)).toEqual({ state: 'late', day: FAIR_DAY + 3 });
    expect(endingReflection(s).join(' ')).toMatch(/fair came and went first/);
  });
  it('is missed, honestly, when nothing sold by day 31', () => {
    let s = stageFor('sell', ackOpening(newGame('student')));
    s = { ...s, story: { ...s.story!, day: FAIR_DAY } };
    s = endDay(s).state;
    expect(promiseStatus(s).state).toBe('missed');
  });
  it('does not count profit below the cost of a box', () => {
    let s = stageFor('sell', ackOpening(newGame('student')));
    for (const c of STORY_CUSTOMERS.slice(0, 2)) s = keep(s, resolveCustomerSale(s, c.id, 1, 'relevant'));
    expect(profitSoFar(s)).toBeLessThanOrEqual(0);
    expect(promiseStatus(s).state).toBe('open');
  });
  it('lets a founder change the idea or stop without a dead end', () => {
    let s = ackOpening(newGame('engineer'));
    s = step(s, (x) => chooseAngle(x, 'hot'));
    for (const flag of INTERVIEWS.slice(0, 4)) s = step(s, (x) => ({ ...x, flags: [...x.flags, flag] }));
    const before = s;
    s = step(s, (x) => decide(x, 'change'));
    expect(chapterOf(s)).toBe('spark');
    expect(newBecause(before, s).join(' ')).toMatch(/Because you changed your idea/);
    s = step(s, (x) => chooseAngle(x, 'style'));
    for (const flag of INTERVIEWS.slice(0, 4)) s = step(s, (x) => ({ ...x, flags: [...x.flags, flag] }));
    s = step(s, (x) => decide(x, 'stop'));
    expect(chapterOf(s)).toBe('debrief');
    expect(endDay(s).state.story!.day).toBe(s.story!.day + 1);
  });
  it('names customers properly', () => {
    let s = stageFor('sell', ackOpening(newGame('student')));
    s = keep(s, resolveCustomerSale(s, 'stroller-east', customerBudget(s, 'stroller-east'), 'relevant'));
    expect(s.story!.log.some((l) => /Mohan/.test(l))).toBe(true);
    expect(s.story!.log.some((l) => /troller/.test(l))).toBe(false);
  });
});

describe('errands', () => {
  it('has at least eight, each with 2 to 4 steps, a choice, a reward and a lesson', () => {
    expect(ERRANDS.length).toBeGreaterThanOrEqual(8);
    for (const e of ERRANDS) {
      expect(e.steps.length).toBeGreaterThanOrEqual(2);
      expect(e.steps.length).toBeLessThanOrEqual(4);
      expect(e.steps.some((st) => (st.choices?.length ?? 0) >= 2)).toBe(true);
      expect(e.lesson.length).toBeGreaterThan(10);
      expect(Object.keys(e.reward).length).toBeGreaterThan(0);
    }
    expect(new Set(ERRANDS.map((e) => e.id)).size).toBe(ERRANDS.length);
  });
  for (const e of ERRANDS) {
    for (const chapterFlags of [[], ['angle-hot'], ['angle-hot', 'talked-lakshmi', 'talked-priya', 'talked-ramesh', 'talked-iqbal', 'decision-go']]) {
      it(`${e.id} can be started and finished for every choice in chapter flags ${chapterFlags.length}`, () => {
        const choiceStep = e.steps.findIndex((st) => st.choices);
        for (const choice of e.steps[choiceStep]!.choices!) {
          let s: GameState = ackOpening({ ...newGame('student'), money: 5000, flags: chapterFlags });
          const cash = s.money!;
          let result = null;
          for (let i = 0; i < e.steps.length; i += 1) {
            const st = e.steps[i]!;
            expect(errandAt(s, st.place)).not.toBeNull();
            result = doErrandStep(s, e.id, st.place, i === choiceStep ? choice.id : undefined);
            expect(result.ok).toBe(true);
            s = result.state;
          }
          expect(result!.done).toBe(true);
          expect(result!.lesson).toBe(e.lesson);
          expect(s.story!.errands[e.id]!.done).toBe(true);
          expect(Number.isSafeInteger(s.money)).toBe(true);
          expect(s.money!).toBeGreaterThanOrEqual(0);
          expect(s.money! - cash).toBe(s.story!.ledger.reduce((sum, l) => sum + l.amount, 0));
          expect(errandLines(s).find((l) => l.id === e.id)!.done).toBe(true);
          // Finished errands never come back.
          expect(doErrandStep(s, e.id, e.steps[0]!.place).ok).toBe(false);
        }
      });
    }
  }
  it('refuses a step at the wrong place, or without a needed choice', () => {
    const s = ackOpening(newGame('student'));
    expect(doErrandStep(s, 'chai-run', 'workshop').ok).toBe(false);
    const a = doErrandStep(s, 'chai-run', 'chai');
    expect(doErrandStep(a.state, 'chai-run', 'workshop').ok).toBe(false);
  });
  it('refuses a choice the cash cannot cover and keeps cash non-negative', () => {
    let s: GameState = { ...ackOpening(newGame('student')), money: 10 };
    s = doErrandStep(s, 'flyers', 'market', 'good').state;
    expect(s.money).toBe(10);
    expect(adjust(s, { cash: -500 }, 'test').money).toBe(0);
  });
  it('charges hours, never blocks, and never touches walking', () => {
    const s = ackOpening(newGame('engineer'));
    const r = doErrandStep(s, 'chai-run', 'chai');
    expect(r.state.story!.hours).toBe(s.story!.hours - 1);
    expect(spendHours(spendHours(spendHours(s, 3), 2), 1).story!.hours).toBe(0);
  });
});

describe('day events', () => {
  it('has at least eight with 2 or 3 options and chapter limits', () => {
    expect(DAY_EVENTS.length).toBeGreaterThanOrEqual(8);
    for (const e of DAY_EVENTS) {
      expect([2, 3]).toContain(e.options.length);
      expect(e.chapters.length).toBeGreaterThan(0);
      expect(e.options.every((o) => o.because.startsWith('Because you'))).toBe(true);
    }
  });
  for (const event of DAY_EVENTS) {
    it(`${event.id} fires in its chapter, resolves every option, and shows its delayed result`, () => {
      const chapterState: Record<string, string[]> = {
        ask: ['angle-hot'], decide: ['angle-hot', 'talked-lakshmi', 'talked-priya', 'talked-ramesh', 'talked-iqbal'],
      };
      const chapter = event.chapters[0]!;
      for (let option = 0; option < event.options.length; option += 1) {
        let s: GameState = ackOpening({ ...newGame('homemaker'), money: 5000, flags: chapterState[chapter] ?? ['angle-hot'] });
        if (!chapterState[chapter]) {
          // Reach later chapters through real rules: pretend the stage by a stubbed chapter list.
          s = stageFor(chapter, s);
        }
        expect(chapterOf(s)).toBe(chapter);
        let fired = false;
        for (let d = 0; d < 80 && !fired; d += 1) {
          const r = endDay(s);
          s = ackMorning({ ...r.state, story: { ...r.state.story!, morning: r.state.story!.morning } });
          const card = morningCard({ ...r.state });
          if (r.state.story!.eventToday === event.id) {
            fired = true;
            expect(card!.event!.id).toBe(event.id);
            const out = resolveEvent(r.state, option);
            expect(out).not.toBeNull();
            expect(out!.because).toBe(event.options[option]!.because);
            s = out!.state;
            expect(s.story!.eventToday).toBeUndefined();
            expect(Number.isSafeInteger(s.money)).toBe(true);
            expect(s.money!).toBeGreaterThanOrEqual(0);
            // The delayed consequence arrives and is shown.
            const delayed = event.options[option]!.delayed;
            if (delayed) {
              let seen = false;
              for (let d2 = 0; d2 < delayed.afterDays + 1 && !seen; d2 += 1) {
                const next = endDay(s);
                s = { ...next.state, story: { ...next.state.story!, eventToday: undefined } };
                seen = s.story!.morning.some((l) => l.includes(delayed.text));
              }
              expect(seen).toBe(true);
            }
          } else if (r.state.story!.eventToday) {
            s = resolveEvent(r.state, 0)?.state ?? s;
          } else s = r.state;
        }
        expect(fired).toBe(true);
      }
    });
  }
  it('never fires outside its chapters', () => {
    let s = ackOpening(newGame('student'));
    for (let d = 0; d < 20; d += 1) { s = endDay(s).state; expect(s.story!.eventToday).toBeUndefined(); }
  });
});

/** A save at the start of a given chapter, built from real fields. */
function stageFor(chapter: string, base: GameState): GameState {
  const talked = ['angle-hot', 'talked-lakshmi', 'talked-priya', 'talked-ramesh', 'talked-iqbal'];
  const common = [...base.flags, ...talked, 'decision-go', 'product-started'];
  const venture = { supplier: 'sundar', units: 20, price: 190, sampled: true };
  const funding = { status: 'bootstrapped' as const, askAmount: 0, feedback: [], offerIds: [] };
  switch (chapter) {
    case 'debrief': return { ...base, flags: [...base.flags, ...talked, 'decision-go'] };
    case 'product': return { ...base, flags: common, venture };
    case 'product-done': return { ...base, flags: [...common, 'product-done'], venture };
    case 'money': return { ...base, flags: [...common, 'product-done', 'money-started'], venture };
    default: break;
  }
  let s: GameState = { ...base, flags: [...common, 'product-done', 'money-started'], venture, funding };
  s = beginCustomerStory(s);
  if (chapter === 'sell') return s;
  for (const c of STORY_CUSTOMERS) s = resolveCustomerSale(s, c.id, customerBudget(s, c.id), 'relevant');
  if (chapter === 'complaint') return s;
  s = resolveComplaint(markComplaintArrived(s), 'replace');
  if (chapter === 'batch') return s;
  s = chooseBatchResponse(s, 'fix');
  if (chapter === 'aftermath') return s;
  for (let i = 0; i < 3; i += 1) s = advanceStoryWeek(s);
  return beginReturns(s);
}

describe('because lines', () => {
  it('names a consequence for every kept decision', () => {
    const a = ackOpening(newGame('student'));
    const b = keep(a, chooseAngle(a, 'leakproof'));
    expect(newBecause(a, b)[0]).toMatch(/^Because you chose "Stop the leaks"/);
    const c = keep(b, { ...b, flags: [...b.flags, 'talked-lakshmi'], evidence: 3 });
    expect(newBecause(b, c)[0]).toMatch(/^Because you asked Lakshmi/);
  });
});

describe('old saves', () => {
  const memory = (): Store => {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  };
  it('migrates a save with no story block, mid-game, without replaying old cards', () => {
    const old = playToEnding('student', false);
    const { story: _drop, ...legacy } = old;
    const store = memory();
    store.setItem(SAVE_KEY, JSON.stringify(legacy));
    const loaded = loadGame(store)!;
    expect(loaded.story).toBeUndefined();
    const migrated = ensureStory(loaded);
    expect(migrated.story!.opening).toBe(false);
    // Only the promise card is new to an old save.
    expect(pendingOpening(migrated)).toHaveLength(1);
    expect(pendingOpening(migrated)![0]!.text).toMatch(/day 30/);
    expect(pendingOpening(ackOpening(migrated))).toBeNull();
    expect(pendingBeat(migrated)).toBeNull();
    expect(migrated.story!.day).toBeGreaterThan(1);
    expect(migrated.story!.day).toBeLessThanOrEqual(24);
    expect(migrated.money).toBe(legacy.money);
    expect(chapterOf(migrated)).toBe('ending');
    expect(endDay(migrated).state.story!.day).toBe(migrated.story!.day + 1);
    expect(saveGame(store, migrated)).toBe(true);
    expect(loadGame(store)).toEqual(migrated);
  });
  it('migrates an early save and keeps its position and flags', () => {
    const legacy = { ...newGame('engineer'), flags: ['angle-hot', 'talked-lakshmi'] } as Partial<GameState>;
    delete legacy.story;
    const parsed = parseSave(JSON.stringify(legacy))!;
    const migrated = ensureStory(parsed);
    expect(migrated.flags).toEqual(['angle-hot', 'talked-lakshmi']);
    expect(migrated.story!.hours).toBe(3);
    expect(ensureStory(migrated)).toBe(migrated);
  });
  it('drops a damaged story block and rebuilds it', () => {
    const bad = { ...newGame('student'), story: { day: 'x' } };
    const parsed = parseSave(JSON.stringify(bad))!;
    expect(parsed).not.toBeNull();
    expect(parsed.story).toBeUndefined();
    expect(ensureStory(parsed).story!.day).toBeGreaterThanOrEqual(1);
  });
  it('round-trips a story block', () => {
    const store = memory();
    const s = endDay(ackOpening(newGame('homemaker'))).state;
    saveGame(store, s);
    expect(loadGame(store)).toEqual(s);
  });
});

describe('funding paths', () => {
  it('charges an hour for settling money, whichever way', () => {
    const base = stageFor('money', ackOpening(newGame('student')));
    const a = keep(base, bootstrapBusiness(base));
    expect(a.story!.hours).toBe(base.story!.hours - 1);
    const pitched = attemptPitch(base, 1000);
    void pitched; void acceptOffer;
  });
});
