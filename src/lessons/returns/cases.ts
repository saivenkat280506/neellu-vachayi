/**
 * Return cases and invented example product rules for ReturnsDesk.
 *
 * Pure data only — zero DOM or three.js imports so rules and tests can run
 * anywhere. All prices, repair costs, and rules are invented learning examples.
 */

export type ProductKind = 'lunch-box' | 'tshirt' | 'headphones';

export type DecisionId =
  | 'restock'
  | 'repair'
  | 'open-box'
  | 'supplier'
  | 'recycle'
  | 'reject';

export type CaseTag = 'honest' | 'hidden-fault' | 'fraud';

export interface ProductSpec {
  id: ProductKind;
  name: string;
  price: number;
  unitCost: number;
  summary: string;
}

export interface DecisionOption {
  id: DecisionId;
  label: string;
  buttonHint: string;
  ruleSummary: string;
}

export interface InspectionOption {
  id: string;
  label: string;
  hint: string;
  minutes: number;
}

export interface InspectionFinding {
  summary: string;
  missedNote?: string;
}

export interface DecisionOutcome {
  recovered: number;
  note: string;
}

export interface ReturnCase {
  id: string;
  number: number;
  product: ProductKind;
  customerName: string;
  claimTitle: string;
  customerMessage: string;
  orderDaysAgo: number;
  tags: readonly CaseTag[];
  findings: Record<string, InspectionFinding>;
  crucialInspections: readonly string[];
  bestDecision: DecisionId;
  parMinutes: number;
  outcomes: Record<DecisionId, DecisionOutcome>;
  takeaway: string;
}

export const PRODUCTS: Record<ProductKind, ProductSpec> = {
  'lunch-box': {
    id: 'lunch-box',
    name: 'TiffinKeep Insulated Lunch Box',
    price: 700,
    unitCost: 360,
    summary: '3-compartment stainless steel inner, PP lid, silicone gasket (620 g).',
  },
  tshirt: {
    id: 'tshirt',
    name: 'Kaveri Combed Cotton Tee',
    price: 600,
    unitCost: 260,
    summary: '220 GSM combed cotton Henley with wooden collar button and hangtag.',
  },
  headphones: {
    id: 'headphones',
    name: 'SwarBeat ANC Headphones',
    price: 1600,
    unitCost: 850,
    summary: 'Wireless Bluetooth + detachable 3.5 mm aux cable and USB-C port.',
  },
};

export const DECISIONS: readonly DecisionOption[] = [
  {
    id: 'restock',
    label: 'Restock as new',
    buttonHint: 'Sealed & pristine',
    ruleSummary: 'Unopened factory seal, intact tags, and exact weight/SKU (repack ₹20).',
  },
  {
    id: 'open-box',
    label: 'Sell as open-box',
    buttonHint: 'Opened, clean item',
    ruleSummary: 'Box or polybag torn, tried cleanly once, zero wear, stains, or faults.',
  },
  {
    id: 'repair',
    label: 'Repair & refurbish',
    buttonHint: 'Fix small part/trim',
    ruleSummary: 'Fixable small part or trim only: ₹45 gasket, ₹50 tailor, or ₹90 aux cord.',
  },
  {
    id: 'supplier',
    label: 'Claim supplier credit',
    buttonHint: 'Factory core fault',
    ruleSummary: 'Factory core defect (vacuum weld, dead battery IC, bad batch), no abuse.',
  },
  {
    id: 'recycle',
    label: 'Accept & recycle',
    buttonHint: 'Honest ruin, scrap',
    ruleSummary: 'Honest return ruined in transit; unrepairable and excluded by supplier.',
  },
  {
    id: 'reject',
    label: 'Reject return',
    buttonHint: 'Fraud or misuse',
    ruleSummary: 'Swapped item, counterfeit, wardrobing, or clear misuse; keep order payment.',
  },
];

export const INSPECTIONS: Record<ProductKind, readonly InspectionOption[]> = {
  'lunch-box': [
    {
      id: 'box-seal',
      label: 'Box & Seal Check',
      hint: 'Check outer sleeve, shrink-wrap, latches, and brand stamp.',
      minutes: 2,
    },
    {
      id: 'order-weight',
      label: 'Order & Weight Match',
      hint: 'Compare scale weight (620 g expected) and invoice SKU.',
      minutes: 2,
    },
    {
      id: 'leak-test',
      label: 'Leak & Water Test',
      hint: 'Fill warm water, latch lid, and invert for 30 seconds.',
      minutes: 4,
    },
    {
      id: 'thermal-test',
      label: 'Thermal Retention Check',
      hint: 'Pour hot water and feel outer shell for vacuum loss.',
      minutes: 5,
    },
    {
      id: 'smell-swab',
      label: 'Smell & Residue Swab',
      hint: 'Sniff corners and wipe under gasket for food oil or heat warp.',
      minutes: 2,
    },
  ],
  tshirt: [
    {
      id: 'tag-packaging',
      label: 'Tag & Packaging Check',
      hint: 'Inspect hangtag plastic barb, polybag seal, and spare button.',
      minutes: 2,
    },
    {
      id: 'underarm-collar',
      label: 'Underarm & Collar Check',
      hint: 'Flip inside-out for deodorant marks, cologne, or collar stretch.',
      minutes: 2,
    },
    {
      id: 'seam-stretch',
      label: 'Seam & Stitch Check',
      hint: 'Tug shoulder and hem stitches; verify wooden buttons.',
      minutes: 3,
    },
    {
      id: 'uv-stain',
      label: 'Bright-Light Stain Check',
      hint: 'Check front and back fabric for courier grease, oil, or dye marks.',
      minutes: 3,
    },
    {
      id: 'order-invoice',
      label: 'Size Label & Invoice Match',
      hint: 'Confirm neck label size and SKU match dispatch slip.',
      minutes: 2,
    },
  ],
  headphones: [
    {
      id: 'seal-weight',
      label: 'Box, Seal & Accessories',
      hint: 'Check box sleeve, tamper sticker, USB-C lead, and 3.5 mm aux cord.',
      minutes: 2,
    },
    {
      id: 'serial-auth',
      label: 'Serial & Authenticity Check',
      hint: 'Match headband serial to dispatch log and inspect moulded logo.',
      minutes: 3,
    },
    {
      id: 'audio-mic',
      label: 'Audio, Bluetooth & Cable Test',
      hint: 'Test wireless sweep, ANC, mic, and wired 3.5 mm playback.',
      minutes: 4,
    },
    {
      id: 'battery-port',
      label: 'Battery & Charging Check',
      hint: 'Read USB-C charging amps and inspect port pins.',
      minutes: 4,
    },
    {
      id: 'earcup-hygiene',
      label: 'Ear-Cup & Moisture Check',
      hint: 'Check earpads for wax or sweat and inspect white moisture strip.',
      minutes: 2,
    },
  ],
};

export const CASES: readonly ReturnCase[] = [
  {
    id: 'case-01',
    number: 1,
    product: 'lunch-box',
    customerName: 'Ananya · Pune',
    claimTitle: 'Ordered two by mistake for hostel',
    customerMessage:
      'I accidentally placed two orders during checkout. Keeping one and returning the second box completely unopened.',
    orderDaysAgo: 2,
    tags: ['honest'],
    crucialInspections: ['box-seal', 'order-weight'],
    parMinutes: 4,
    bestDecision: 'restock',
    findings: {
      'box-seal': {
        summary: 'Factory shrink-wrap and tamper seal are completely intact; outer sleeve is crisp.',
        missedNote: 'Box & Seal Check confirms the factory shrink-wrap was never broken.',
      },
      'order-weight': {
        summary: 'Scale reads 620 g — exact match for a genuine 3-compartment TiffinKeep.',
        missedNote: 'Order & Weight Match rules out an empty or brick-swapped sealed box.',
      },
      'leak-test': {
        summary: 'Watertight after 30 s invert (note: testing broke the original shrink-wrap).',
      },
      'thermal-test': {
        summary: 'Outer wall stays cool with hot water inside; vacuum insulation works.',
      },
      'smell-swab': {
        summary: 'Clean factory steel scent only; zero residue.',
      },
    },
    outcomes: {
      restock: {
        recovered: 680,
        note: 'Verified sealed and full weight; restocked cleanly for ₹680 net after ₹20 polybag.',
      },
      'open-box': {
        recovered: 480,
        note: 'Left ₹200 on the table by discounting a factory-sealed box as open-box.',
      },
      repair: {
        recovered: 435,
        note: 'Paid ₹45 workshop handling needlessly and downgraded a brand-new unit.',
      },
      supplier: {
        recovered: -60,
        note: 'Supplier rejected claim on a flawless sealed unit and billed ₹60 return freight.',
      },
      recycle: {
        recovered: 50,
        note: 'Scrapped a brand-new ₹700 lunch box for ₹50 of steel.',
      },
      reject: {
        recovered: -200,
        note: 'Honest customer won the marketplace dispute; you ate return loss plus ₹200 fee.',
      },
    },
    takeaway: 'Never restock blindly, but do not discount or open a verified sealed return unnecessarily.',
  },
  {
    id: 'case-02',
    number: 2,
    product: 'tshirt',
    customerName: 'Neha · Hyderabad',
    claimTitle: 'Need XL instead of L — tried on once',
    customerMessage:
      'Loved the colour, tried it on for half a minute over a vest and realised I need one size up. Outer bag tore when opening.',
    orderDaysAgo: 3,
    tags: ['honest'],
    crucialInspections: ['tag-packaging', 'underarm-collar'],
    parMinutes: 4,
    bestDecision: 'open-box',
    findings: {
      'tag-packaging': {
        summary: 'Outer printed polybag is ripped open, but original hangtag is factory-barbed.',
        missedNote: 'Tag & Packaging Check shows the original polybag is torn, barring new restock.',
      },
      'underarm-collar': {
        summary: 'Zero deodorant, perfume, or collar stretch; genuinely tried over a vest.',
        missedNote: 'Underarm & Collar Check proves the shirt was not worn outside or washed.',
      },
      'seam-stretch': {
        summary: 'All seams, collar rib, and wooden buttons are firm.',
      },
      'uv-stain': {
        summary: 'Completely clean fabric under bright light.',
      },
      'order-invoice': {
        summary: 'Size L neck label matches original dispatch invoice.',
      },
    },
    outcomes: {
      restock: {
        recovered: -140,
        note: 'Shipped in a torn polybag as brand new; next buyer complained and returned it.',
      },
      'open-box': {
        recovered: 420,
        note: 'Clean unworn shirt sold honestly as open-box for ₹420.',
      },
      repair: {
        recovered: 370,
        note: 'Nothing needed fixing; paid ₹50 tailor check for no gain.',
      },
      supplier: {
        recovered: -50,
        note: 'Supplier rejected claim on a defect-free garment and charged ₹50 freight.',
      },
      recycle: {
        recovered: 30,
        note: 'Scrapped a wearable clean cotton tee for ₹30.',
      },
      reject: {
        recovered: -180,
        note: 'Buyer had valid return rights and clean tags; dispute reversed with ₹180 penalty.',
      },
    },
    takeaway: 'Torn packaging without garment wear belongs in Open-box — honest labelling prevents repeat returns.',
  },
  {
    id: 'case-03',
    number: 3,
    product: 'headphones',
    customerName: 'Pranav · Bengaluru',
    claimTitle: 'Audio drops out when plugged into laptop',
    customerMessage:
      'Bluetooth works on my phone, though when I connect the wire to my office laptop the left side cuts out.',
    orderDaysAgo: 4,
    tags: ['hidden-fault'],
    crucialInspections: ['audio-mic'],
    parMinutes: 4,
    bestDecision: 'repair',
    findings: {
      'seal-weight': {
        summary: 'Complete box and pouches; detachable 3.5 mm aux cable has a visible sharp bend.',
      },
      'serial-auth': {
        summary: 'Serial matches order invoice; authentic SwarBeat unit.',
      },
      'audio-mic': {
        summary: 'Bluetooth stereo, ANC, and mic are crystal clear; only the detachable aux cord crackles.',
        missedNote: 'Audio, Bluetooth & Cable Test isolates the fault to the ₹90 removable aux cord.',
      },
      'battery-port': {
        summary: 'Draws steady 1.0 A via USB-C; battery holds charge well.',
      },
      'earcup-hygiene': {
        summary: 'Clean earpads, dry white moisture indicator.',
      },
    },
    outcomes: {
      restock: {
        recovered: -250,
        note: 'Next buyer hit the faulty aux cable and returned it with a 1-star complaint.',
      },
      'open-box': {
        recovered: -200,
        note: 'Sold with a broken cable inside the box; open-box buyer returned it immediately.',
      },
      repair: {
        recovered: 1150,
        note: 'Replaced the ₹90 detachable 3.5 mm cable and recovered ₹1,150 refurbished.',
      },
      supplier: {
        recovered: -80,
        note: 'Supplier tested Bluetooth drivers, found them healthy, and rejected the cord claim.',
      },
      recycle: {
        recovered: 120,
        note: 'Salvaged ₹120 parts from a ₹1,600 headset that only needed a ₹90 cable.',
      },
      reject: {
        recovered: -300,
        note: 'Customer reported a genuine dead accessory within window; platform enforced ₹300 penalty.',
      },
    },
    takeaway: 'Isolate whether the accessory or the main unit failed before writing off a high-value electronics return.',
  },
  {
    id: 'case-04',
    number: 4,
    product: 'lunch-box',
    customerName: 'Rohan · Delhi',
    claimTitle: 'Wrong colour — returning unused',
    customerMessage:
      'I wanted slate grey and received teal. Never used it, returning in the same sleeve.',
    orderDaysAgo: 5,
    tags: ['fraud'],
    crucialInspections: ['order-weight', 'box-seal'],
    parMinutes: 4,
    bestDecision: 'reject',
    findings: {
      'box-seal': {
        summary: 'Sleeve was slit underneath; inside sits a scratched, cheap plastic local dabba.',
        missedNote: 'Box & Seal Check catches a swapped generic plastic box hidden in your sleeve.',
      },
      'order-weight': {
        summary: 'Parcel weighs 310 g instead of 620 g — far too light for stainless steel.',
        missedNote: 'Order & Weight Match flags a 310 g mismatch immediately.',
      },
      'leak-test': {
        summary: 'Cheap plastic clip will not seal; water pours straight out.',
      },
      'thermal-test': {
        summary: 'Single-wall plastic with zero vacuum layer.',
      },
      'smell-swab': {
        summary: 'Stale turmeric and onion smell inside the swapped plastic container.',
      },
    },
    outcomes: {
      restock: {
        recovered: -150,
        note: 'Put a scratched plastic swap onto your shelf; next buyer got scammed and billed you.',
      },
      'open-box': {
        recovered: -120,
        note: 'Listed a swapped cheap plastic box as open-box TiffinKeep; immediate return loss.',
      },
      repair: {
        recovered: -90,
        note: 'Not even your brand — spent repair time on someone else’s plastic dabba.',
      },
      supplier: {
        recovered: -60,
        note: 'Supplier laughed at an unbranded plastic box and billed ₹60 return shipping.',
      },
      recycle: {
        recovered: 50,
        note: 'Refunded a fraudster ₹700 and got only a junk plastic box back.',
      },
      reject: {
        recovered: 700,
        note: 'Caught the swapped-item fraud with photo and weight proof; kept ₹700 payment.',
      },
    },
    takeaway: 'Never trust an "unused" claim on a slit sleeve — a 2-minute weight and box check stops swap fraud.',
  },
  {
    id: 'case-05',
    number: 5,
    product: 'tshirt',
    customerName: 'Siddharth · Mumbai',
    claimTitle: 'Top button popped off & loose hem thread',
    customerMessage:
      'Took it out of the bag and noticed the top wooden button fell off in transit plus a tiny loose loop at the bottom hem.',
    orderDaysAgo: 2,
    tags: ['hidden-fault'],
    crucialInspections: ['seam-stretch', 'underarm-collar'],
    parMinutes: 5,
    bestDecision: 'repair',
    findings: {
      'tag-packaging': {
        summary: 'Hangtag intact; spare wooden button is still sealed inside its inner pouch.',
      },
      'underarm-collar': {
        summary: 'Fresh cotton smell, zero deodorant, cologne, or stretching.',
        missedNote: 'Underarm & Collar Check confirms it was never worn before returning.',
      },
      'seam-stretch': {
        summary: 'Top button missing and 2 cm hem stitch loose; shoulders and main seams hold firm.',
        missedNote: 'Seam & Stitch Check confirms the garment only needs a ₹50 button and hem stitch.',
      },
      'uv-stain': {
        summary: 'Fabric is clean front and back with zero dye bleed.',
      },
      'order-invoice': {
        summary: 'Size M label matches order invoice.',
      },
    },
    outcomes: {
      restock: {
        recovered: -140,
        note: 'Shipped a shirt missing its top button as brand new; returned right away.',
      },
      'open-box': {
        recovered: -110,
        note: 'Open-box buyers expect wearable clothes without missing collar buttons.',
      },
      repair: {
        recovered: 440,
        note: 'Local tailor stitched the spare button and hem for ₹50; recovered ₹440.',
      },
      supplier: {
        recovered: -50,
        note: 'Supplier excludes loose buttons when a spare is included; charged ₹50 freight.',
      },
      recycle: {
        recovered: 30,
        note: 'Scrapped a clean ₹600 tee over a 5-minute ₹50 stitch job.',
      },
      reject: {
        recovered: -180,
        note: 'Customer did not break it and reported immediately; dispute loss ₹180.',
      },
    },
    takeaway: 'A missing button with an intact spare is a cheap tailor repair — never scrap or reject it.',
  },
  {
    id: 'case-06',
    number: 6,
    product: 'headphones',
    customerName: 'Aarav · Ahmedabad',
    claimTitle: 'Clamps tightly over my glasses',
    customerMessage:
      'Opened the box and wore them for two minutes to check fit with my spectacles. Too tight on the arms of my glasses, packed neatly back.',
    orderDaysAgo: 3,
    tags: ['honest'],
    crucialInspections: ['audio-mic', 'earcup-hygiene'],
    parMinutes: 6,
    bestDecision: 'open-box',
    findings: {
      'seal-weight': {
        summary: 'Outer paper tab is torn; USB-C and aux cords are coiled neatly.',
      },
      'serial-auth': {
        summary: 'Serial matches invoice; authentic SwarBeat unit.',
      },
      'audio-mic': {
        summary: 'L/R stereo sweep, ANC, mic, and aux wire all sound crisp with zero glitches.',
        missedNote: 'Audio, Bluetooth & Cable Test confirms there is no hidden driver or mic fault.',
      },
      'battery-port': {
        summary: 'Draws steady 1.0 A; USB-C port is firm.',
      },
      'earcup-hygiene': {
        summary: 'Earpads are spotless with zero hair, sweat, or oil; white moisture strip.',
        missedNote: 'Ear-Cup & Moisture Check verifies hygienic condition safe for open-box resale.',
      },
    },
    outcomes: {
      restock: {
        recovered: -250,
        note: 'Torn box seal sold as brand-new triggered a counterfeit/used buyer complaint.',
      },
      'open-box': {
        recovered: 1100,
        note: 'Verified spotless audio and hygiene; resold cleanly as open-box for ₹1,100.',
      },
      repair: {
        recovered: 950,
        note: 'Nothing was broken; paid ₹150 bench inspection for no reason.',
      },
      supplier: {
        recovered: -80,
        note: 'Working headphones returned to supplier came back rejected with ₹80 freight.',
      },
      recycle: {
        recovered: 120,
        note: 'Scrapped healthy ₹1,600 headphones for ₹120 parts.',
      },
      reject: {
        recovered: -300,
        note: 'Return was clean and within policy; platform reversed funds plus ₹300 penalty.',
      },
    },
    takeaway: 'Clean electronics with torn outer seals recover strong margin as verified Open-box.',
  },
  {
    id: 'case-07',
    number: 7,
    product: 'lunch-box',
    customerName: 'Karthik · Bengaluru',
    claimTitle: 'Lid leaked dal in my backpack',
    customerMessage:
      'Packed hot dal once and a little leaked out into my bag. I washed and dried it properly — looks new except the lid feels off.',
    orderDaysAgo: 4,
    tags: ['hidden-fault'],
    crucialInspections: ['leak-test', 'smell-swab'],
    parMinutes: 6,
    bestDecision: 'repair',
    findings: {
      'box-seal': {
        summary: 'Steel shell and latches look spotless with zero dents or scratches.',
      },
      'order-weight': {
        summary: 'Weight is 620 g; genuine TiffinKeep unit.',
      },
      'leak-test': {
        summary: 'Warm water seeps at the front-right latch — the silicone gasket has a 1 cm pinch split.',
        missedNote: 'Leak & Water Test uncovers the pinched silicone lid gasket.',
      },
      'thermal-test': {
        summary: 'Outer wall stays cool; vacuum chamber holds heat properly.',
      },
      'smell-swab': {
        summary: 'Washed spotless inside; zero lingering odour, stain, or heat warp.',
        missedNote: 'Smell & Residue Swab proves it is hygienic to refurbish once the gasket is swapped.',
      },
    },
    outcomes: {
      restock: {
        recovered: -150,
        note: 'Restocked with a split gasket; next buyer got dal all over their bag and returned it.',
      },
      'open-box': {
        recovered: -120,
        note: 'Open-box buyer got a leaking box and filed a defect return.',
      },
      repair: {
        recovered: 520,
        note: 'Swapped the ₹45 silicone lid ring, re-tested watertight, and recovered ₹520.',
      },
      supplier: {
        recovered: -60,
        note: 'Supplier only covers steel/vacuum defects, not ₹45 replaceable silicone rings.',
      },
      recycle: {
        recovered: 50,
        note: 'Scrapped a healthy vacuum lunch box that needed only a ₹45 ring.',
      },
      reject: {
        recovered: -200,
        note: 'Customer reported a genuine seal leak with zero misuse; dispute lost ₹200.',
      },
    },
    takeaway: 'A clean lunch box with a hidden seal leak is fixed cheaply with a ₹45 gasket swap.',
  },
  {
    id: 'case-08',
    number: 8,
    product: 'tshirt',
    customerName: 'Kabir · Gurugram',
    claimTitle: 'Size tight — tags still attached',
    customerMessage:
      'Tried it on quickly, too tight across the chest. Sending back untouched with the hangtag still on.',
    orderDaysAgo: 6,
    tags: ['fraud'],
    crucialInspections: ['tag-packaging', 'underarm-collar'],
    parMinutes: 4,
    bestDecision: 'reject',
    findings: {
      'tag-packaging': {
        summary: 'Hangtag was re-threaded using a thin metal safety pin instead of our factory barb.',
        missedNote: 'Tag & Packaging Check catches a re-pinned hangtag.',
      },
      'underarm-collar': {
        summary: 'Chalky white deodorant marks inside both underarms and heavy cologne smell.',
        missedNote: 'Underarm & Collar Check exposes deodorant and perfume from full evening wear.',
      },
      'seam-stretch': {
        summary: 'Seams are intact; slight stretch at lower chest.',
      },
      'uv-stain': {
        summary: 'Faint sweat halo along the back collar seam under bright light.',
      },
      'order-invoice': {
        summary: 'Original size L garment matches dispatch slip.',
      },
    },
    outcomes: {
      restock: {
        recovered: -140,
        note: 'Sent a deodorant-stained party shirt to the next buyer; immediate hygiene complaint.',
      },
      'open-box': {
        recovered: -110,
        note: 'Even open-box customers refuse smelly, worn clothes.',
      },
      repair: {
        recovered: -80,
        note: 'Laundry and re-pressing worn returns violates hygiene policy and eats ₹80.',
      },
      supplier: {
        recovered: -50,
        note: 'Factory laughed at a cologne-soaked tee and billed ₹50 freight.',
      },
      recycle: {
        recovered: 30,
        note: 'Refunded a wardrobing fraudster ₹600 and salvaged only ₹30 rag value.',
      },
      reject: {
        recovered: 600,
        note: 'Documented the safety-pinned tag and deodorant marks; rejected fraud and kept ₹600.',
      },
    },
    takeaway: 'Wardrobing hides behind neat folds and re-pinned tags — always flip apparel inside-out.',
  },
  {
    id: 'case-09',
    number: 9,
    product: 'headphones',
    customerName: 'Devika · Jaipur',
    claimTitle: 'Dead out of the box — will not charge',
    customerMessage:
      'Unboxed cleanly and plugged into my phone charger for an hour. No LED light, no power at all.',
    orderDaysAgo: 2,
    tags: ['hidden-fault'],
    crucialInspections: ['serial-auth', 'battery-port'],
    parMinutes: 7,
    bestDecision: 'supplier',
    findings: {
      'seal-weight': {
        summary: 'Box and both cables look neatly packed with no drops or scuffs.',
      },
      'serial-auth': {
        summary: 'Headband serial matches invoice; genuine SwarBeat factory unit.',
        missedNote: 'Serial & Authenticity Check verifies it is your real unit for warranty credit.',
      },
      'audio-mic': {
        summary: 'No power on wireless mode; faint passive audio via aux shows speakers are intact.',
      },
      'battery-port': {
        summary: 'USB-C pins are straight, yet meter reads 0.00 A — dead factory charging IC.',
        missedNote: 'Battery & Charging Check proves a dead internal charging IC.',
      },
      'earcup-hygiene': {
        summary: 'Unused pads; white moisture indicator confirms zero liquid damage.',
      },
    },
    outcomes: {
      restock: {
        recovered: -250,
        note: 'Restocked dead headphones; next buyer got a brick and filed an angry return.',
      },
      'open-box': {
        recovered: -200,
        note: 'Open-box buyer received a dead unit and returned it immediately.',
      },
      repair: {
        recovered: -150,
        note: 'Local repair cannot source proprietary ANC charging boards; spent ₹150 diagnostic loss.',
      },
      supplier: {
        recovered: 850,
        note: 'Submitted serial and dry moisture proof for full ₹850 supplier warranty credit.',
      },
      recycle: {
        recovered: 120,
        note: 'Scrapped a warranty-covered factory fault for ₹120 instead of ₹850 credit.',
      },
      reject: {
        recovered: -300,
        note: 'Unfairly rejected a genuine dead-on-arrival unit; lost ₹300 in dispute.',
      },
    },
    takeaway: 'When a genuine, dry electronics unit draws 0.00 A out of the box, claim supplier warranty.',
  },
  {
    id: 'case-10',
    number: 10,
    product: 'tshirt',
    customerName: 'Farhan · Lucknow',
    claimTitle: 'Wrong size — courier soaked bag in return transit',
    customerMessage:
      'Tried to return unworn size S for M. The courier tossed the parcel in a leaky tempo and black oil soaked right through the bag.',
    orderDaysAgo: 4,
    tags: ['honest'],
    crucialInspections: ['uv-stain', 'tag-packaging'],
    parMinutes: 5,
    bestDecision: 'recycle',
    findings: {
      'tag-packaging': {
        summary: 'Courier bag is torn at the corner with dark grease outside; factory hangtag intact inside.',
        missedNote: 'Tag & Packaging Check shows oil entered through a torn return courier pouch.',
      },
      'underarm-collar': {
        summary: 'Zero sweat or deodorant; smells only of mineral grease from the ripped mailer.',
      },
      'seam-stretch': {
        summary: 'Stitching is strong and unstretched.',
      },
      'uv-stain': {
        summary: 'Thick black axle grease soaked deep into the chest cotton — permanent stain.',
        missedNote: 'Bright-Light Stain Check confirms permanent transit grease that cannot be repaired.',
      },
      'order-invoice': {
        summary: 'Correct size S item returned within 4 days.',
      },
    },
    outcomes: {
      restock: {
        recovered: -140,
        note: 'Cannot ship an oil-soaked shirt as new; next buyer returned it instantly.',
      },
      'open-box': {
        recovered: -110,
        note: 'Nobody buys grease-ruined shirts open-box.',
      },
      repair: {
        recovered: -80,
        note: 'Heavy mineral oil ruined the combed cotton; chemical wash failed and cost ₹80.',
      },
      supplier: {
        recovered: -50,
        note: 'Supplier warranty excludes courier transit damage and billed ₹50 return freight.',
      },
      recycle: {
        recovered: 30,
        note: 'Protected an honest customer, accepted the loss, and salvaged ₹30 cotton rag.',
      },
      reject: {
        recovered: -180,
        note: 'Courier ruined the parcel after pickup; rejecting the buyer triggered a ₹180 dispute loss.',
      },
    },
    takeaway: 'When transit ruins an honest return beyond repair or supplier scope, accept it and salvage scrap.',
  },
  {
    id: 'case-11',
    number: 11,
    product: 'lunch-box',
    customerName: 'Meenakshi · Chennai',
    claimTitle: 'Rice turned cold in an hour — no leaks',
    customerMessage:
      'No spills at all, yet twenty minutes after packing hot rice the outside steel feels burning hot and lunch is cold by noon.',
    orderDaysAgo: 3,
    tags: ['hidden-fault'],
    crucialInspections: ['thermal-test', 'box-seal'],
    parMinutes: 7,
    bestDecision: 'supplier',
    findings: {
      'box-seal': {
        summary: 'Zero dents, zero microwave melt marks; clean genuine TiffinKeep unit.',
        missedNote: 'Box & Seal Check rules out drops or microwave misuse.',
      },
      'order-weight': {
        summary: 'Weight 620 g matches original stainless unit.',
      },
      'leak-test': {
        summary: 'Holds warm water upside-down for 30 s with zero drips.',
      },
      'thermal-test': {
        summary: 'Within 90 s of pouring hot water, the outer shell gets scalding hot — vacuum seal failed.',
        missedNote: 'Thermal Retention Check reveals the hidden factory vacuum-weld failure.',
      },
      'smell-swab': {
        summary: 'Clean interior with no scorch or stuck residue.',
      },
    },
    outcomes: {
      restock: {
        recovered: -150,
        note: 'It passed a glance and leak test, so the next buyer got cold rice and returned it.',
      },
      'open-box': {
        recovered: -120,
        note: 'Sold a box with failed insulation as open-box; immediate complaint.',
      },
      repair: {
        recovered: -90,
        note: 'Local workshops cannot re-vacuum double-wall steel; wasted ₹90 labour.',
      },
      supplier: {
        recovered: 360,
        note: 'Proved failed vacuum weld with zero dents; received ₹360 factory credit.',
      },
      recycle: {
        recovered: 50,
        note: 'Scrapped a factory defect for ₹50 instead of claiming ₹360 wholesale credit.',
      },
      reject: {
        recovered: -200,
        note: 'Buyer described a real vacuum failure; unfair rejection cost ₹200 dispute penalty.',
      },
    },
    takeaway: 'A leak-free lunch box can still have a dead vacuum wall — run thermal checks when heat loss is reported.',
  },
  {
    id: 'case-12',
    number: 12,
    product: 'headphones',
    customerName: 'Vikram · Surat',
    claimTitle: 'Buzzing sound — sending complete box back',
    customerMessage:
      'One earcup buzzes at medium volume. Returning everything neatly inside your original box.',
    orderDaysAgo: 5,
    tags: ['fraud'],
    crucialInspections: ['serial-auth', 'earcup-hygiene'],
    parMinutes: 5,
    bestDecision: 'reject',
    findings: {
      'seal-weight': {
        summary: 'Original SwarBeat box is intact; a flimsy unbranded USB wire sits under the tray.',
      },
      'serial-auth': {
        summary: 'Serial is missing from your dispatch batch and the logo is a crooked glued sticker — fake pair.',
        missedNote: 'Serial & Authenticity Check exposes a counterfeit knockoff swapped into your box.',
      },
      'audio-mic': {
        summary: 'Tinny mono speaker buzzes loudly and the ANC button is a dummy switch.',
      },
      'battery-port': {
        summary: 'Cheap 0.2 A draw inside a loose port shroud.',
      },
      'earcup-hygiene': {
        summary: 'Noticeable earwax and peeling fake vinyl pads despite "just unboxed" claim.',
        missedNote: 'Ear-Cup & Moisture Check spots heavy wear on the swapped knockoff pads.',
      },
    },
    outcomes: {
      restock: {
        recovered: -250,
        note: 'Put a counterfeit knockoff back into new inventory; buyer flagged your store for fakes.',
      },
      'open-box': {
        recovered: -200,
        note: 'Sold a fake used pair as SwarBeat open-box; heavy platform penalty.',
      },
      repair: {
        recovered: -150,
        note: 'Tried fixing a glued counterfeit pair; wasted ₹150 bench time.',
      },
      supplier: {
        recovered: -80,
        note: 'Supplier confirmed it is a market knockoff, rejected claim, and billed ₹80 freight.',
      },
      recycle: {
        recovered: 120,
        note: 'Refunded ₹1,600 for a fake swap and recovered only ₹120 scrap.',
      },
      reject: {
        recovered: 1600,
        note: 'Serial mismatch and logo photos proved counterfeit swap fraud; kept ₹1,600 payment.',
      },
    },
    takeaway: 'Check serial numbers on electronics returns — lookalike fakes in genuine boxes fool quick visual checks.',
  },
];
