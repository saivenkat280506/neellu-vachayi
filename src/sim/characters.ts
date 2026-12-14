/**
 * Starting characters for a run of First Rupee.
 *
 * Pure data on purpose: the simulation layer must stay free of DOM and
 * three.js imports so it can be reused by the renderer, the tests and any
 * future headless run.
 */

export type CharacterId = 'student' | 'engineer' | 'homemaker';

export interface Character {
  id: CharacterId;
  name: string;
  savings: number;
  freeHours: number;
  strength: string;
}

export const CHARACTERS: Character[] = [
  {
    id: 'student',
    name: 'Riya',
    savings: 15000,
    freeHours: 6,
    strength: 'Time and campus network',
  },
  {
    id: 'engineer',
    name: 'Arjun',
    savings: 200000,
    freeHours: 3,
    strength: 'Prototype skill',
  },
  {
    id: 'homemaker',
    name: 'Meera',
    savings: 50000,
    freeHours: 4,
    strength: 'Local trust and selling',
  },
];
