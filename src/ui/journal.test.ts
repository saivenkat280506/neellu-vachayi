import { describe, expect, it } from 'vitest';
import { journalEntries } from './journal';
import { newGame, type GameState } from '../sim/save';

function gameWithFlags(flags: string[]): GameState {
  return { ...newGame('student'), flags };
}

const NAMES = ['Lakshmi', 'Priya', 'Ramesh', 'Iqbal', 'Devi', 'Mrs Rao'];
const FLAGS = [
  'talked-lakshmi',
  'talked-priya',
  'talked-ramesh',
  'talked-iqbal',
  'talked-devi',
  'talked-rao',
];

describe('journalEntries', () => {
  it('lists the six interviews in order with their names', () => {
    expect(journalEntries(newGame('student')).map((e) => e.name)).toEqual(NAMES);
  });

  it('marks nobody done on a fresh game', () => {
    expect(journalEntries(newGame('student')).every((e) => !e.done)).toBe(true);
  });

  it('marks each person done when their interview flag is set', () => {
    FLAGS.forEach((flag, i) => {
      const entries = journalEntries(gameWithFlags([flag]));
      expect(entries.map((e) => e.done)).toEqual(FLAGS.map((_, j) => j === i));
    });
  });

  it('marks everyone done when all six flags are set', () => {
    expect(journalEntries(gameWithFlags(FLAGS)).every((e) => e.done)).toBe(true);
  });

  it('ignores unrelated flags', () => {
    expect(journalEntries(gameWithFlags(['talked-someone-else', 'sold-once'])).every((e) => !e.done)).toBe(true);
  });

  it('does not mutate the game', () => {
    const game = gameWithFlags(['talked-rao']);
    const snapshot = JSON.stringify(game);
    journalEntries(game);
    expect(JSON.stringify(game)).toBe(snapshot);
  });
});
