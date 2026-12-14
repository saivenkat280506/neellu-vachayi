/**
 * The player's chosen look: outfit, colours, hair and skin. Kept in its own
 * storage key, so saved games (and their checks) stay as they are.
 */
import type { CharacterId } from '../sim/characters';
import type { HairStyle, Look, Outfit } from '../world/player';

export const LOOK_KEY = 'first-rupee:look';

export const SKINS = ['#f1c9a5', '#dba77f', '#c98d62', '#a86f48', '#7d4f33'];
export const HAIR_COLOURS = ['#1f1a1a', '#3b2a20', '#6b4a2b', '#8c8c8c'];
export const CLOTHES = ['#0e6f73', '#c2417a', '#e3a92f', '#3f7fbf', '#d9573f', '#2f8c72', '#6a58a8', '#f1ede4'];
export const BAGS = ['#d9822b', '#3b5ba5', '#5b8c5a', '#2b2b30'];
export const OUTFITS: { id: Outfit; label: string }[] = [
  { id: 'shirt', label: 'Shirt & trousers' },
  { id: 'kurta', label: 'Kurta' },
  { id: 'sari', label: 'Sari' },
];
export const HAIRS: { id: HairStyle; label: string }[] = [
  { id: 'short', label: 'Short' },
  { id: 'parted', label: 'Side part' },
  { id: 'curly', label: 'Curly' },
  { id: 'bob', label: 'Bob' },
  { id: 'bun', label: 'Bun' },
];

/** Each starting person's look until the player changes it. */
export const DEFAULT_LOOKS: Record<CharacterId, Look> = {
  student: { shirt: '#0e6f73', outfit: 'kurta', hairStyle: 'bob', hair: '#1f1a1a', skin: '#c98d62', bag: '#d9822b', trousers: '#33415c' },
  engineer: { shirt: '#3f7fbf', outfit: 'shirt', hairStyle: 'short', hair: '#1f1a1a', skin: '#a86f48', bag: '#2b2b30', trousers: '#33415c' },
  homemaker: { shirt: '#c2417a', outfit: 'sari', hairStyle: 'bun', hair: '#3b2a20', skin: '#c98d62', trousers: '#7a2352' },
};

const hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** The saved look for a character, or its default. Damaged data is ignored. */
export function loadLook(store: Pick<Storage, 'getItem'> | null, character: CharacterId): Look {
  try {
    const all = JSON.parse(store?.getItem(LOOK_KEY) ?? '{}') as Record<string, Partial<Look>>;
    const raw = all?.[character];
    const base = DEFAULT_LOOKS[character];
    if (!raw || typeof raw !== 'object') return { ...base };
    return {
      shirt: hex(raw.shirt) ? raw.shirt! : base.shirt,
      trousers: hex(raw.trousers) ? raw.trousers : base.trousers,
      skin: hex(raw.skin) ? raw.skin : base.skin,
      hair: hex(raw.hair) ? raw.hair : base.hair,
      bag: raw.bag === undefined ? undefined : hex(raw.bag) ? raw.bag : base.bag,
      outfit: OUTFITS.some((o) => o.id === raw.outfit) ? raw.outfit : base.outfit,
      hairStyle: HAIRS.some((h) => h.id === raw.hairStyle) ? raw.hairStyle : base.hairStyle,
    };
  } catch {
    return { ...DEFAULT_LOOKS[character] };
  }
}

export function saveLook(store: Pick<Storage, "getItem" | "setItem"> | null, character: CharacterId, look: Look): void {
  try {
    const all = JSON.parse(store?.getItem(LOOK_KEY) ?? '{}') as Record<string, Look>;
    all[character] = look;
    store?.setItem(LOOK_KEY, JSON.stringify(all));
  } catch {
    /* Blocked storage: the look lasts for this visit only. */
  }
}
