/** Pure game rules: no browser, DOM, or rendering dependencies. */
export const RUN_SECONDS = 180;
export const POT_LITRES = 15;
export const FILL_PER_SECOND = 0.45;
export const WALK_SPEED = 0.12;
export const RUSH = 1.6;
export const SPILL_LIMIT = 0.5;
export const MIN_CARRY = 0.1;
/** Litres the rooftop tank needs before the clock runs out: reach it to win. */
export const TANK_GOAL = 90;

export type Outcome = 'won' | 'lost' | null;

export type ObstacleKind = 'dog' | 'slipper' | 'wet' | 'roommate';
export interface Obstacle { kind: ObstacleKind; at: number; x: number; swing: number; speed: number }
export type Phase = 'ready' | 'fill' | 'climb' | 'pour' | 'return' | 'ended';
export type Event = ObstacleKind | 'poured';

export interface RulesState {
  time: number;
  phase: Phase;
  trip: number;
  water: number;
  delivered: number;
  spilled: number;
  progress: number;
  x: number;
  vx: number;
  slosh: number;
  sloshVelocity: number;
  wasHeld: boolean;
  hit: number[];
  event: Event | null;
  goal: number;
  kinds: ObstacleKind[];
  rush: boolean;
}

/** What changes from day to day. */
export interface RunSetup { goal: number; seconds: number; kinds: ObstacleKind[]; rush: boolean }
const ALL: ObstacleKind[] = ['slipper', 'dog', 'wet', 'roommate'];

export interface Input { held: boolean; target: number; rush?: boolean }

export function initialState(): RulesState {
  return { time: RUN_SECONDS, phase: 'ready', trip: 0, water: 0, delivered: 0, spilled: 0, progress: 0, x: 0, vx: 0, slosh: 0, sloshVelocity: 0, wasHeld: false, hit: [], event: null, goal: TANK_GOAL, kinds: ALL, rush: false };
}

export function begin(setup?: RunSetup): RulesState {
  const s: RulesState = { ...initialState(), phase: 'fill' };
  if (setup) Object.assign(s, { time: setup.seconds, goal: setup.goal, kinds: setup.kinds, rush: setup.rush });
  return s;
}

/** The same staircase for every player; each trip shuffles sides and speeds up. */
export function obstacles(trip: number): Obstacle[] {
  const side = trip % 2 ? -1 : 1;
  const pace = 1 + Math.min(trip, 6) * 0.12;
  return [
    { kind: 'slipper', at: 0.22, x: -0.45 * side, swing: 0, speed: 0 },
    { kind: 'dog', at: 0.43, x: 0, swing: 0.8, speed: 1.5 * pace },
    { kind: 'wet', at: 0.64, x: 0.4 * side, swing: 0, speed: 0 },
    { kind: 'roommate', at: 0.83, x: 0, swing: 0.75, speed: 2.1 * pace },
    // Rush hour only: a second hurried student mid-flight.
    { kind: 'roommate', at: 0.55, x: 0.3 * side, swing: 0.7, speed: 2.6 * pace },
  ];
}

/** Whether obstacle i is on the stairs in this run. */
export function active(s: Pick<RulesState, 'kinds' | 'rush'>, o: Obstacle, i: number): boolean {
  return s.kinds.includes(o.kind) && (i < 4 || s.rush);
}

export function obstacleX(o: Obstacle, time: number): number {
  return o.x + o.swing * Math.sin((RUN_SECONDS - time) * o.speed);
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function spill(s: RulesState, amount: number): void {
  const lost = Math.min(s.water, amount);
  s.water -= lost;
  s.spilled += lost;
}

export function step(state: RulesState, input: Input, dt: number): RulesState {
  if (state.phase === 'ready' || state.phase === 'ended' || dt <= 0) return state;
  const tick = Math.min(dt, 0.05);
  const s: RulesState = { ...state, event: null, hit: [...state.hit] };
  s.time = Math.max(0, s.time - tick);
  const walking = s.phase === 'climb' && input.held;

  // Sideways speed eases toward the thumb; how hard it changes is what moves the water.
  const wanted = walking ? clamp((clamp(input.target, -1, 1) - s.x) * 4, -1.8, 1.8) : 0;
  const vx = s.vx + (wanted - s.vx) * Math.min(1, tick * 10);
  const accel = (vx - s.vx) / tick;
  s.vx = vx;
  s.x = clamp(s.x + vx * tick, -1, 1);
  // Rushing pounds the stairs in time with the water's own swing, so it builds up.
  const rushing = walking && input.rush === true;
  const bob = rushing ? Math.sin((RUN_SECONDS - s.time) * 5.5) * 9 : walking ? Math.sin(s.progress * 190) * 1.1 : 0;
  const damping = walking ? 2.6 : 5.5;
  s.sloshVelocity += (-accel * 1.1 + bob - s.slosh * 30 - s.sloshVelocity * damping) * tick;
  s.slosh = clamp(s.slosh + s.sloshVelocity * tick, -1, 1);
  if (s.phase === 'climb') spill(s, Math.max(0, Math.abs(s.slosh) - SPILL_LIMIT) * tick * 0.9);

  if (s.phase === 'fill') {
    if (input.held) s.water = Math.min(1, s.water + FILL_PER_SECOND * tick);
    else if (s.wasHeld && s.water >= MIN_CARRY) s.phase = 'climb';
  } else if (walking) {
    s.progress = Math.min(1, s.progress + WALK_SPEED * (rushing ? RUSH : 1) * tick);
    obstacles(s.trip).forEach((o, i) => {
      if (!active(s, o, i) || s.hit.includes(i) || Math.abs(o.at - s.progress) > 0.025) return;
      const dx = s.x - obstacleX(o, s.time);
      if (Math.abs(dx) > (o.kind === 'wet' ? 0.45 : 0.32)) return;
      s.hit.push(i);
      s.event = o.kind;
      s.sloshVelocity += (dx < 0 ? -1 : 1) * (o.kind === 'wet' ? 6.5 : 4.5);
      spill(s, o.kind === 'slipper' ? 0.07 : o.kind === 'wet' ? 0.05 : 0.12);
    });
    if (s.progress >= 1) s.phase = 'pour';
  } else if (s.phase === 'pour') {
    const poured = Math.min(s.water, 0.8 * tick);
    s.water -= poured;
    s.delivered += poured * POT_LITRES;
    if (s.water <= 0.0001) { s.water = 0; s.phase = 'return'; s.event = 'poured'; }
  } else if (s.phase === 'return') {
    s.progress = Math.max(0, s.progress - 0.6 * tick);
    s.x *= 1 - Math.min(1, tick * 3);
    if (s.progress === 0) { s.phase = 'fill'; s.trip += 1; s.hit = []; s.x = 0; }
  }
  // A thumb still down from the climb must be lifted before it counts at the tap.
  s.wasHeld = input.held;
  if (s.phase === 'climb' && s.water <= 0.001) { s.water = 0; s.phase = 'return'; }
  if (s.delivered >= s.goal || s.time === 0) s.phase = 'ended';
  return s;
}

/** Win once the tank is full; lose if time ran out first; null while playing. */
export function outcome(state: RulesState): Outcome {
  if (state.phase !== 'ended') return null;
  return state.delivered >= state.goal ? 'won' : 'lost';
}

export function scoreLitres(state: RulesState): number {
  return Math.round(state.delivered * 10) / 10;
}
