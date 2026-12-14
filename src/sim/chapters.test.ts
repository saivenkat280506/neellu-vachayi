import { describe, expect, it } from 'vitest';
import { ANGLES, INTERVIEWS, chapterOf, chooseAngle, decide, debrief, objective } from './chapters';
import { newGame } from './save';

describe('chapter progression', () => {
  it('moves from spark to ask after choosing a valid angle', () => {
    const start = newGame('student');
    expect(chapterOf(start)).toBe('spark');
    expect(chooseAngle(start, 'bogus')).toBe(start);
    const chosen = chooseAngle(start, ANGLES[0]!.id);
    expect(chapterOf(chosen)).toBe('ask');
    expect(start.flags).toEqual([]);
  });

  it('counts distinct required interviews and advances at four', () => {
    const state = { ...newGame('student'), flags: ['angle-hot', INTERVIEWS[0]!, INTERVIEWS[0]!, INTERVIEWS[1]!, INTERVIEWS[2]!] };
    expect(chapterOf(state)).toBe('ask');
    expect(objective(state)).toContain('3 of 4');
    const interviewed = { ...state, flags: [...state.flags, INTERVIEWS[3]!] };
    expect(chapterOf(interviewed)).toBe('decide');
  });

  it('ignores decisions outside decide and returns a debrief after one', () => {
    const ask = { ...newGame('student'), flags: ['angle-hot'] };
    expect(decide(ask, 'go')).toBe(ask);
    const ready = { ...ask, flags: [...ask.flags, ...INTERVIEWS.slice(0, 4)] };
    expect(chapterOf(decide(ready, 'go'))).toBe('debrief');
  });

  it('makes change restart spark while preserving interviews and evidence', () => {
    const ready = { ...newGame('student'), evidence: 5, flags: ['angle-hot', ...INTERVIEWS.slice(0, 4)] };
    const changed = decide(ready, 'change');
    expect(chapterOf(changed)).toBe('spark');
    expect(changed.evidence).toBe(5);
    expect(INTERVIEWS.slice(0, 4).every((flag) => changed.flags.includes(flag))).toBe(true);
    expect(changed.flags.some((flag) => flag.startsWith('angle-') || flag.startsWith('decision-'))).toBe(false);
  });
});

describe('debrief', () => {
  it('calls a go decision with fewer than eight evidence weak', () => {
    const state = { ...newGame('student'), evidence: 7, flags: ['decision-go'] };
    expect(debrief(state).strong).toBe(false);
  });

  it('praises stopping on weak evidence', () => {
    const state = { ...newGame('student'), evidence: 2, flags: ['decision-stop'] };
    expect(debrief(state).strong).toBe(true);
    expect(debrief(state).verdict).toMatch(/wise/i);
  });
});
