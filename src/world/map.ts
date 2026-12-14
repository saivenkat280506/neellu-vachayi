/**
 * The flat town: where every place sits and how the roads join them.
 *
 * Pure data on purpose — no DOM and no three.js imports, so the layout can be
 * checked by the tests and reused by any future headless run.
 *
 * Axes: +x is east, +z is south, y is up. The town is centred on 0,0.
 */

/** The seven places of the town. */
export type PlaceId = 'home' | 'college' | 'chai' | 'market' | 'investor' | 'workshop' | 'courier';

export interface Place {
  id: PlaceId;
  label: string;
  /** The short name used on narrow screens. */
  shortLabel: string;
  /** Centre of the footprint on the flat ground. */
  x: number;
  z: number;
  /** Footprint size. */
  w: number;
  d: number;
  /** Height of the walls. */
  h: number;
  /** Wall colour. */
  color: string;
}

/** The size of the town, centred on 0,0. */
export const TOWN = { width: 300, depth: 220 };

export const PLACES: Place[] = [
  {
    id: 'home',
    label: 'Home',
    shortLabel: 'Home',
    x: -40,
    z: -12,
    w: 9,
    d: 7.5,
    h: 7,
    color: '#d9a05c',
  },
  {
    id: 'college',
    label: 'College / Office',
    shortLabel: 'College',
    x: -6,
    z: -64,
    w: 10.5,
    d: 7.5,
    h: 9,
    color: '#8ea8c6',
  },
  {
    id: 'chai',
    label: 'Chai stall',
    shortLabel: 'Chai',
    // On the north-east corner plot of the bazaar crossing, off the carriageway.
    x: 2.4,
    z: -8.5,
    w: 6,
    d: 6,
    h: 4,
    color: '#c8703f',
  },
  {
    id: 'market',
    label: 'Market street',
    shortLabel: 'Market',
    x: 58,
    z: -11,
    w: 9,
    d: 7.5,
    h: 6,
    color: '#a9bd86',
  },
  {
    id: 'investor',
    label: 'Investor office',
    shortLabel: 'Investor',
    x: 58,
    z: -66,
    w: 9,
    d: 7.5,
    h: 9,
    color: '#9a8fb8',
  },
  {
    id: 'workshop',
    label: 'Workshop / supplier',
    shortLabel: 'Workshop',
    x: -6,
    z: 64,
    w: 9,
    d: 7.5,
    h: 8,
    color: '#b09a72',
  },
  {
    id: 'courier',
    label: 'Courier & returns',
    shortLabel: 'Courier',
    x: 58,
    z: 62,
    w: 9,
    d: 6.75,
    h: 6,
    color: '#74a2ab',
  },
];

/**
 * The road network: a long main road through the bazaar, two avenues north
 * and south to the college and the workshop, a ring of cross roads and an
 * east avenue that joins the market, the investor and the courier quarter.
 * Strips may cross; where they meet they simply share the asphalt.
 */
export const ROADS: { x: number; z: number; w: number; d: number }[] = [
  // Main bazaar street runs from the west avenue's centre line to the east
  // avenue's, so neither end is a stub.
  { x: -12.5, z: 0, w: 225, d: 5 },
  // College-to-workshop avenue and the north/south cross streets.
  { x: -6, z: 0, w: 5, d: 184 },
  { x: 5, z: -50, w: 260, d: 4.4 },
  { x: 5, z: 50, w: 260, d: 4.4 },
  // East avenue past the market, west avenue through the homes, and the
  // far east canal-side avenue.
  { x: 44, z: 0, w: 5, d: 184 },
  { x: -72, z: 0, w: 4.4, d: 184 },
  { x: 100, z: 0, w: 4.4, d: 184 },
  // The outer ring road and its two avenues, past the old edge of town.
  // The ring is the widest road in town; the cross streets are lanes.
  { x: 5, z: -92, w: 260, d: 7 },
  { x: 5, z: 92, w: 260, d: 7 },
  { x: -125, z: 0, w: 7, d: 191 },
  { x: 135, z: 0, w: 7, d: 191 },
];

/** Where the trees stand. Each is also a small solid the walker goes around. */
export const TREES: { x: number; z: number }[] = [
  // The old trees round the bazaar.
  [-35, -24], [-18, -23], [-34, 24], [4, -25], [7, -19], [3, 24], [9, 18], [31, -23], [33, 20],
  // Rows along the avenues and the cross roads, spaced like planted shade.
  ...[-34, -28, -20, -12, 12, 20, 28, 34].flatMap((z) => [[-9.8, z * 1.3], [-2.2, z * 1.3]]),
  ...[-76, -64, -40, -28, 28, 40, 64, 76].flatMap((z) => [[40.2, z], [47.8, z]]),
  ...[-60, -40, -20, 20, 40, 60].flatMap((z) => [[-75.8, z], [-68.2, z]]),
  ...[-60, -48, -36, -24, 12, 24, 36, 70, 82, 92].flatMap((x) => [[x, -53.8], [x, 53.8]]),
  ...[-104, -92, -80, -60, 76, 88].flatMap((x) => [[x, -3.8], [x, 3.8]]),
  // A planted belt just inside the playable edge, between fields and town.
  ...[-78, -60, -42, -24, -6, 12, 30, 48, 66, 78].flatMap((z) => [[-145, z], [145, z]]),
  ...[-126, -108, -90, -72, -54, -36, -18, 0, 18, 36, 54, 72, 90, 108, 126].flatMap((x) => [[x, -104], [x, 104]]),
].map(([x, z]) => ({ x: x as number, z: z as number }));

/** The side of the square a tree trunk blocks. */
export const TREE_SIZE = 1.2;

/** Where Lakshmi stands, just off the road beside her chai stall. */
export const LAKSHMI_SPOT = { x: -2.4, z: -3.2 };
/** The side of the square a standing person blocks. */
export const PERSON_SIZE = 1.1;

/** The six people whose stories help the founder test the lunch-box idea. */
export type PersonId = 'lakshmi' | 'priya' | 'ramesh' | 'iqbal' | 'devi' | 'rao';
export const PEOPLE: { id: PersonId; name: string; x: number; z: number; shirt: string }[] = [
  { id: 'lakshmi', name: 'Lakshmi', x: LAKSHMI_SPOT.x, z: LAKSHMI_SPOT.z, shirt: '#c2417a' },
  { id: 'priya', name: 'Priya', x: -14, z: -64.5, shirt: '#e3a92f' },
  { id: 'ramesh', name: 'Ramesh', x: 52, z: -66, shirt: '#3f7fbf' },
  { id: 'iqbal', name: 'Iqbal', x: -13, z: 64, shirt: '#6a58a8' },
  { id: 'devi', name: 'Devi', x: 52, z: 62, shirt: '#2f8c72' },
  { id: 'rao', name: 'Mrs Rao', x: 51.5, z: -5.2, shirt: '#d9573f' },
];

export interface Shop { name: string; x: number; z: number; w: number; d: number; color: string }
/** The shops lining the main street, between the story places. */
export const SHOPS: Shop[] = ([
  ['Sharma Kirana', -20, -8.5, 5, '#d98c5f'], ['Mobile Repair', -13.6, -8.5, 5, '#7fa8b8'],
  ['Anand Tailors', 15.5, -8.5, 5, '#c9a0b8'], ['Xerox & Print', 8.8, -8.5, 5, '#d6c26a'],
  ['Fresh Bakery', 25, -8.5, 5, '#e0a458'], ['Mithai House', -20, 8.5, 5, '#c8706a'],
  ['Cycle Works', -13.6, 8.5, 5, '#8fae7b'], ['Sai Medicals', 2.4, 8.5, 5, '#83b5a5'],
  ['Photo Studio', 8.8, 8.5, 5, '#a99ccb'], ['Flower Stall', 25, 8.5, 5, '#e3b04b'],
] as [string, number, number, number, string][]).map(([name, x, z, w, color]) => ({ name, x, z, w, d: 5, color }));

/** A solid footprint on the ground: its centre and size. */
export interface Footprint {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** Canal run east of the market, with two road bridges at the avenues. */
export const CANAL = { x: 115, z: 0, w: 12, d: 164 };
export const CANAL_BRIDGES = [-50, 50] as const;
/** Half the width between the two parapets of a bridge (road 5 plus walls). */
export const BRIDGE_HALF = 2.9;

/** A clock tower at the east end of the main street, in front of the canal. */
export const CLOCK_TOWER: Footprint = { x: 105.6, z: 0, w: 4, d: 4 };

/** Parked scooters along the street: position, facing and colour. */
export const SCOOTERS: { x: number; z: number; turn: number; color: string }[] = [
  { x: -17.4, z: -4.6, turn: 0.2, color: '#c23f38' },
  { x: -12.8, z: 4.7, turn: Math.PI - 0.3, color: '#3b8ea5' },
  { x: 5.4, z: -4.7, turn: 0, color: '#f3a712' },
  { x: 11, z: 4.6, turn: Math.PI, color: '#5b8c5a' },
];

/** Potted plants along the footpaths. */
export const POTS: { x: number; z: number }[] = [
  { x: -21.3, z: -4.9 },
  { x: -10.2, z: -5.6 },
  { x: -1.6, z: 4.8 },
  { x: 10.8, z: -4.9 },
  { x: -19, z: 4.9 },
];

/** Three milk cans beside the chai stall. */
export const MILK_CANS: { x: number; z: number }[] = [
  { x: 0.4, z: -4.95 },
  { x: 0.9, z: -4.95 },
  { x: 1.4, z: -4.95 },
];

/** The bench beside the chai stall. */
export const CHAI_BENCH = { x: 3.3, z: -5.0, w: 2.2, d: 0.6 };

/** The electric poles along both footpaths. */
export const STREET_POLES: { x: number; z: number }[] = [-22, -11, -1.5, 11.5, 27].flatMap((x) => [
  { x, z: -5.4 },
  { x, z: 5.4 },
]);

/** A painted auto-rickshaw waiting bay at the eastern market footpath. */
export const AUTO_STANDS: Footprint[] = [{ x: 76, z: 7.1, w: 3.6, d: 1.4 }];

/** The chai stall, whose open counter faces the road from home. */
const CHAI_PLACE = PLACES.find((p) => p.id === 'chai')!;

/** Footprints given as offsets from a place's centre. */
function around(id: PlaceId, list: [number, number, number, number][]): Footprint[] {
  const p = PLACES.find((place) => place.id === id)!;
  return list.map(([dx, dz, w, d]) => ({ x: p.x + dx, z: p.z + dz, w, d }));
}

/** The footprints of every street prop a walker could bump into. */
export const STREET_OBSTACLES: Footprint[] = [
  // Water is impassable; the only gaps are the bridge decks, whose stone
  // parapets are the edges of the blocked pieces.
  ...[[-82, -BRIDGE_HALF - 50], [BRIDGE_HALF - 50, 50 - BRIDGE_HALF], [BRIDGE_HALF + 50, 82]].map(([from, to]) => ({
    x: CANAL.x, z: (from! + to!) / 2, w: CANAL.w + 2, d: to! - from!,
  })),
  // The weir wall at the north end and the culvert headwall at the south end.
  { x: CANAL.x, z: -CANAL.d / 2 - 0.8, w: CANAL.w + 3, d: 1.6 },
  { x: CANAL.x, z: CANAL.d / 2 + 0.8, w: CANAL.w + 3, d: 1.6 },
  // Shop counters and the crate stacks beside them.
  ...SHOPS.flatMap((shop) => {
    const face = shop.z < 0 ? 1 : -1;
    const front = shop.z + (face * shop.d) / 2;
    return [
      { x: shop.x - shop.w * 0.12, z: front + face * 0.55, w: shop.w * 0.55, d: 0.55 },
      { x: shop.x + shop.w * 0.28, z: front + face, w: 0.5, d: 1.4 },
    ];
  }),
  // The chai stall's open counter.
  { x: CHAI_PLACE.x - CHAI_PLACE.w / 2 - 0.42, z: CHAI_PLACE.z, w: 0.6, d: CHAI_PLACE.d - 1.4 },
  // Parked scooters.
  ...SCOOTERS.map((s) => ({ x: s.x, z: s.z, w: 1.6, d: 0.8 })),
  // Potted plants.
  ...POTS.map((p) => ({ x: p.x, z: p.z, w: 0.9, d: 0.9 })),
  // Milk cans, grouped; the bench.
  { x: 0.9, z: -4.95, w: 1.4, d: 0.6 },
  { x: CHAI_BENCH.x, z: CHAI_BENCH.z, w: CHAI_BENCH.w + 0.2, d: CHAI_BENCH.d + 0.2 },
  // Electric poles.
  ...STREET_POLES.map((p) => ({ x: p.x, z: p.z, w: 0.4, d: 0.4 })),
  ...AUTO_STANDS,
  // The four campus gate piers are solid; the high crossbar stays above the walker.
  ...[-9.4, -7.8, -4.2, -2.6].map((x) => ({ x, z: -54.5, w: 0.45, d: 0.45 })),
  // Props round the four outer places, kept relative to each place so they
  // move with it.
  ...around('college', [
    // Notice board, bike rack, east bench and shrubs.
    [-4.1, 4.47, 1.5, 0.4], [4.15, 4.37, 1.7, 1.3], [5.97, 0, 0.8, 2.2], [5.87, -1.95, 0.9, 0.9], [5.87, 1.95, 0.9, 0.9],
  ]),
  ...around('investor', [
    // Planters with bollards, and the east table.
    [-3.35, 4.44, 1.5, 0.9], [3.35, 4.44, 1.5, 0.9], [5.12, 0, 1.2, 2.3],
  ]),
  ...around('workshop', [
    // Drums, workbench, pallets and hand truck.
    [-3.75, -4.3, 1.4, 0.7], [3.65, -4.27, 1.5, 0.8], [5.08, -1.2, 1, 1.4], [5.08, 1.4, 0.7, 1.3],
  ]),
  ...around('courier', [
    // Postbox, parcel pallet, loading deck, scooter and south parcels.
    [-3.65, -4.095, 0.6, 0.6], [3.55, -4.025, 1.4, 1], [5.02, 0.75, 1.1, 2.9], [5.18, -1.9, 0.9, 1.6], [-1.85, 3.925, 0.7, 0.7],
  ]),
];

/** Two shoppers who stand on the footpaths; they become customers in chapter 6. */
export const SHOPPERS: readonly { name: string; x: number; z: number; shirt: string }[] = [
  { name: 'Mohan', x: -15.4, z: -4.1, shirt: '#d9573f' },
  { name: 'Kavya', x: 5, z: 4.2, shirt: '#6a58a8' },
];

/** Landmarks that give each district a face you can steer by. */
export type LandmarkKind = 'temple' | 'park' | 'tank' | 'tower';
export interface Landmark extends Footprint {
  kind: LandmarkKind;
  /** False for a park: you can walk in it (its benches and trees are solid). */
  solid: boolean;
}
export const LANDMARKS: Landmark[] = [
  // A small temple at the west end, past the homes.
  { kind: 'temple', x: -92, z: -10, w: 9, d: 9, solid: true },
  // A park with a lawn, benches and trees beside the college avenue.
  { kind: 'park', x: -28, z: -30, w: 22, d: 16, solid: false },
  // The water tank on its stilts above the market quarter.
  { kind: 'tank', x: 80, z: -26, w: 5, d: 5, solid: true },
  // A mobile tower behind the workshops.
  { kind: 'tower', x: 22, z: 72, w: 3, d: 3, solid: true },
];
/** The benches in the park, solid to the walker. */
export const PARK_BENCHES: Footprint[] = (() => {
  const park = LANDMARKS.find((l) => l.kind === 'park')!;
  return [-6, 0, 6].flatMap((dx) => [
    { x: park.x + dx, z: park.z - park.d / 2 + 2.2, w: 2.2, d: 0.7 },
    { x: park.x + dx, z: park.z + park.d / 2 - 2.2, w: 2.2, d: 0.7 },
  ]);
})();

/** Six named areas give the aerial map distinct local character. */
export type DistrictId = 'old-bazaar' | 'residential' | 'tech' | 'industrial' | 'campus' | 'lakeside';

/** The kind of filler building, which sets its shape and colours. */
export type BlockKind = 'house' | 'shop' | 'office' | 'shed';
export interface Block extends Footprint {
  h: number;
  kind: BlockKind;
  district: DistrictId;
  color: string;
  /** Which side faces the road: +1 or -1 along x or z. */
  faceX: number;
  faceZ: number;
}

/** The local area around a point. */
export function districtAt(x: number, z: number): DistrictId {
  if (x > 122) return 'lakeside';
  if (z > 30) return 'industrial';
  if (z < -30 && x < 25) return 'campus';
  if (z < -30) return 'tech';
  if (Math.abs(z) < 30 && x > 15) return 'old-bazaar';
  return 'residential';
}

const BLOCK_KIND: Record<DistrictId, BlockKind> = {
  'old-bazaar': 'shop', residential: 'house', tech: 'office', industrial: 'shed', campus: 'house', lakeside: 'house',
};

const BLOCK_COLORS: Record<BlockKind, string[]> = {
  house: ['#e8c4ad', '#c4d9d4', '#dccbe6', '#e9d9a6', '#d7b49e', '#f0d7c2', '#b9d3b0'],
  shop: ['#e0a458', '#d98c5f', '#7fa8b8', '#c9a0b8', '#d6c26a', '#8fae7b', '#e3b04b'],
  office: ['#aebdd0', '#c8cfd8', '#9fb3c8', '#d9d2c3', '#b7c6c2'],
  shed: ['#b9aa8f', '#a7b2b8', '#c7b79a', '#9fa89a', '#c2a58a'],
};

const CAMPUS_COLORS = ['#e7d9b8', '#d9b99b', '#c9d9a0', '#ddd0b0', '#cfc0a8'];
const LAKESIDE_COLORS = ['#ead7ad', '#bfe0d9', '#f0c9b5', '#d6e2a8', '#e9b9a3'];
const pick = (list: string[], r: number) => list[Math.floor(r * list.length) % list.length]!;

/**
 * Filler buildings along every road, so the walk between story places passes
 * a real town. Pure and seeded: the same town every time. Each one stands
 * back from its road, and keeps clear of the places, the bazaar, the people,
 * the trees and every other block.
 */
export const BLOCKS: Block[] = (() => {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const out: Block[] = [];
  const keepClear: Footprint[] = [
    ...PLACES.map((p) => ({ x: p.x, z: p.z, w: p.w + 14, d: p.d + 10 })),
    // The bazaar around the chai stall stays as it is.
    { x: -5, z: 0, w: 40, d: 28 },
    ...PEOPLE.map((p) => ({ x: p.x, z: p.z, w: 5, d: 5 })),
    ...TREES.map((t) => ({ x: t.x, z: t.z, w: 2.4, d: 2.4 })),
    ...ROADS.map((r) => ({ x: r.x, z: r.z, w: r.w + 4, d: r.d + 4 })),
    ...LANDMARKS.map((l) => ({ x: l.x, z: l.z, w: l.w + 4, d: l.d + 4 })),
    { x: CANAL.x, z: CANAL.z, w: CANAL.w + 4, d: CANAL.d + 4 },
  ];
  const hits = (a: Footprint, b: Footprint, gap: number) =>
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + gap;
  const fits = (box: Footprint) =>
    Math.abs(box.x) + box.w / 2 <= TOWN.width / 2 - 2 &&
    Math.abs(box.z) + box.d / 2 <= TOWN.depth / 2 - 2 &&
    !keepClear.some((k) => hits(box, k, 0)) &&
    !out.some((b) => hits(box, b, 0.25));

  for (const road of ROADS) {
    const alongX = road.w > road.d;
    const length = alongX ? road.w : road.d;
    for (const [side, row] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
      for (let t = -length / 2 + 4; t < length / 2 - 4; ) {
        const along = alongX ? road.x + t : road.z + t;
        const probeX = alongX ? along : road.x + side * 8;
        const probeZ = alongX ? road.z + side * 8 : along;
        const district = districtAt(probeX, probeZ);
        const kind = BLOCK_KIND[district];
        const wide = kind === 'shed' ? 9 + rand() * 4 : kind === 'office' ? 8 + rand() * 3 : 6.5 + rand() * 2.5;
        const deep = kind === 'shed' ? 7.5 + rand() * 2.2 : 6.3 + rand() * 1.1;
        // Past the old edge of town, homes are taller blocks of flats.
        const outer = Math.abs(probeX) > 85 || Math.abs(probeZ) > 62;
        const h = district === 'campus' ? 5 + rand() * 4 : district === 'lakeside' ? 4 + rand() * 3 :
          kind === 'office' ? 10 + rand() * 9 : kind === 'shed' ? 5 + rand() * 2.5 : kind === 'shop' ? 6 + rand() * 4 : outer ? 10 + rand() * 8 : 5 + rand() * 5;
        const back = (alongX ? road.d : road.w) / 2 + 2.2 + deep / 2 + row * 10;
        const box = alongX
          ? { x: along + wide / 2, z: road.z + side * back, w: wide, d: deep }
          : { x: road.x + side * back, z: along + wide / 2, w: deep, d: wide };
        if (fits(box)) {
          const palette = BLOCK_COLORS[kind];
          out.push({
            ...box,
            h,
            kind,
            district,
            color: district === 'campus' ? pick(CAMPUS_COLORS, rand()) : district === 'lakeside' ? pick(LAKESIDE_COLORS, rand()) : palette[Math.floor(rand() * palette.length)]!,
            faceX: alongX ? 0 : -side,
            faceZ: alongX ? -side : 0,
          });
        }
        t += wide + 0.3 + rand() * 0.6;
      }
    }
  }
  return out;
})();

/** True when a footprint touches any building, tree, landmark or person. */
function crowded(box: Footprint, gap: number): boolean {
  const hit = (o: Footprint) => Math.abs(box.x - o.x) < (box.w + o.w) / 2 + gap && Math.abs(box.z - o.z) < (box.d + o.d) / 2 + gap;
  return (
    PLACES.some(hit) || SHOPS.some(hit) || BLOCKS.some(hit) || LANDMARKS.some(hit) || STREET_OBSTACLES.some(hit) ||
    PEOPLE.some((p) => hit({ x: p.x, z: p.z, w: 2, d: 2 })) ||
    TREES.some((t) => hit({ x: t.x, z: t.z, w: TREE_SIZE, d: TREE_SIZE }))
  );
}

/** Inside the old bazaar, which keeps its own poles and paving. */
const inBazaar = (x: number, z: number) => Math.abs(x + 5) < 21 && Math.abs(z) < 13;

/** Street lamps along the kerbs of every road outside the bazaar. */
export const LAMPS: { x: number; z: number; faceX: number; faceZ: number }[] = (() => {
  const out: { x: number; z: number; faceX: number; faceZ: number }[] = [];
  ROADS.forEach((road, r) => {
    const alongX = road.w > road.d;
    const length = alongX ? road.w : road.d;
    for (const side of [-1, 1]) {
      for (let t = -length / 2 + 6 + (side > 0 ? 9 : 0) + r * 2; t < length / 2 - 4; t += 18) {
        const x = alongX ? road.x + t : road.x + side * (road.w / 2 + 0.35);
        const z = alongX ? road.z + side * (road.d / 2 + 0.35) : road.z + t;
        // Not on a crossing, not in the bazaar, not on anything else.
        const crossing = ROADS.some((o) => o !== road && Math.abs(x - o.x) < o.w / 2 + 3 && Math.abs(z - o.z) < o.d / 2 + 3);
        if (crossing || inBazaar(x, z) || crowded({ x, z, w: 0.4, d: 0.4 }, 0.6)) continue;
        out.push({ x, z, faceX: alongX ? 0 : -side, faceZ: alongX ? -side : 0 });
      }
    }
  });
  return out;
})();
/** The side of the square a lamp post blocks. */
export const LAMP_SIZE = 0.4;

/** Coconut palms in the yards of the homes and along the west main road. */
export const PALMS: { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = [];
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 900 && out.length < 80; i++) {
    const x = -(TOWN.width / 2 - 6) + rand() * (TOWN.width - 12);
    const z = -(TOWN.depth / 2 - 6) + rand() * (TOWN.depth - 12);
    const box = { x, z, w: TREE_SIZE, d: TREE_SIZE };
    const onRoad = ROADS.some((r) => Math.abs(x - r.x) < r.w / 2 + 3.2 && Math.abs(z - r.z) < r.d / 2 + 3.2);
    if (onRoad || inBazaar(x, z) || crowded(box, 1.2) || out.some((p) => Math.hypot(p.x - x, p.z - z) < 5)) continue;
    out.push({ x, z });
  }
  return out;
})();

/** Open ground that would otherwise be bare grass, given a use. */
export type PatchKind = 'garden' | 'parking' | 'yard' | 'paved';
export interface Patch extends Footprint {
  kind: PatchKind;
  district: DistrictId;
}
/** A solid parked vehicle or stacked container on a patch. */
export interface Parked extends Footprint {
  kind: 'car' | 'container';
  color: string;
}

/** Gardens, parking, yards and paved courts where the filler blocks leave gaps. */
export const { PATCHES, PARKED }: { PATCHES: Patch[]; PARKED: Parked[] } = (() => {
  const patches: Patch[] = [];
  const parked: Parked[] = [];
  let seed = 23;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const hit = (a: Footprint, b: Footprint, gap: number) =>
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + gap;
  const solids: Footprint[] = [
    ...PLACES, ...SHOPS, ...BLOCKS, ...LANDMARKS, ...STREET_OBSTACLES, ...PARK_BENCHES,
    ...PEOPLE.map((p) => ({ x: p.x, z: p.z, w: 3, d: 3 })),
    ...TREES.map((t) => ({ x: t.x, z: t.z, w: 2, d: 2 })),
    ...PALMS.map((t) => ({ x: t.x, z: t.z, w: 2, d: 2 })),
    ...LAMPS.map((t) => ({ x: t.x, z: t.z, w: 1.4, d: 1.4 })),
    // The bazaar, the college lawns and the canal keep their own ground.
    { x: -5, z: 0, w: 50, d: 30 },
    { x: -6, z: -68, w: 42, d: 33 },
    { x: CANAL.x, z: CANAL.z, w: CANAL.w + 18, d: CANAL.d + 22 },
  ];
  const sizes: Record<PatchKind, [number, number]> = { garden: [6, 5], parking: [8.5, 6], yard: [11, 7], paved: [6, 6] };
  const kindsFor: Record<DistrictId, PatchKind[]> = {
    'old-bazaar': ['paved', 'parking', 'paved'],
    residential: ['garden', 'garden', 'paved', 'parking'],
    tech: ['parking', 'parking', 'garden'],
    industrial: ['yard', 'yard', 'parking'],
    campus: ['garden', 'garden', 'paved'],
    lakeside: ['garden', 'paved', 'garden'],
  };
  const CAR_COLORS = ['#c23f38', '#3b8ea5', '#f3f0e6', '#4a5560', '#e3a92f', '#5b8c5a'];
  for (let z = -TOWN.depth / 2 + 8; z < TOWN.depth / 2 - 6; z += 2) {
    for (let x = -TOWN.width / 2 + 8; x < TOWN.width / 2 - 6; x += 2) {
      if (patches.length >= 150) break;
      const district = districtAt(x, z);
      const kinds = kindsFor[district];
      const kind = kinds[Math.floor(rand() * kinds.length)]!;
      const [w, d] = sizes[kind];
      const box = { x, z, w, d };
      if (Math.abs(x) + w / 2 > TOWN.width / 2 - 4 || Math.abs(z) + d / 2 > TOWN.depth / 2 - 4) continue;
      if (ROADS.some((r) => hit(box, r, 2.6))) continue;
      if (solids.some((o) => hit(box, o, 1.0)) || patches.some((o) => hit(box, o, 1.2))) continue;
      patches.push({ ...box, kind, district });
      if (kind === 'parking') {
        const bays = Math.floor((w - 1) / 2.6);
        for (let i = 0; i < bays; i++) {
          if (rand() < 0.35) continue;
          parked.push({ kind: 'car', x: x - (bays * 2.6) / 2 + 1.3 + i * 2.6, z: z - 0.4, w: 1.9, d: 4, color: CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)]! });
        }
      } else if (kind === 'yard') {
        for (const [dx, dz] of [[-2.8, -1.6], [2.8, -1.6], [-2.8, 1.8]] as const) {
          if (rand() < 0.3) continue;
          parked.push({ kind: 'container', x: x + dx, z: z + dz, w: 5.2, d: 2.2, color: CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)]! });
        }
      }
    }
  }
  return { PATCHES: patches, PARKED: parked };
})();
// Parked cars and containers are solid like any other street prop.
STREET_OBSTACLES.push(...PARKED.map(({ x, z, w, d }) => ({ x, z, w, d })), CLOCK_TOWER);

/** A loop that traffic drives round, as corner points, keeping to the left. */
export const TRAFFIC_LOOPS: { x: number; z: number }[][] = [
  [{ x: -125, z: -92 }, { x: 135, z: -92 }, { x: 135, z: 92 }, { x: -125, z: 92 }],
  [{ x: -72, z: -50 }, { x: 44, z: -50 }, { x: 44, z: 50 }, { x: -72, z: 50 }],
  [{ x: 44, z: -50 }, { x: 100, z: -50 }, { x: 100, z: 50 }, { x: 44, z: 50 }],
  // Market side road through both canal bridges, with the outer avenue as return.
  [{ x: 100, z: -50 }, { x: 135, z: -50 }, { x: 135, z: 50 }, { x: 100, z: 50 }],
];
