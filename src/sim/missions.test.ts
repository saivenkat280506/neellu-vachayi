import { describe, expect, it } from 'vitest';
import { missionOf } from './missions';
import { newGame } from './save';

describe('missions', () => {
  it('starts by exploring, then sends you home to choose an idea', () => {
    const m = missionOf(newGame('student'));
    expect(m.chapter).toBe('spark');
    expect(m.place).toBeNull();
    expect(m.number).toBe(1);
    const explored = { ...newGame('student'), flags: ['noticed-bus-stop', 'noticed-park', 'noticed-temple'] };
    expect(missionOf(explored).place).toBe('home');
    expect(missionOf(explored).steps.filter((s) => s.done)).toHaveLength(3);
  });
  it('lists the six people to ask, ticking those already met', () => {
    const state = { ...newGame('student'), flags: ['angle-hot', 'talked-priya'] };
    const m = missionOf(state);
    expect(m.chapter).toBe('ask');
    expect(m.place).toBeNull();
    expect(m.steps).toHaveLength(6);
    expect(m.steps.filter((s) => s.done)).toHaveLength(1);
  });
  it('sends the decision home once four people are asked', () => {
    const state = { ...newGame('engineer'), flags: ['angle-hot', 'talked-priya', 'talked-rao', 'talked-devi', 'talked-iqbal'] };
    expect(missionOf(state).place).toBe('home');
  });
});
