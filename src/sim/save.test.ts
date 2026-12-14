import { describe, expect, it } from 'vitest';
import { SAVE_KEY, clearGame, loadGame, newGame, parseSave, saveGame, type Store } from './save';

function memory(): Store {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

describe('saving', () => {
  it('round-trips and clears', () => {
    const store = memory();
    const game = { ...newGame('engineer'), evidence: 2, flags: ['a'] };
    expect(saveGame(store, game)).toBe(true);
    expect(loadGame(store)).toEqual(game);
    clearGame(store);
    expect(loadGame(store)).toBeNull();
  });
  it('ignores damaged saves', () => {
    const good = newGame('student');
    for (const bad of [null, '', 'x', 'null', '{}', JSON.stringify({ ...good, version: 2 }),
      JSON.stringify({ ...good, character: 'king' }), JSON.stringify({ ...good, pos: { x: 'a', z: 0 } }),
      JSON.stringify({ ...good, flags: [1] })]) {
      expect(parseSave(bad), String(bad)).toBeNull();
    }
  });
  it('survives blocked storage', () => {
    const blocked: Store = {
      getItem: () => { throw new Error('no'); },
      setItem: () => { throw new Error('no'); },
      removeItem: () => { throw new Error('no'); },
    };
    expect(loadGame(blocked)).toBeNull();
    expect(saveGame(blocked, newGame('student'))).toBe(false);
    expect(() => clearGame(blocked)).not.toThrow();
    expect(saveGame(null, newGame('student'))).toBe(false);
    expect(SAVE_KEY).toBeTruthy();
  });
});
