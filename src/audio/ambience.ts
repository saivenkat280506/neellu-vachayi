/** Pure spatial weights for the town's quiet generated street ambience. */
export interface AmbienceMix { birds: number; market: number; traffic: number; water: number }

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const near = (d: number, radius: number) => clamp(1 - Math.abs(d) / radius);

export function ambienceMix(p: { x: number; z: number }): AmbienceMix {
  return ambienceMixInto(p, { birds: 0, market: 0, traffic: 0, water: 0 });
}

/** Mutating form used by the 120 ms game update to avoid per-call allocation. */
export function ambienceMixInto(p: { x: number; z: number }, out: AmbienceMix): AmbienceMix {
  const canal = near(p.x - 115, 42);
  const bazaar = near(p.x - 5, 48) * near(p.z, 22);
  const roadZ = Math.max(near(p.z + 50, 18), near(p.z, 18), near(p.z - 50, 18));
  const roadX = Math.max(near(p.x + 72, 18), near(p.x + 6, 18), near(p.x - 44, 18), near(p.x - 100, 18));
  const traffic = Math.max(roadZ, roadX) * 0.7;
  out.birds = clamp(0.25 + (1 - Math.max(canal, bazaar, traffic)) * 0.45);
  out.market = clamp(bazaar);
  out.traffic = clamp(traffic);
  out.water = clamp(canal);
  return out;
}

/** Speed-dependent minimum time between footsteps, in seconds. */
export function strideInterval(speed: number): number {
  return Math.max(0.24, Math.min(0.72, 0.68 - Math.max(0, speed) * 0.18));
}
