/**
 * Things to notice around town: small moments about how people carry and eat
 * lunch. Walking up to one and looking closer notes it in the journal. Three
 * of them are enough to choose an idea; the rest reward exploring.
 *
 * Pure data: where each one is and what you see there.
 */
export interface Notice {
  id: string;
  x: number;
  z: number;
  /** Short title, as on the marker. */
  title: string;
  /** What you see. */
  text: string;
  /** What it suggests for a lunch box. */
  insight: string;
}

export const NOTICES: Notice[] = [
  { id: 'bus-stop', x: 32, z: -3.7, title: 'The bus stop', text: 'Three office workers eat cold idli from steel tiffins while they wait. One shakes out a soggy cloth bag.', insight: 'Food goes cold and bags get wet on the commute.' },
  { id: 'college-gate', x: -2.6, z: -57, title: 'The college gate', text: 'A queue outside the canteen. A notice says "Rice finished, 1:10 pm". Students with home food eat it on the steps.', insight: 'Home food matters when the canteen runs out.' },
  { id: 'site', x: 30, z: 46.3, title: 'The building site', text: 'Workers untie lunch from knotted cloth at noon and eat in the sun. The rotis have gone hard.', insight: 'Long mornings dry food out.' },
  { id: 'riders', x: 64, z: 56.5, title: 'Courier riders', text: 'A rider eats on the seat of her scooter between parcels. Dal has leaked onto the seat cover again.', insight: 'Leaks are a daily problem on two-wheelers.' },
  { id: 'temple', x: -88.5, z: -3.4, title: 'The temple steps', text: 'Prasad is handed out in leaf cups. An old man says he likes that nothing is plastic.', insight: 'Some buyers care what a box is made of.' },
  { id: 'park', x: -21.5, z: -30, title: 'The park bench', text: 'A grandmother feeds a child from a plastic box. Oil has seeped through the lid onto her sari.', insight: 'Oily curries need a seal that really holds.' },
  { id: 'market-seller', x: 66, z: -4.8, title: 'The vessel shop', text: 'The steel-vessel seller says heavy three-tier tiffins do not sell like before. People want lighter boxes.', insight: 'Weight decides what people carry every day.' },
  { id: 'office', x: 63, z: -58.5, title: 'The office entrance', text: 'A pile of delivery bags at reception. A guard says the staff order in every day at ₹150 a meal.', insight: 'Some people already pay a lot for a warm lunch.' },
  { id: 'tank', x: 80, z: -21.5, title: 'Under the water tank', text: 'Auto drivers share one big tiffin in the shade, passing it round. Nobody has a spoon.', insight: 'Sharing and simple handling matter too.' },
  { id: 'chai', x: 1.6, z: -3.2, title: 'Beside the chai stall', text: 'Lakshmi wraps her tea flask in a towel to keep it hot all morning.', insight: 'People already improvise insulation.' },
  { id: 'home-kitchen', x: -36, z: -6.4, title: 'Your own kitchen window', text: 'Your neighbour packs a steel dabba, a rubber band round the lid, and a damp cloth "for leaks".', insight: 'Families patch leaks with whatever is at hand.' },
  { id: 'workshop-floor', x: 1, z: 57.5, title: 'The workshop floor', text: 'An apprentice eats standing at the lathe, lunch box balanced on a stool, dust settling on it.', insight: 'A lid that shuts between bites would help.' },
];

/** How many notes unlock choosing an idea. */
export const NOTICES_TO_DECIDE = 3;
