import { describe, expect, it } from 'vitest';
import { TANK_GOAL, begin, initialState, obstacles, outcome, step, type RulesState } from './rules';

function run(state: RulesState, held: boolean, target: (t: number) => number, seconds: number): RulesState {
  for (let i = 0; i < seconds * 60; i++) state = step(state, { held, target: target(i / 60) }, 1 / 60);
  return state;
}
const carrying = (): RulesState => ({ ...begin(), phase: 'climb', water: 1 });
const clear = (s: RulesState): RulesState => ({ ...s, hit: obstacles(0).map((_, i) => i) });

describe('Neellu rules', () => {
  it('waits to be started', () => {
    const ready = initialState();
    expect(step(ready, { held: true, target: 0 }, 0.05)).toBe(ready);
  });
  it('fills while held and lifts on release', () => {
    let s = run(begin(), true, () => 0, 1);
    expect(s.water).toBeCloseTo(0.45, 1);
    s = run(s, false, () => 0, 0.1);
    expect(s.phase).toBe('climb');
  });
  it('keeps almost all water on a steady walk', () => {
    expect(run(clear(carrying()), true, () => 0, 5).water).toBeGreaterThan(0.97);
  });
  it('spills when the thumb is yanked side to side', () => {
    const s = run(clear(carrying()), true, (t) => (Math.floor(t * 2) % 2 ? 1 : -1), 4);
    expect(s.water).toBeLessThan(0.85);
  });
  it('makes rushing faster but wetter', () => {
    let s = clear(carrying());
    for (let i = 0; i < 300; i++) s = step(s, { held: true, target: 0, rush: true }, 1 / 60);
    expect(s.progress).toBeGreaterThan(0.9);
    expect(s.water).toBeLessThan(0.97);
    expect(s.water).toBeGreaterThan(0.5);
  });
  it('only walks while held', () => {
    expect(run(carrying(), false, () => 1, 2).progress).toBe(0);
  });
  it('scores a delivered pot and comes back for the next trip', () => {
    let s = run(clear(carrying()), true, () => 0, 9);
    s = run(s, false, () => 0, 4);
    expect(s.delivered).toBeGreaterThan(13);
    expect(s.phase).toBe('fill');
    expect(s.trip).toBe(1);
  });
  it('ends when the clock runs out', () => {
    expect(step({ ...begin(), time: 0.01 }, { held: false, target: 0 }, 0.05).phase).toBe('ended');
  });
  it('loses when the clock runs out short of the goal', () => {
    const s = step({ ...begin(), time: 0.01, delivered: 40 }, { held: false, target: 0 }, 0.05);
    expect(outcome(s)).toBe('lost');
  });
  it('wins the moment the tank reaches the goal', () => {
    let s: RulesState = { ...clear(carrying()), phase: 'pour', water: 1, delivered: TANK_GOAL - 5 };
    s = run(s, false, () => 0, 1);
    expect(s.phase).toBe('ended');
    expect(outcome(s)).toBe('won');
    expect(s.time).toBeGreaterThan(170);
  });
  it('has no outcome mid-run', () => {
    expect(outcome(run(begin(), true, () => 0, 1))).toBeNull();
  });
  it('counts spilled water and never delivers it', () => {
    const s = run(clear(carrying()), true, (t) => (Math.floor(t * 2) % 2 ? 1 : -1), 4);
    expect(s.spilled).toBeCloseTo(1 - s.water, 5);
    expect(s.delivered).toBe(0);
  });
  it('drops the pot back to the tap when it runs dry', () => {
    const s = step({ ...clear(carrying()), water: 0.0005 }, { held: true, target: 1 }, 1 / 60);
    expect(s.phase).toBe('return');
  });
});
