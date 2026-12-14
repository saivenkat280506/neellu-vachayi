import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOKS, loadLook, saveLook } from './look';

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } as unknown as Storage;
}

describe('player look', () => {
  it('starts from each character default', () => {
    expect(loadLook(memory(), 'homemaker').outfit).toBe('sari');
  });
  it('remembers a saved look per character and ignores bad values', () => {
    const store = memory();
    saveLook(store, 'student', { ...DEFAULT_LOOKS.student, shirt: '#123456', outfit: 'shirt' });
    expect(loadLook(store, 'student').shirt).toBe('#123456');
    expect(loadLook(store, 'student').outfit).toBe('shirt');
    expect(loadLook(store, 'engineer')).toEqual(DEFAULT_LOOKS.engineer);
    store.setItem('first-rupee:look', JSON.stringify({ student: { shirt: 'red', outfit: 'cape' } }));
    expect(loadLook(store, 'student').shirt).toBe(DEFAULT_LOOKS.student.shirt);
    expect(loadLook(store, 'student').outfit).toBe(DEFAULT_LOOKS.student.outfit);
  });
});
