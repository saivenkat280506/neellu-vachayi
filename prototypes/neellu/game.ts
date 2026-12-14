import * as THREE from 'three';
import { B, bake, buildStreet, type Parts } from './scenery';
import { createPlayer, type Look, type PlayerHandle } from '../../src/world/player';
import { actorGroup, toonRamp } from './actors';
const ramp = toonRamp();
/** A First Rupee person wrapped in an outer group (height, sway) placed in the scene. */
interface Actor { root: THREE.Group; sway: THREE.Group; h: PlayerHandle }
function actor(look: Look, parent: THREE.Object3D = scene, size = 0.85): Actor {
  const h = createPlayer(ramp, look);
  const { root, sway } = actorGroup(h.group, size);
  parent.add(root);
  return { root, sway, h };
}
import { MIN_CARRY, SPILL_LIMIT, TANK_GOAL, begin, outcome, initialState, obstacleX, obstacles, scoreLitres, step, type Event, type RulesState } from './rules';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('world');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
// Warm evening sky: a painted gradient behind everything.
const skyCanvas = document.createElement('canvas');
skyCanvas.width = 4; skyCanvas.height = 256;
const sky2d = skyCanvas.getContext('2d')!;
const grad = sky2d.createLinearGradient(0, 0, 0, 256);
grad.addColorStop(0, '#7cc3e0'); grad.addColorStop(0.6, '#bfe3ea'); grad.addColorStop(1, '#ffe2b0');
sky2d.fillStyle = grad; sky2d.fillRect(0, 0, 4, 256);
scene.background = new THREE.CanvasTexture(skyCanvas);
scene.fog = new THREE.Fog(0xf6dcb4, 22, 44);
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 60);
scene.add(new THREE.HemisphereLight(0xfff4de, 0x8a7a68, 1.7));
const sun = new THREE.DirectionalLight(0xffe7c2, 1.6);
sun.position.set(4, 12, 6);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 18, bottom: -18 });
scene.add(sun);

const LENGTH = 18;
const HEIGHT = 6;
const HALF = 1.5;
const STEPS = 36;
const at = (progress: number): { y: number; z: number } => ({ y: progress * HEIGHT, z: -progress * LENGTH });

const mats = new Map<number, THREE.MeshLambertMaterial>();
const mat = (color: number): THREE.MeshLambertMaterial => {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshLambertMaterial({ color, flatShading: true })));
  return m;
};
function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geometry, mat(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (p: THREE.Object3D, w: number, h: number, d: number, c: number, x: number, y: number, z: number): THREE.Mesh => mesh(p, new THREE.BoxGeometry(w, h, d), c, x, y, z);
const ball = (p: THREE.Object3D, r: number, c: number, x: number, y: number, z: number): THREE.Mesh => mesh(p, new THREE.SphereGeometry(r, 10, 8), c, x, y, z);
const tube = (p: THREE.Object3D, a: number, b: number, h: number, c: number, x: number, y: number, z: number): THREE.Mesh => mesh(p, new THREE.CylinderGeometry(a, b, h, 14), c, x, y, z);

const fixed: Parts = [];
// Staircase: hostel wall on the left, open sky and a painted railing on the right.
for (let i = 0; i < STEPS; i++) {
  const p = at((i + 0.5) / STEPS);
  B(fixed, HALF * 2 + 0.6, 0.4, LENGTH / STEPS, i % 2 ? 0xd9a77a : 0xe6b88a, 0, p.y - 0.28, p.z);
  B(fixed, HALF * 2 + 0.62, 0.06, 0.08, 0xf4ead2, 0, p.y - 0.06, p.z + LENGTH / STEPS / 2 - 0.04);
  B(fixed, 0.25, 3.2, LENGTH / STEPS, i % 12 < 6 ? 0xf0d49a : 0xeac98c, -(HALF + 0.4), p.y + 0.2, p.z);
  if (i % 3 === 0) B(fixed, 0.08, 0.9, 0.08, 0x2f7f86, HALF + 0.2, p.y + 0.3, p.z);
  if (i % 9 === 4) B(fixed, 0.08, 0.9, 0.8, 0x3d8f8a, -HALF - 0.26, p.y + 1.1, p.z);
}
// Handrail follows the slope.
const rail = box(scene, 0.1, 0.1, Math.hypot(LENGTH, HEIGHT) + 0.4, 0x2f7f86, HALF + 0.2, HEIGHT / 2 + 0.78, -LENGTH / 2);
rail.rotation.x = Math.atan2(HEIGHT, LENGTH);

// The hostel block beside the stairs: cream walls, teal windows, a sign and drying clothes.
B(fixed, 6, HEIGHT + 6, LENGTH + 6, 0xf3dfb5, -(HALF + 3.6), (HEIGHT + 6) / 2 - 1.5, -LENGTH / 2);
for (let f = 0; f < 4; f++) for (let w = 0; w < 6; w++) {
  const z = 1 - w * 3.6, y = f * 2.4 + 0.4;
  B(fixed, 0.06, 1.1, 1.2, f * 6 + w === 9 ? 0xffd36b : 0x4b9aa0, -(HALF + 0.58), y + 1, z);
  B(fixed, 0.12, 0.12, 1.45, 0xd88a5a, -(HALF + 0.56), y + 0.4, z);
}
B(fixed, 0.1, 0.8, 3.4, 0xc4563f, -(HALF + 0.6), 3.4, 0.6);
scene.add(bake(fixed));
const signCanvas = document.createElement('canvas');
signCanvas.width = 256; signCanvas.height = 64;
const sign2d = signCanvas.getContext('2d')!;
sign2d.fillStyle = '#c4563f'; sign2d.fillRect(0, 0, 256, 64);
sign2d.fillStyle = '#fff3d6'; sign2d.font = 'bold 30px sans-serif'; sign2d.textAlign = 'center';
sign2d.fillText('BOYS HOSTEL · B', 128, 43);
const signFace = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.78), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signCanvas) }));
signFace.position.set(-(HALF + 0.54), 3.4, 0.6);
signFace.rotation.y = Math.PI / 2;
scene.add(signFace);
for (const [z, c] of [[-4, 0xe8574a], [-4.8, 0xf2c14e], [-5.6, 0x5a8fd6]] as const) box(scene, 0.05, 0.6, 0.55, c, -(HALF + 0.65), 5.5, z);

// Bystanders: a student brushing at the tap, the warden on the roof.
const brusher = actor({ shirt: '#f2b134', trousers: '#2f4a7a', outfit: 'shirt', hairStyle: 'curly', skin: '#9b6a48' });
brusher.root.position.set(1.6, -0.3, 2.2);
brusher.h.place(0, 0, -0.6, 0.8);
const topLanding = at(1);
const warden = actor({ shirt: '#dfe8f0', trousers: '#3b3f4a', outfit: 'shirt', hairStyle: 'parted', skin: '#7a5235', glasses: true, facialHair: 'moustache', age: 'older', build: 1.1 });
warden.root.position.set(1.6, topLanding.y - 0.08, topLanding.z - 2.6);
warden.h.place(0, 0, -0.3, 1);

box(scene, 5, 0.4, 5, 0xc9b08a, 0, -0.5, 2.5);
const top = at(1);
box(scene, 5, 0.4, 4, 0xc9b08a, 0, top.y - 0.28, top.z - 2);
mesh(scene, new THREE.CylinderGeometry(1, 1, 1.5, 20, 1, true), 0x2a2f33, 0, top.y + 0.65, top.z - 1.9);
mesh(scene, new THREE.TorusGeometry(1, 0.06, 6, 24), 0x3a4146, 0, top.y + 1.4, top.z - 1.9).rotation.x = Math.PI / 2;
box(scene, 0.12, 1.4, 0.12, 0x6d7276, -1.05, 0.4, 0.2);
box(scene, 0.5, 0.12, 0.12, 0xc7a04a, -0.83, 1.05, 0.2);
const stream = tube(scene, 0.035, 0.05, 0.75, 0x6fc3e0, -0.6, 0.63, 0.2);

// Player seen from behind: hostel tee, arms forward under a wide pot.
const hero = actor({ shirt: '#d9553e', trousers: '#2b3a5c', outfit: 'shirt', hairStyle: 'short', skin: '#a8704c' }, scene, 0.85);
const player = hero.root;
hero.h.place(0, 0, 0, -1);
hero.h.gesture(1.2, 1.2);
const pot = new THREE.Group();
pot.position.set(0, 1.45, -0.62);
hero.sway.add(pot);
const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.33, 0.44, 20, 1, true), new THREE.MeshLambertMaterial({ color: 0xb8793f, side: THREE.DoubleSide }));
pot.add(shell);
tube(pot, 0.33, 0.33, 0.04, 0x8d5a2c, 0, -0.22, 0);
const rim = mesh(pot, new THREE.TorusGeometry(0.47, 0.04, 8, 24), 0xe0a65c, 0, 0.22, 0);
rim.rotation.x = Math.PI / 2;
const surfaceMat = new THREE.MeshBasicMaterial({ color: 0x45aed2 });
const surface = new THREE.Mesh(new THREE.CircleGeometry(1, 28), surfaceMat);
pot.add(surface);
const glint = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 28, 1, 0, 2), new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.7 }));
glint.position.z = 0.002;
surface.add(glint);
// Open rooftop tank: its water rises as litres arrive.
const tankWater = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), new THREE.MeshBasicMaterial({ color: 0x3fa7cf }));
tankWater.rotation.x = -Math.PI / 2;
scene.add(tankWater);
// Splash ripples on the stairs where water lands.
const ripples = Array.from({ length: 6 }, () => {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 20), new THREE.MeshBasicMaterial({ color: 0xbfeaf5, transparent: true, opacity: 0 }));
  m.rotation.x = -Math.PI / 2;
  scene.add(m);
  return { m, life: 0 };
});
let nextRipple = 0;
function ripple(x: number, y: number, z: number): void {
  const r = ripples[nextRipple++ % ripples.length]!;
  r.m.position.set(x, y + 0.03, z);
  r.life = 0.6;
}

const dropGeo = new THREE.SphereGeometry(0.045, 6, 4);
const dropMat = new THREE.MeshBasicMaterial({ color: 0x66c4e4 });
const drops = Array.from({ length: 80 }, () => {
  const m = new THREE.Mesh(dropGeo, dropMat);
  m.visible = false;
  scene.add(m);
  return { m, v: new THREE.Vector3(), life: 0 };
});
let nextDrop = 0;
function splash(count: number, side: number): void {
  for (let i = 0; i < count; i++) {
    const d = drops[nextDrop++ % drops.length]!;
    pot.getWorldPosition(d.m.position).add(new THREE.Vector3(side * 0.45, 0.2, (Math.random() - 0.5) * 0.4));
    d.v.set(side * (0.5 + Math.random()), 1 + Math.random() * 1.4, (Math.random() - 0.5) * 0.8);
    d.life = 0.7;
    d.m.visible = true;
  }
}

let mate: Actor | null = null;
function obstacleModel(kind: string): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'slipper') for (const x of [-0.14, 0.14]) { box(g, 0.2, 0.07, 0.46, 0x3f78b5, x, 0.04, x); box(g, 0.2, 0.05, 0.06, 0xf1e6cc, x, 0.1, x - 0.08); }
  if (kind === 'wet') { const w = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), new THREE.MeshBasicMaterial({ color: 0x8fd0e0, transparent: true, opacity: 0.75 })); w.rotation.x = -Math.PI / 2; w.scale.y = 0.55; w.position.y = 0.04; g.add(w); box(g, 0.12, 0.45, 0.28, 0xe8bd35, 0.5, 0.23, 0); }
  if (kind === 'dog') { box(g, 0.65, 0.3, 0.28, 0xb98a52, 0, 0.38, 0); ball(g, 0.19, 0xc89a60, 0.38, 0.6, 0); box(g, 0.07, 0.2, 0.07, 0x7a5532, 0.35, 0.8, 0.09); box(g, 0.25, 0.07, 0.07, 0x7a5532, -0.4, 0.55, 0); for (const x of [-0.23, 0.23]) box(g, 0.1, 0.25, 0.22, 0x8f6a40, x, 0.13, 0); }
  if (kind === 'roommate') { mate = actor({ shirt: '#3f9a7c', trousers: '#33415c', outfit: 'shirt', hairStyle: 'bob', skin: '#c98d62', expression: 'smile' }, g); mate.h.place(0, 0, 0, 1); mate.h.gesture(0.8, 0); }
  return g;
}
const street = buildStreet(scene, ramp);
const props = obstacles(0).map((o) => { const g = obstacleModel(o.kind); scene.add(g); return g; });

let audio: AudioContext | null = null;
function noise(duration: number, frequency: number, volume: number): void {
  if (!audio) return;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = new AudioBufferSourceNode(audio, { buffer });
  const filter = new BiquadFilterNode(audio, { type: 'bandpass', frequency });
  source.connect(filter).connect(new GainNode(audio, { gain: volume })).connect(audio.destination);
  source.start();
}
function tone(from: number, to: number, duration: number): void {
  if (!audio) return;
  const osc = new OscillatorNode(audio, { type: 'triangle', frequency: from });
  const gain = new GainNode(audio, { gain: 0.15 });
  osc.frequency.exponentialRampToValueAtTime(to, audio.currentTime + duration);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + duration);
}

const LINES: Record<Event, string> = {
  dog: 'THE DOG HAS RIGHT OF WAY',
  slipper: 'WHOSE SLIPPER IS THIS?',
  wet: 'WHO MOPPED NOW?!',
  roommate: '"BRO, ONE MUG ONLY"',
  poured: 'TANK SAYS THANKS',
};
let toastTimer = 0;
function toast(text: string): void {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  toastTimer = 1.6;
}

let state: RulesState = initialState();
const input = { held: false, target: 0, rush: false };
let pointer: { id: number; x: number; y: number; target: number } | null = null;
const keys = new Set<string>();
const game = $('game');
game.addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement).closest('button')) return;
  pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, target: state.x };
  input.held = true;
  input.target = state.x;
  game.setPointerCapture(e.pointerId);
});
game.addEventListener('pointermove', (e) => {
  if (pointer?.id !== e.pointerId) return;
  input.target = Math.max(-1, Math.min(1, pointer.target + (e.clientX - pointer.x) / (game.clientWidth * 0.28)));
  input.rush = pointer.y - e.clientY > 50;
});
for (const type of ['pointerup', 'pointercancel'] as const) game.addEventListener(type, () => { pointer = null; input.held = false; input.rush = false; });
const GAME_KEYS = [' ', 'ArrowUp', 'ArrowLeft', 'ArrowRight'];
addEventListener('keydown', (e) => {
  if (!GAME_KEYS.includes(e.key) || state.phase === 'ready' || state.phase === 'ended') return;
  e.preventDefault();
  if (!keys.size) input.target = state.x;
  keys.add(e.key);
  if (e.key === 'ArrowUp') input.rush = true;
});
addEventListener('keyup', (e) => { keys.delete(e.key); if (e.key === 'ArrowUp') input.rush = false; if (!keys.size && !pointer) input.held = false; });
addEventListener('blur', () => { keys.clear(); pointer = null; input.held = false; input.rush = false; });

function start(): void {
  audio ??= new AudioContext();
  void audio.resume();
  state = begin();
  input.held = false;
  input.rush = false;
  $('start-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  $('copied').style.visibility = 'hidden';
  (document.activeElement as HTMLElement | null)?.blur();
}
$('start-button').addEventListener('click', start);
$('retry-button').addEventListener('click', start);
$('share-button').addEventListener('click', () => {
  const text = `I saved ${scoreLitres(state)} litres. Beat me.`;
  const done = (message: string): void => { $('copied').textContent = message; $('copied').style.visibility = 'visible'; };
  navigator.clipboard.writeText(text).then(() => done('Copied to clipboard'), () => done(text));
});
$('copied').style.visibility = 'hidden';

const debug = new URLSearchParams(location.search).has('debug');
$('debug').classList.toggle('hidden', !debug);

function resize(): void {
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const INSTRUCTIONS = { ready: 'Fill up. Easy does it.', fill: 'Hold to fill. Release to lift.', climb: 'Hold to walk. Push up to rush.', pour: 'Pouring…', return: 'Run back down!', ended: 'Time.' };
let last = performance.now();
let dripClock = 0;
let fillClock = 0;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // Small fixed steps keep the water identical on slow and fast phones.
  for (let left = dt; left > 0.0001; left -= 1 / 60) {
    const tick = Math.min(left, 1 / 60);
    if (keys.size) {
      input.held = true;
      input.target = Math.max(-1, Math.min(1, input.target + ((keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0)) * 1.6 * tick));
    }
    const before = state;
    state = step(state, input, tick);
    if (state.event) {
      toast(LINES[state.event]);
      if (state.event === 'dog') tone(520, 220, 0.18);
      else if (state.event === 'poured') tone(440, 880, 0.35);
      else { tone(200, 90, 0.2); noise(0.25, 900, 0.5); }
      if (state.event !== 'poured') { splash(18, Math.sign(state.sloshVelocity) || 1); ripple(player.position.x, player.position.y, player.position.z - 0.5); }
    }
    dripClock -= tick;
    if (state.phase === 'climb' && state.water < before.water && dripClock <= 0) { dripClock = 0.09; splash(4, Math.sign(state.slosh)); ripple(player.position.x + Math.sign(state.slosh) * 0.6, player.position.y, player.position.z - 0.4); noise(0.12, 1500, 0.25); }
    if (state.phase === 'ended' && before.phase !== 'ended') {
      input.held = false;
      keys.clear();
      const won = outcome(state) === 'won';
      $('final-score').textContent = String(scoreLitres(state));
      $('end-kicker').textContent = won ? `TANK FULL WITH ${Math.ceil(state.time)}s TO SPARE` : 'TIME UP · TANK STILL THIRSTY';
      $('end-title').textContent = won ? 'Neellu vachayi!' : 'Bucket bath today.';
      $('end-card').classList.toggle('lost', !won);
      $('end-line').textContent = won ? 'The whole floor can bathe. The warden almost smiled.' : `You needed ${TANK_GOAL} L. The slippers got a lovely wash.`;
      if (won) tone(523, 1046, 0.6); else tone(330, 110, 0.6);
      let best = 0;
      try {
        best = Number(localStorage.getItem('neellu:best')) || 0;
        localStorage.setItem('neellu:best', String(Math.max(best, scoreLitres(state))));
      } catch { /* storage blocked: the run still ends normally */ }
      if (best > 0) $('end-line').textContent += scoreLitres(state) > best ? ' New best!' : ` Your best: ${best} L.`;
      $('end-screen').classList.remove('hidden');
    }
  }
  const filling = state.phase === 'fill' && input.held && state.water < 1;
  stream.visible = filling;
  stream.scale.set(1 + Math.sin(now / 40) * 0.2, 1, 1 + Math.cos(now / 50) * 0.2);
  const t = now / 1000;
  fillClock -= dt;
  if (filling && fillClock <= 0) { fillClock = 0.1; noise(0.12, 700 + state.water * 1200, 0.15); }

  const p = at(state.progress);
  const stepping = (state.phase === 'climb' && input.held) || state.phase === 'return';
  player.position.set(state.x * (HALF - 0.4), p.y, p.z);
  hero.h.bob(stepping ? now : null, state.phase === 'return' ? 4 : input.rush ? 3.4 : 2.2);
  // A full pot is heavy: lean back, tremble and sway with the water.
  const load = state.phase === 'climb' ? state.water : 0;
  hero.sway.rotation.x = load * 0.08;
  hero.sway.rotation.z = state.slosh * 0.14 * (0.4 + load) + (load > 0.6 ? Math.sin(t * 17) * 0.012 * load : 0);
  hero.h.gesture(1.2 + (load > 0.6 ? Math.sin(t * 23) * 0.04 * load : 0), 1.2 + (load > 0.6 ? Math.sin(t * 23 + 1) * 0.04 * load : 0));
  pot.rotation.z = -state.slosh * 0.12;
  const level = -0.19 + state.water * 0.37;
  surface.visible = state.water > 0.005;
  surface.position.set(0, level, 0);
  surface.scale.setScalar(0.32 + state.water * 0.13);
  surface.rotation.set(-Math.PI / 2, state.slosh * 0.55, 0);
  surfaceMat.color.setHSL(0.54, 0.6, 0.53 + Math.sin(t * 3) * 0.04);
  glint.rotation.z = t * 0.8 + state.slosh * 2;
  tankWater.position.set(0, top.y - 0.08 + Math.min(1, state.delivered / TANK_GOAL) * 1.4, top.z - 1.9);
  tankWater.scale.setScalar(1 + Math.sin(t * 2) * 0.01);
  for (const r of ripples) { if (r.life <= 0) continue; r.life -= dt; r.m.scale.setScalar(0.2 + (0.6 - r.life) * 1.2); (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, r.life / 0.6) * 0.8; }
  brusher.h.gesture(1.1 + Math.sin(t * 12) * 0.15, 0); brusher.h.bob(null);
  warden.h.gesture(0.4 + Math.sin(t * 0.8) * 0.3, 0); warden.h.bob(null);
  if (mate) mate.h.bob(now, 1.6);
  street.update(dt, now);

  obstacles(state.trip).forEach((o, i) => {
    const g = props[i]!;
    const q = at(o.at);
    const x = obstacleX(o, state.time) * (HALF - 0.4);
    if (o.kind === 'dog') g.rotation.y = x > g.position.x ? 0 : Math.PI;
    g.position.set(x, q.y, q.z);
  });
  for (const d of drops) {
    if (!d.m.visible) continue;
    d.life -= dt;
    d.v.y -= 6 * dt;
    d.m.position.addScaledVector(d.v, dt);
    d.m.visible = d.life > 0;
  }

  camera.position.set(player.position.x * 0.4 + 0.3, p.y + 3.3, p.z + 4.4);
  camera.lookAt(player.position.x * 0.6 + 0.45, p.y + 1.4, p.z - 3.5);
  camera.rotateZ(state.slosh * 0.025);

  const seconds = Math.ceil(state.time);
  $('timer').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  $('floor-label').textContent = state.progress <= 0 ? 'GROUND FLOOR · TAP' : state.progress >= 1 ? 'ROOFTOP · TANK' : `STAIRCASE · ${Math.round(state.progress * 100)}%`;
  $('instruction').textContent = state.phase === 'fill' && state.water >= 1 ? 'Full! Release to lift.' : state.phase === 'fill' && state.water >= MIN_CARRY && !input.held ? 'Hold to add more.' : INSTRUCTIONS[state.phase];
  $('trip').textContent = `TRIP ${state.trip + 1}`;
  $('delivered').textContent = `${scoreLitres(state).toFixed(1)} / ${TANK_GOAL} L`;
  $('tank-fill').style.width = `${Math.min(100, (state.delivered / TANK_GOAL) * 100)}%`;
  $('pot-value').textContent = `${Math.round(state.water * 100)}%`;
  $('meter-fill').style.width = `${state.water * 100}%`;
  const wild = Math.abs(state.slosh);
  $('sloshing').textContent = wild > SPILL_LIMIT ? 'SPILLING!' : wild > SPILL_LIMIT * 0.55 ? 'CAREFUL…' : 'WATER IS RESTING';
  $('sloshing').style.color = wild > SPILL_LIMIT ? '#b5412f' : '';
  if (toastTimer > 0 && (toastTimer -= dt) <= 0) $('toast').classList.remove('show');
  if (debug) $('debug').textContent = `phase ${state.phase}\nx ${state.x.toFixed(2)}\nslosh ${state.slosh.toFixed(2)}\nspilled ${state.spilled.toFixed(2)}\ncalls ${renderer.info.render.calls}\ntris ${renderer.info.render.triangles}`;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
