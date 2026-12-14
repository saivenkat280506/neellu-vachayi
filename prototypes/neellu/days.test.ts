import { describe, expect, it } from 'vitest';
import { DAYS, fresh, load, record, save, stars } from './days';
import { active, begin, obstacles, outcome, step } from './rules';

const memory = (): Storage => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as Storage; };

describe('Neellu days', () => {
  it('raises the goal every day and adds the requested hazards', () => {
    for (let i = 1; i < DAYS.length; i++) expect(DAYS[i]!.goal).toBeGreaterThan(DAYS[i - 1]!.goal);
    expect(DAYS[1]!.kinds).toContain('wet');
    expect(DAYS[0]!.kinds).not.toContain('wet');
    expect(DAYS[2]!.kinds).toContain('dog');
    expect(DAYS[3]!.rush).toBe(true);
    expect(DAYS[4]!.dark).toBe(true);
    DAYS.forEach((d) => { expect(d.before.length).toBeGreaterThan(0); expect(d.before.length).toBeLessThanOrEqual(4); expect(d.after.length).toBeLessThanOrEqual(4); });
  });
  it('starts a run with the day goal and clock', () => {
    const s = begin(DAYS[2]!);
    expect(s.goal).toBe(60);
    expect(s.time).toBe(150);
    let w = { ...s, phase: 'pour' as const, water: 1, delivered: 55 };
    for (let i = 0; i < 60; i++) w = step(w, { held: false, target: 0 }, 1 / 60);
    expect(outcome(w)).toBe('won');
  });
  it('keeps hazards off the stairs until their day', () => {
    const list = obstacles(0);
    const on = (d: number) => list.filter((o, i) => active(begin(DAYS[d]!), o, i)).map((o) => o.kind);
    expect(on(0)).toEqual(['slipper']);
    expect(on(2)).toContain('dog');
    expect(on(3).filter((k) => k === 'roommate')).toHaveLength(2);
  });
  it('rates stars by spill and time left', () => {
    const d = DAYS[0]!;
    expect(stars(d, false, 0, 100)).toBe(0);
    expect(stars(d, true, 2, 0)).toBe(1);
    expect(stars(d, true, 0.2, 0)).toBe(2);
    expect(stars(d, true, 0.2, 60)).toBe(3);
  });
  it('unlocks the next day only on a win and keeps best stars', () => {
    let p = record(fresh(), 0, 0);
    expect(p.unlocked).toBe(0);
    p = record(p, 0, 2);
    expect(p.unlocked).toBe(1);
    p = record(p, 0, 1);
    expect(p.stars[0]).toBe(2);
    expect(record(p, 4, 3).unlocked).toBe(4);
  });
  it('saves, loads and survives junk', () => {
    const store = memory();
    save(store, record(fresh(), 1, 3));
    expect(load(store)).toEqual({ unlocked: 2, stars: [0, 3, 0, 0, 0] });
    store.setItem('neellu:story', '{oops');
    expect(load(store)).toEqual(fresh());
    expect(load(null)).toEqual(fresh());
  });
});
