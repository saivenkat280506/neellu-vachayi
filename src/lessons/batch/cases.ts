/**
 * BatchCall scenarios and invented example factory economics.
 *
 * Pure data only — zero DOM or three.js imports so rules and tests run in Node.
 * All rupee figures, batch sizes, defect rates, and rules are invented examples.
 */

export type ProductKind = 'lunch-box' | 'tshirt' | 'headphones';

export type DecisionId =
  | 'stop-batch'
  | 'fix-in-production'
  | 'ship-discount'
  | 'ship-as-is'
  | 'recall';

export interface DecisionOption {
  id: DecisionId;
  label: string;
  buttonHint: string;
  ruleSummary: string;
}

export interface CheckOption {
  id: string;
  label: string;
  hint: string;
  days: number;
}

export interface CheckFinding {
  summary: string;
  missedNote?: string;
}

export interface WeekSnapshot {
  week: 1 | 2 | 3 | 4;
  cash: number;
  trust: number;
  returns: number;
  note: string;
}

export interface DecisionOutcome {
  extraDays: number;
  weeks: readonly [WeekSnapshot, WeekSnapshot, WeekSnapshot, WeekSnapshot];
  summaryNote: string;
}

export interface BatchScenario {
  id: string;
  number: number;
  product: ProductKind;
  productName: string;
  batchSize: number;
  unitPrice: number;
  complaintTitle: string;
  complaintsText: string;
  initialTestData: string;
  checks: readonly CheckOption[];
  crucialChecks: readonly string[];
  parDays: number;
  bestDecision: DecisionId;
  findings: Record<string, CheckFinding>;
  outcomes: Record<DecisionId, DecisionOutcome>;
  takeaway: string;
}

export const DECISIONS: readonly DecisionOption[] = [
  {
    id: 'stop-batch',
    label: 'Stop the batch',
    buttonHint: 'Pay cancellation fee',
    ruleSummary: 'Halt an unfixable faulty run (pay line fee, protect cash and trust).',
  },
  {
    id: 'fix-in-production',
    label: 'Fix in production',
    buttonHint: 'Pay rework + delay',
    ruleSummary: 'Fix a real, repairable factory fault on the line before dispatch.',
  },
  {
    id: 'ship-discount',
    label: 'Ship with discount',
    buttonHint: 'Disclose minor flaw',
    ruleSummary: 'Disclose a harmless cosmetic quirk honestly and sell at a markdown.',
  },
  {
    id: 'ship-as-is',
    label: 'Ship as is',
    buttonHint: 'No fee, no delay',
    ruleSummary: 'Use when checks prove no real batch defect or a harmless non-issue.',
  },
  {
    id: 'recall',
    label: 'Recall & replace',
    buttonHint: 'Pull shipped units',
    ruleSummary: 'Pull already-shipped hazardous/breaking units and halt the run.',
  },
];

export const SCENARIOS: readonly BatchScenario[] = [
  {
    id: 'case-01',
    number: 1,
    product: 'lunch-box',
    productName: 'TiffinKeep Insulated Lunch Box',
    batchSize: 300,
    unitPrice: 700,
    complaintTitle: 'Customers report lunch box lid leaks',
    complaintsText:
      '7 buyers from last week’s pilot batch messaged that dal seeped out of the right latch during commute. 300 new units are being assembled today.',
    initialTestData: 'Factory floor report: 240 lids moulded, final assembly starts tomorrow.',
    crucialChecks: ['gasket-jig', 'line-sample'],
    parDays: 3,
    bestDecision: 'fix-in-production',
    checks: [
      {
        id: 'gasket-jig',
        label: 'Gasket & Mould Tolerance Check',
        hint: 'Measure lid groove depth and silicone ring compression.',
        days: 1,
      },
      {
        id: 'line-sample',
        label: '20-Unit Hot Water Tilt Test',
        hint: 'Pull 20 lids off the line, fill with hot water, and invert.',
        days: 2,
      },
      {
        id: 'supplier-log',
        label: 'Silicone Supplier Lot Audit',
        hint: 'Check silicone shore hardness certificate from vendor.',
        days: 2,
      },
    ],
    findings: {
      'gasket-jig': {
        summary: 'Mould cavity #2 has a 0.4 mm flash ridge pinching the silicone gasket.',
        missedNote: 'Gasket & Mould Tolerance Check pinpoints the exact 0.4 mm mould ridge.',
      },
      'line-sample': {
        summary: '8 of 20 hot-water test lids dripped — systemic batch leak, easily fixed by trimming die.',
        missedNote: '20-Unit Hot Water Tilt Test proves the leak is widespread on this batch.',
      },
      'supplier-log': {
        summary: 'Silicone vendor hardness is normal (50 Shore A); rubber is fine.',
      },
    },
    outcomes: {
      'fix-in-production': {
        extraDays: 4,
        summaryNote: 'Paid ₹18,000 die polish + 4-day delay; all 300 units shipped leak-free.',
        weeks: [
          { week: 1, cash: -18000, trust: 0, returns: 0, note: 'Line paused for die polish; zero faulty dispatches.' },
          { week: 2, cash: 85000, trust: 2, returns: 1, note: 'Clean batch ships; normal 1 unrelated return.' },
          { week: 3, cash: 72000, trust: 2, returns: 1, note: 'Repeat orders pick up on strong seal reviews.' },
          { week: 4, cash: 49000, trust: 1, returns: 0, note: 'Batch sold through cleanly.' },
        ],
      },
      'stop-batch': {
        extraDays: 2,
        summaryNote: 'Paid ₹28,000 cancellation fee and lost ₹2,10,000 in sales over a fixable ₹18,000 mould ridge.',
        weeks: [
          { week: 1, cash: -28000, trust: 0, returns: 0, note: 'Cancelled entire 300-unit run.' },
          { week: 2, cash: 0, trust: -1, returns: 0, note: 'Out of stock while competitors sell.' },
          { week: 3, cash: 0, trust: -1, returns: 0, note: 'Still waiting on fresh production slot.' },
          { week: 4, cash: 0, trust: 0, returns: 0, note: 'Missed the entire month’s sales.' },
        ],
      },
      'ship-discount': {
        extraDays: 0,
        summaryNote: 'Customers still expect a lunch box not to spill dal; discount buyers returned leaking boxes anyway.',
        weeks: [
          { week: 1, cash: 45000, trust: -2, returns: 14, note: 'Discounted stock ships; leaks trigger immediate complaints.' },
          { week: 2, cash: -12000, trust: -4, returns: 32, note: 'Flood of return pickups and bag-damage messages.' },
          { week: 3, cash: -18000, trust: -3, returns: 28, note: 'Listing rating drops; ad spend wasted.' },
          { week: 4, cash: -6000, trust: -2, returns: 12, note: 'Heavy refund backlog.' },
        ],
      },
      'ship-as-is': {
        extraDays: 0,
        summaryNote: 'Shipped 300 leaking boxes at full price; massive returns and trust collapse wiped out cash.',
        weeks: [
          { week: 1, cash: 90000, trust: -3, returns: 18, note: 'Full-price orders ship fast.' },
          { week: 2, cash: -28000, trust: -6, returns: 52, note: 'Leaks hit commuters; wave of 1-star reviews.' },
          { week: 3, cash: -35000, trust: -5, returns: 48, note: 'Reverse shipping and refunds eat cash.' },
          { week: 4, cash: -22000, trust: -3, returns: 24, note: 'Slow recovery after delisting.' },
        ],
      },
      recall: {
        extraDays: 6,
        summaryNote: 'Overkill: only 7 pilot units leaked and the new batch had not shipped yet; ₹42,000 recall logistics wasted.',
        weeks: [
          { week: 1, cash: -42000, trust: 1, returns: 12, note: 'Unneeded broad recall on small pilot.' },
          { week: 2, cash: 25000, trust: 1, returns: 1, note: 'Late restart after heavy logistics spend.' },
          { week: 3, cash: 60000, trust: 1, returns: 1, note: 'Clean stock sells.' },
          { week: 4, cash: 55000, trust: 0, returns: 0, note: 'Profitable but much lower net cash than fixing on line.' },
        ],
      },
    },
    takeaway: 'When a real defect is caught before dispatch and has a cheap line fix, fix in production.',
  },
  {
    id: 'case-02',
    number: 2,
    product: 'tshirt',
    productName: 'Kaveri Combed Cotton Tee',
    batchSize: 400,
    unitPrice: 600,
    complaintTitle: 'Customers report dark indigo dye runs in wash',
    complaintsText:
      '9 buyers shared photos of blue dye staining white undergarments and washing-machine loads. 400 tees from the same dye vat are stitched and packed.',
    initialTestData: 'Dye house note: All 400 tees already cut, dyed, and stitched.',
    crucialChecks: ['wash-fastness', 'vat-record'],
    parDays: 3,
    bestDecision: 'stop-batch',
    checks: [
      {
        id: 'wash-fastness',
        label: '40°C Soak & Rub Fastness Test',
        hint: 'Soak 3 shirts from the packed lot in warm soapy water.',
        days: 2,
      },
      {
        id: 'vat-record',
        label: 'Dye Vat & Fixer Chemical Log',
        hint: 'Inspect dye house batch sheet for colour-fixer bath.',
        days: 1,
      },
      {
        id: 'stitch-audit',
        label: 'Collar & Seam Pull Check',
        hint: 'Check stitching strength on 10 packed tees.',
        days: 1,
      },
    ],
    findings: {
      'wash-fastness': {
        summary: 'Water turns deep ink-blue in 3 minutes; wet rub stains white cloth heavily.',
        missedNote: '40°C Soak & Rub Fastness Test proves severe, unfixable dye bleed.',
      },
      'vat-record': {
        summary: 'Shift skipped the cationic colour-fixer bath; once stitched, re-washing shrinks tees unevenly.',
        missedNote: 'Dye Vat & Fixer Chemical Log shows the batch cannot be rescued on the line.',
      },
      'stitch-audit': {
        summary: 'Seams and buttons are strong; only the dye chemistry failed.',
      },
    },
    outcomes: {
      'stop-batch': {
        extraDays: 2,
        summaryNote: 'Paid ₹14,000 batch stop fee; avoided shipping 400 stain-causing tees and protected brand trust.',
        weeks: [
          { week: 1, cash: -14000, trust: 1, returns: 0, note: 'Stopped faulty indigo batch; refunded 9 early buyers.' },
          { week: 2, cash: -4000, trust: 0, returns: 0, note: 'Replaced dye house slot for next clean run.' },
          { week: 3, cash: 42000, trust: 1, returns: 0, note: 'Fresh properly fixed run starts selling.' },
          { week: 4, cash: 56000, trust: 1, returns: 1, note: 'Healthy repeat orders.' },
        ],
      },
      'fix-in-production': {
        extraDays: 6,
        summaryNote: 'Re-washing 400 stitched tees shrunk sizes unpredictably and cost ₹36,000, still causing sizing returns.',
        weeks: [
          { week: 1, cash: -36000, trust: 0, returns: 0, note: 'Attempted post-stitch chemical wash.' },
          { week: 2, cash: 48000, trust: -2, returns: 18, note: 'Shrunk M tees fit like S; sizing returns spike.' },
          { week: 3, cash: 12000, trust: -3, returns: 26, note: 'More fit complaints and partial refunds.' },
          { week: 4, cash: 8000, trust: -1, returns: 10, note: 'Margin wiped out.' },
        ],
      },
      'ship-discount': {
        extraDays: 0,
        summaryNote: 'Dye bleed ruins other clothes in a customer’s wash — a ₹150 discount does not stop angry returns.',
        weeks: [
          { week: 1, cash: 44000, trust: -3, returns: 15, note: 'Buyers wash tees and ruin laundry.' },
          { week: 2, cash: -15000, trust: -5, returns: 38, note: 'Angry reviews over stained clothes.' },
          { week: 3, cash: -14000, trust: -4, returns: 25, note: 'Heavy return handling loss.' },
          { week: 4, cash: -5000, trust: -2, returns: 10, note: 'Trust remains damaged.' },
        ],
      },
      'ship-as-is': {
        extraDays: 0,
        summaryNote: 'Shipped 400 bleeding tees at full price; ruined laundry triggered huge returns and store penalties.',
        weeks: [
          { week: 1, cash: 76000, trust: -4, returns: 24, note: 'Initial orders deliver fast.' },
          { week: 2, cash: -32000, trust: -7, returns: 68, note: 'Mass wash complaints and chargebacks.' },
          { week: 3, cash: -34000, trust: -5, returns: 52, note: 'Account health warning from marketplace.' },
          { week: 4, cash: -18000, trust: -3, returns: 22, note: 'Deep net cash and trust loss.' },
        ],
      },
      recall: {
        extraDays: 4,
        summaryNote: 'Most of the 400 tees had not shipped yet; running a full logistics recall spent ₹34,000 extra.',
        weeks: [
          { week: 1, cash: -34000, trust: 1, returns: 9, note: 'Paid full recall setup for 9 pilot units.' },
          { week: 2, cash: -4000, trust: 0, returns: 0, note: 'Waiting on replacement dye lot.' },
          { week: 3, cash: 40000, trust: 1, returns: 0, note: 'Clean stock ships.' },
          { week: 4, cash: 52000, trust: 0, returns: 1, note: 'Recovered later, but costlier than stopping.' },
        ],
      },
    },
    takeaway: 'When a batch has an unfixable functional flaw before dispatch, pay the stop fee rather than shipping trouble.',
  },
  {
    id: 'case-03',
    number: 3,
    product: 'headphones',
    productName: 'SwarBeat ANC Headphones',
    batchSize: 250,
    unitPrice: 1600,
    complaintTitle: 'Headphone hinges crack and expose sharp spring',
    complaintsText:
      '14 buyers from the first 120 dispatched units report the folding hinge snapping mid-wear, exposing a sharp steel spring near the ear. 130 more units are still on the packing table.',
    initialTestData: 'Warehouse log: 120 units already delivered to buyers; 130 awaiting pickup.',
    crucialChecks: ['hinge-fatigue', 'resin-spec'],
    parDays: 3,
    bestDecision: 'recall',
    checks: [
      {
        id: 'hinge-fatigue',
        label: '100-Fold Hinge Stress Test',
        hint: 'Fold 10 units from the packing table 100 times.',
        days: 2,
      },
      {
        id: 'resin-spec',
        label: 'Plastic Resin & Spring Safety Check',
        hint: 'Inspect broken hinge grain and exposed metal edge.',
        days: 1,
      },
      {
        id: 'bluetooth-burnin',
        label: '4-Hour Bluetooth Burn-In',
        hint: 'Test wireless pairing stability on 10 units.',
        days: 2,
      },
    ],
    findings: {
      'hinge-fatigue': {
        summary: '6 of 10 headphones snapped cleanly at the fold before 60 cycles.',
        missedNote: '100-Fold Hinge Stress Test proves imminent breakage on all units.',
      },
      'resin-spec': {
        summary: 'Factory mixed brittle recycled ABS; snapped hinge exposes a sharp spring edge (safety risk).',
        missedNote: 'Plastic Resin & Spring Safety Check uncovers an injury risk on units already with buyers.',
      },
      'bluetooth-burnin': {
        summary: 'Audio electronics and Bluetooth pairing are completely stable.',
      },
    },
    outcomes: {
      recall: {
        extraDays: 5,
        summaryNote: 'Recalled the 120 shipped units, halted the remaining 130, and prevented safety incidents and platform ban.',
        weeks: [
          { week: 1, cash: -58000, trust: 2, returns: 85, note: 'Proactive recall notice + courier pickup; buyers praise honesty.' },
          { week: 2, cash: -18000, trust: 2, returns: 25, note: 'Remaining units pulled; tooling switched to virgin ABS.' },
          { week: 3, cash: 64000, trust: 1, returns: 1, note: 'Safe reinforced batch ships to loyal buyers.' },
          { week: 4, cash: 78000, trust: 1, returns: 1, note: 'Brand survives with higher repeat trust.' },
        ],
      },
      'stop-batch': {
        extraDays: 2,
        summaryNote: 'Stopped the 130 unshipped units, but left 120 hazardous units in buyers’ hands — safety complaints erupted in Week 2.',
        weeks: [
          { week: 1, cash: -24000, trust: -1, returns: 10, note: 'Halted warehouse stock; ignored already-delivered buyers.' },
          { week: 2, cash: -35000, trust: -6, returns: 42, note: 'More hinges snap; scratch/injury photos go viral.' },
          { week: 3, cash: -30000, trust: -5, returns: 34, note: 'Marketplace suspends listing pending safety audit.' },
          { week: 4, cash: -12000, trust: -2, returns: 12, note: 'Heavy trust and compliance cost.' },
        ],
      },
      'fix-in-production': {
        extraDays: 6,
        summaryNote: 'Gluing/sleeving brittle hinges on 130 units failed and ignored the 120 hazardous units already delivered.',
        weeks: [
          { week: 1, cash: -28000, trust: -2, returns: 18, note: 'Attempted patch on warehouse stock.' },
          { week: 2, cash: -24000, trust: -6, returns: 46, note: 'Delivered units keep snapping; patched ones crack too.' },
          { week: 3, cash: -26000, trust: -5, returns: 38, note: 'Platform penalties and refund wave.' },
          { week: 4, cash: -10000, trust: -2, returns: 14, note: 'Severe loss.' },
        ],
      },
      'ship-discount': {
        extraDays: 0,
        summaryNote: 'Discounting a product with an exposed sharp spring is unsafe and triggers immediate disputes.',
        weeks: [
          { week: 1, cash: 22000, trust: -4, returns: 25, note: 'Discounted remaining stock ships.' },
          { week: 2, cash: -48000, trust: -8, returns: 70, note: 'Snapped hinges across both batches.' },
          { week: 3, cash: -36000, trust: -5, returns: 44, note: 'Store suspended for safety complaints.' },
          { week: 4, cash: -16000, trust: -3, returns: 15, note: 'Severe brand damage.' },
        ],
      },
      'ship-as-is': {
        extraDays: 0,
        summaryNote: 'Ignored a physical safety failure; mass breakages wiped out cash and trust.',
        weeks: [
          { week: 1, cash: 65000, trust: -5, returns: 30, note: 'Remaining 130 units ship out.' },
          { week: 2, cash: -65000, trust: -9, returns: 95, note: 'Both batches fail in customers’ hands.' },
          { week: 3, cash: -55000, trust: -6, returns: 65, note: 'Listing banned and chargebacks.' },
          { week: 4, cash: -25000, trust: -3, returns: 20, note: 'Catastrophic loss.' },
        ],
      },
    },
    takeaway: 'When a structural or safety fault has already reached customers, recall early before injuries and bans compound.',
  },
  {
    id: 'case-04',
    number: 4,
    product: 'lunch-box',
    productName: 'TiffinKeep Insulated Lunch Box',
    batchSize: 200,
    unitPrice: 700,
    complaintTitle: 'Buyers say "lid feels stiff to pop open"',
    complaintsText:
      '5 first-time buyers wrote "lid latch takes real thumb pressure to open — is it jammed?" 200 units with the same upgraded leak-proof gasket are ready to ship.',
    initialTestData: 'Spec change note: Upgraded 20% thicker food-grade silicone ring this month.',
    crucialChecks: ['latch-cycle', 'repeat-reviews'],
    parDays: 2,
    bestDecision: 'ship-as-is',
    checks: [
      {
        id: 'latch-cycle',
        label: '50-Cycle Open/Close & Leak Test',
        hint: 'Test latch force, wear, and seal across 10 units.',
        days: 1,
      },
      {
        id: 'repeat-reviews',
        label: 'Buyer Follow-Up & Return Rate Check',
        hint: 'Check whether any of the 5 buyers had breakage or leaks.',
        days: 1,
      },
      {
        id: 'thermal-probe',
        label: '4-Hour Heat Retention Check',
        hint: 'Measure temperature drop in hot-water test.',
        days: 2,
      },
    ],
    findings: {
      'latch-cycle': {
        summary: 'Zero broken latches in 500 total cycles; firm thumb snap is the intended leak-proof seal.',
        missedNote: '50-Cycle Open/Close & Leak Test proves the stiffness is normal seal compression, not a defect.',
      },
      'repeat-reviews': {
        summary: 'Zero leaks or breaks; 4 of 5 buyers rated 5★ once told to press both side tabs evenly.',
        missedNote: 'Buyer Follow-Up Check confirms the complaint is not a real defect.',
      },
      'thermal-probe': {
        summary: 'Vacuum retention beats spec by 18 minutes.',
      },
    },
    outcomes: {
      'ship-as-is': {
        extraDays: 0,
        summaryNote: 'Complaint was not a real defect; shipped on time with a simple 1-line latch card and zero extra cost.',
        weeks: [
          { week: 1, cash: 54000, trust: 1, returns: 1, note: 'Batch ships on schedule.' },
          { week: 2, cash: 46000, trust: 2, returns: 1, note: 'Buyers praise zero-leak tight seal.' },
          { week: 3, cash: 28000, trust: 1, returns: 0, note: 'Steady 4.8★ rating.' },
          { week: 4, cash: 12000, trust: 1, returns: 0, note: 'Full batch sold at full margin.' },
        ],
      },
      'ship-discount': {
        extraDays: 0,
        summaryNote: 'Discounted a completely defect-free batch by ₹150/unit, throwing away ₹30,000 margin.',
        weeks: [
          { week: 1, cash: 36000, trust: 0, returns: 1, note: 'Sold healthy stock at unnecessary markdown.' },
          { week: 2, cash: 32000, trust: 0, returns: 1, note: 'Lower margin per box.' },
          { week: 3, cash: 20000, trust: 0, returns: 0, note: 'Stock clears below target profit.' },
          { week: 4, cash: 8000, trust: 0, returns: 0, note: 'Left ₹44,000 on the table.' },
        ],
      },
      'fix-in-production': {
        extraDays: 4,
        summaryNote: 'Spent ₹15,000 loosening latches and delayed 4 days — loosened seals actually leaked slightly!',
        weeks: [
          { week: 1, cash: -15000, trust: 0, returns: 0, note: 'Paid for unneeded latch shave + delay.' },
          { week: 2, cash: 34000, trust: -1, returns: 5, note: 'Loosened lid leaks for a few buyers.' },
          { week: 3, cash: 26000, trust: -1, returns: 4, note: 'Higher returns than original design.' },
          { week: 4, cash: 10000, trust: 0, returns: 2, note: 'Costly overreaction.' },
        ],
      },
      'stop-batch': {
        extraDays: 2,
        summaryNote: 'Halted 200 healthy boxes for a ₹20,000 fee over a non-defect.',
        weeks: [
          { week: 1, cash: -20000, trust: 0, returns: 0, note: 'Paid stop fee on healthy inventory.' },
          { week: 2, cash: 0, trust: -1, returns: 0, note: 'Out of stock for 2 weeks.' },
          { week: 3, cash: 0, trust: 0, returns: 0, note: 'Lost sales momentum.' },
          { week: 4, cash: 0, trust: 0, returns: 0, note: 'Missed full batch profit.' },
        ],
      },
      recall: {
        extraDays: 5,
        summaryNote: 'Recalled working leak-proof lunch boxes; confused happy buyers and burned ₹35,000.',
        weeks: [
          { week: 1, cash: -35000, trust: -1, returns: 15, note: 'Recalled non-defective units.' },
          { week: 2, cash: 20000, trust: 0, returns: 2, note: 'Resumed late with heavy logistics loss.' },
          { week: 3, cash: 24000, trust: 0, returns: 1, note: 'Slow recovery.' },
          { week: 4, cash: 10000, trust: 0, returns: 0, note: 'Deeply reduced net cash.' },
        ],
      },
    },
    takeaway: 'Verify whether a complaint is a real defect before paying to fix or stop a working design.',
  },
  {
    id: 'case-05',
    number: 5,
    product: 'tshirt',
    productName: 'Kaveri Combed Cotton Tee',
    batchSize: 300,
    unitPrice: 600,
    complaintTitle: 'Chest emblem sits 4 mm off-centre',
    complaintsText:
      '3 buyers noticed the small printed chest emblem is shifted slightly left. 300 finished tees from the same print jig are folded in boxes.',
    initialTestData: 'Print shop note: Screen print cured properly; all 300 tees have identical 4 mm shift.',
    crucialChecks: ['fabric-print', 'cost-compare'],
    parDays: 2,
    bestDecision: 'ship-discount',
    checks: [
      {
        id: 'fabric-print',
        label: 'Wash & Fabric Quality Check',
        hint: 'Test print wash fastness and inspect cotton/stitching.',
        days: 1,
      },
      {
        id: 'cost-compare',
        label: 'Reprint vs Markdown Quote',
        hint: 'Check whether print can be stripped and estimate demand at ₹480.',
        days: 1,
      },
      {
        id: 'size-measure',
        label: 'Chest & Length Sizing Audit',
        hint: 'Measure 10 tees against size chart.',
        days: 1,
      },
    ],
    findings: {
      'fabric-print': {
        summary: 'Cotton, seams, and ink cure are 100% solid — purely a 4 mm cosmetic print offset.',
        missedNote: 'Wash & Fabric Quality Check proves the tee is structurally sound.',
      },
      'cost-compare': {
        summary: 'Ink cannot be stripped; selling as disclosed "Studio Seconds" at ₹480 clears all 300 cleanly.',
        missedNote: 'Reprint vs Markdown Quote shows disclosure + ₹120 discount recovers far more than scrapping.',
      },
      'size-measure': {
        summary: 'All 10 tees match size specs within 3 mm.',
      },
    },
    outcomes: {
      'ship-discount': {
        extraDays: 1,
        summaryNote: 'Disclosed the 4 mm offset honestly at ₹480; cleared all 300 tees with grateful bargain buyers.',
        weeks: [
          { week: 1, cash: 48000, trust: 2, returns: 1, note: 'Clear photo + ₹120 discount sells fast.' },
          { week: 2, cash: 46000, trust: 1, returns: 1, note: 'Buyers appreciate upfront honesty.' },
          { week: 3, cash: 32000, trust: 1, returns: 0, note: 'Batch almost cleared.' },
          { week: 4, cash: 18000, trust: 0, returns: 0, note: 'Strong cash recovery, zero trust hit.' },
        ],
      },
      'ship-as-is': {
        extraDays: 0,
        summaryNote: 'Sold off-centre prints as full-price first-grade stock; picky buyers returned them for misrepresentation.',
        weeks: [
          { week: 1, cash: 55000, trust: -2, returns: 12, note: 'Full-price orders ship.' },
          { week: 2, cash: -8000, trust: -3, returns: 28, note: '"Crooked print" photo reviews appear.' },
          { week: 3, cash: -6000, trust: -2, returns: 18, note: 'Returns eat into profit.' },
          { week: 4, cash: 4000, trust: -1, returns: 6, note: 'Much worse than honest markdown.' },
        ],
      },
      'stop-batch': {
        extraDays: 2,
        summaryNote: 'Paid ₹15,000 stop fee and threw away 300 wearable cotton tees over a 4 mm cosmetic shift.',
        weeks: [
          { week: 1, cash: -15000, trust: 0, returns: 0, note: 'Scrapped wearable batch.' },
          { week: 2, cash: 0, trust: 0, returns: 0, note: 'Zero revenue while re-ordering.' },
          { week: 3, cash: 0, trust: 0, returns: 0, note: 'Lost 3 weeks of sales.' },
          { week: 4, cash: 0, trust: 0, returns: 0, note: 'Huge opportunity cost.' },
        ],
      },
      'fix-in-production': {
        extraDays: 5,
        summaryNote: 'Cannot strip cured plastisol ink cleanly; solvent left ghost marks on 300 tees and cost ₹24,000.',
        weeks: [
          { week: 1, cash: -24000, trust: 0, returns: 0, note: 'Solvent stripping ruined fabric finish.' },
          { week: 2, cash: 14000, trust: -3, returns: 14, note: 'Faded patch triggers returns.' },
          { week: 3, cash: 6000, trust: -2, returns: 10, note: 'Poor reviews.' },
          { week: 4, cash: 2000, trust: -1, returns: 4, note: 'Net loss vs discount.' },
        ],
      },
      recall: {
        extraDays: 4,
        summaryNote: 'Recalled wearable tees over a tiny 4 mm print shift, wasting ₹32,000 in courier fees.',
        weeks: [
          { week: 1, cash: -32000, trust: 0, returns: 12, note: 'Paid unnecessary recall pickup.' },
          { week: 2, cash: 22000, trust: 0, returns: 1, note: 'Late discount clearance.' },
          { week: 3, cash: 26000, trust: 0, returns: 0, note: 'Lower net cash.' },
          { week: 4, cash: 12000, trust: 0, returns: 0, note: 'Much less cash than direct discount.' },
        ],
      },
    },
    takeaway: 'Cosmetic flaws on otherwise sound stock recover strong cash when disclosed honestly at a discount.',
  },
  {
    id: 'case-06',
    number: 6,
    product: 'headphones',
    productName: 'SwarBeat ANC Headphones',
    batchSize: 180,
    unitPrice: 1600,
    complaintTitle: '1 buyer reports static in right earcup',
    complaintsText:
      'One customer returned an older unit with static in the right speaker. A fresh 180-unit batch is packed and ready for dispatch today.',
    initialTestData: 'QC note: Returned unit is from last month’s batch #11; today’s lot is batch #14.',
    crucialChecks: ['batch-sweep', 'returned-unit'],
    parDays: 2,
    bestDecision: 'ship-as-is',
    checks: [
      {
        id: 'batch-sweep',
        label: '30-Unit Batch #14 Audio Sweep',
        hint: 'Test L/R drivers and solder joints across 30 new units.',
        days: 1,
      },
      {
        id: 'returned-unit',
        label: 'Teardown of the 1 Returned Unit',
        hint: 'Inspect why that single customer’s unit had static.',
        days: 1,
      },
      {
        id: 'box-drop',
        label: 'Carton Drop Test',
        hint: 'Drop-test 3 packed cartons from waist height.',
        days: 1,
      },
    ],
    findings: {
      'batch-sweep': {
        summary: 'All 30 units in batch #14 pass 20 Hz–20 kHz sweep with zero static.',
        missedNote: '30-Unit Batch #14 Audio Sweep proves the new batch is completely clean.',
      },
      'returned-unit': {
        summary: 'Isolated water droplet corrosion inside that 1 buyer’s earcup — unrelated to factory lot.',
        missedNote: 'Teardown of the 1 Returned Unit confirms an isolated user spill, not a batch defect.',
      },
      'box-drop': {
        summary: 'Foam inserts absorb impact cleanly.',
      },
    },
    outcomes: {
      'ship-as-is': {
        extraDays: 0,
        summaryNote: 'Confirmed batch #14 is clean; shipped on time with zero delay and full margin.',
        weeks: [
          { week: 1, cash: 95000, trust: 1, returns: 1, note: 'Batch #14 dispatches immediately.' },
          { week: 2, cash: 82000, trust: 1, returns: 1, note: 'Normal 1% return rate.' },
          { week: 3, cash: 64000, trust: 1, returns: 1, note: 'Clean reviews.' },
          { week: 4, cash: 47000, trust: 1, returns: 0, note: 'Full batch sold cleanly.' },
        ],
      },
      'ship-discount': {
        extraDays: 0,
        summaryNote: 'Discounted a spotless ₹1,600 batch by ₹350/unit over one unrelated customer spill.',
        weeks: [
          { week: 1, cash: 70000, trust: 0, returns: 1, note: 'Lost ₹63,000 in needless markdowns.' },
          { week: 2, cash: 62000, trust: 0, returns: 1, note: 'Reduced margin.' },
          { week: 3, cash: 48000, trust: 0, returns: 1, note: 'Slower cash build.' },
          { week: 4, cash: 35000, trust: 0, returns: 0, note: 'Unnecessary margin loss.' },
        ],
      },
      'fix-in-production': {
        extraDays: 5,
        summaryNote: 'Unboxed and re-soldered 180 healthy headphones for ₹25,000, risking real assembly damage.',
        weeks: [
          { week: 1, cash: -25000, trust: 0, returns: 0, note: 'Unneeded rework + 5-day delay.' },
          { week: 2, cash: 70000, trust: 0, returns: 3, note: 'Re-opened clips caused 2 extra returns.' },
          { week: 3, cash: 68000, trust: 0, returns: 2, note: 'Delayed revenue.' },
          { week: 4, cash: 45000, trust: 0, returns: 1, note: 'Wasted ₹25,000.' },
        ],
      },
      'stop-batch': {
        extraDays: 2,
        summaryNote: 'Halted 180 healthy headphones for a ₹30,000 fee over a single customer’s water spill.',
        weeks: [
          { week: 1, cash: -30000, trust: 0, returns: 0, note: 'Stopped a clean batch.' },
          { week: 2, cash: 0, trust: -1, returns: 0, note: 'Stockout loses festive sales.' },
          { week: 3, cash: 0, trust: 0, returns: 0, note: 'Zero cash flow.' },
          { week: 4, cash: 0, trust: 0, returns: 0, note: 'Missed entire month.' },
        ],
      },
      recall: {
        extraDays: 5,
        summaryNote: 'Recalled an older healthy batch over 1 water-damaged unit; burned ₹60,000 in logistics.',
        weeks: [
          { week: 1, cash: -60000, trust: -1, returns: 28, note: 'Panicked recall alarmed buyers.' },
          { week: 2, cash: 45000, trust: 0, returns: 2, note: 'Slow restart.' },
          { week: 3, cash: 60000, trust: 0, returns: 1, note: 'Recovered partial sales.' },
          { week: 4, cash: 42000, trust: 0, returns: 0, note: 'Huge avoidable loss.' },
        ],
      },
    },
    takeaway: 'Do not halt or discount a whole new batch over a single isolated return without testing the lot first.',
  },
  {
    id: 'case-07',
    number: 7,
    product: 'headphones',
    productName: 'SwarBeat ANC Headphones',
    batchSize: 220,
    unitPrice: 1600,
    complaintTitle: 'USB-C charging port runs hot on fast chargers',
    complaintsText:
      '4 reviewers noted the right earcup gets noticeably warm on 30W phone chargers. 220 PCBs are soldered and awaiting earcup snap-fit.',
    initialTestData: 'Assembly note: Earcups are not glued yet — PCBs are still open on trays.',
    crucialChecks: ['thermal-charge', 'pcb-bom'],
    parDays: 3,
    bestDecision: 'fix-in-production',
    checks: [
      {
        id: 'thermal-charge',
        label: '30W PD Charger Thermal Test',
        hint: 'Measure PCB charging IC temperature on 10 boards.',
        days: 2,
      },
      {
        id: 'pcb-bom',
        label: 'PCB Resistor & BOM Inspection',
        hint: 'Check current-limiting resistor value on open boards.',
        days: 1,
      },
      {
        id: 'earpad-glue',
        label: 'Earpad Adhesive Peel Check',
        hint: 'Pull-test earpad cushion glue.',
        days: 1,
      },
    ],
    findings: {
      'thermal-charge': {
        summary: 'Charging IC hits 68°C on 30W PD bricks — unsafe heat that shortens battery life.',
        missedNote: '30W PD Charger Thermal Test catches dangerous overheating on fast chargers.',
      },
      'pcb-bom': {
        summary: 'Boards are still open on trays; swapping a ₹12 thermistor/resistor on 220 PCBs fixes it cleanly.',
        missedNote: 'PCB Resistor & BOM Inspection shows the fix is cheap and easy before earcups are glued.',
      },
      'earpad-glue': {
        summary: 'Adhesive strength is well within spec.',
      },
    },
    outcomes: {
      'fix-in-production': {
        extraDays: 5,
        summaryNote: 'Paid ₹22,000 for SMD rework + 5-day delay while boards were still open; all 220 shipped cool and safe.',
        weeks: [
          { week: 1, cash: -22000, trust: 0, returns: 0, note: 'Reworked open PCBs on trays.' },
          { week: 2, cash: 110000, trust: 2, returns: 1, note: 'Cool-charging batch ships.' },
          { week: 3, cash: 96000, trust: 2, returns: 1, note: 'Strong reviews on battery safety.' },
          { week: 4, cash: 62000, trust: 1, returns: 1, note: 'Batch clears cleanly.' },
        ],
      },
      'stop-batch': {
        extraDays: 2,
        summaryNote: 'Scrapped 220 salvageable PCBs for a ₹32,000 fee when a 5-day SMD fix would have saved the run.',
        weeks: [
          { week: 1, cash: -32000, trust: 0, returns: 0, note: 'Cancelled fixable electronics batch.' },
          { week: 2, cash: 0, trust: -1, returns: 0, note: 'Out of stock.' },
          { week: 3, cash: 0, trust: 0, returns: 0, note: 'No inventory.' },
          { week: 4, cash: 0, trust: 0, returns: 0, note: 'Lost ₹2,40,000+ in net revenue.' },
        ],
      },
      'ship-discount': {
        extraDays: 0,
        summaryNote: 'Overheating charging ports cannot be solved by a discount; battery returns piled up.',
        weeks: [
          { week: 1, cash: 55000, trust: -3, returns: 16, note: 'Discounted hot-charging units ship.' },
          { week: 2, cash: -28000, trust: -6, returns: 48, note: 'Dead batteries and heat complaints.' },
          { week: 3, cash: -24000, trust: -4, returns: 32, note: 'Heavy warranty returns.' },
          { week: 4, cash: -10000, trust: -2, returns: 12, note: 'Net cash negative.' },
        ],
      },
      'ship-as-is': {
        extraDays: 0,
        summaryNote: 'Shipped 220 overheating units at full price; battery failures and safety flags wiped out profit.',
        weeks: [
          { week: 1, cash: 105000, trust: -4, returns: 22, note: 'Full-price orders ship.' },
          { week: 2, cash: -45000, trust: -8, returns: 64, note: 'Overheating reports surge.' },
          { week: 3, cash: -48000, trust: -6, returns: 52, note: 'Listing flagged for battery hazard.' },
          { week: 4, cash: -22000, trust: -3, returns: 18, note: 'Severe net loss.' },
        ],
      },
      recall: {
        extraDays: 6,
        summaryNote: 'Only 4 pilot units had gone out; launching a full recall wasted ₹46,000 on logistics.',
        weeks: [
          { week: 1, cash: -46000, trust: 1, returns: 14, note: 'Over-sized recall for 4 pilot units.' },
          { week: 2, cash: 65000, trust: 1, returns: 2, note: 'Reworked stock ships late.' },
          { week: 3, cash: 82000, trust: 1, returns: 1, note: 'Sales recover.' },
          { week: 4, cash: 52000, trust: 0, returns: 1, note: 'Profitable but ₹93,000 behind direct line fix.' },
        ],
      },
    },
    takeaway: 'Catching an electronics fault while boards are still open on trays makes line rework far cheaper than stopping.',
  },
  {
    id: 'case-08',
    number: 8,
    product: 'lunch-box',
    productName: 'TiffinKeep Insulated Lunch Box',
    batchSize: 250,
    unitPrice: 700,
    complaintTitle: 'Matte teal outer paint scuffs easily',
    complaintsText:
      '6 buyers noted the new matte teal paint shows light fingernail scuffs after a week in a bag. 250 finished boxes are packed in retail sleeves.',
    initialTestData: 'Paint shop note: Topcoat cured matte; stainless body and vacuum seal unaffected.',
    crucialChecks: ['coat-adhesion', 'seal-thermal'],
    parDays: 3,
    bestDecision: 'ship-discount',
    checks: [
      {
        id: 'coat-adhesion',
        label: 'Paint Cross-Hatch & Rub Test',
        hint: 'Test whether paint flakes off or only scuffs lightly.',
        days: 1,
      },
      {
        id: 'seal-thermal',
        label: 'Leak & Thermal Integrity Check',
        hint: 'Verify vacuum retention and silicone lid seal on 10 boxes.',
        days: 2,
      },
      {
        id: 'sleeve-print',
        label: 'Retail Sleeve Barcode Check',
        hint: 'Scan barcodes on 5 packed sleeves.',
        days: 1,
      },
    ],
    findings: {
      'coat-adhesion': {
        summary: 'Paint does not flake into food or peel; only shows light surface scuff marks.',
        missedNote: 'Paint Cross-Hatch & Rub Test confirms the finish only scuffs cosmetically.',
      },
      'seal-thermal': {
        summary: 'Zero leaks and full 6-hour heat retention — core function is 100% intact.',
        missedNote: 'Leak & Thermal Integrity Check proves every box performs properly.',
      },
      'sleeve-print': {
        summary: 'Barcodes and labels scan cleanly.',
      },
    },
    outcomes: {
      'ship-discount': {
        extraDays: 1,
        summaryNote: 'Disclosed "Soft-Matte Scuff Edition" at ₹540 (₹160 off); cleared all 250 boxes with happy buyers.',
        weeks: [
          { week: 1, cash: 42000, trust: 2, returns: 1, note: 'Honest disclosure + markdown sells steadily.' },
          { week: 2, cash: 38000, trust: 1, returns: 1, note: 'Buyers love leak-proof performance at ₹540.' },
          { week: 3, cash: 28000, trust: 1, returns: 0, note: 'Minimal returns.' },
          { week: 4, cash: 17000, trust: 0, returns: 0, note: 'Strong cash recovery.' },
        ],
      },
      'ship-as-is': {
        extraDays: 0,
        summaryNote: 'Sold easily-scuffed boxes at full ₹700 price without warning; cosmetic returns ate margin.',
        weeks: [
          { week: 1, cash: 52000, trust: -2, returns: 10, note: 'Full-price orders ship.' },
          { week: 2, cash: -4000, trust: -3, returns: 24, note: '"Looks used in 3 days" returns climb.' },
          { week: 3, cash: 6000, trust: -2, returns: 16, note: 'Rating dips to 3.7★.' },
          { week: 4, cash: 8000, trust: -1, returns: 8, note: 'Lower net profit and bruised trust.' },
        ],
      },
      'fix-in-production': {
        extraDays: 6,
        summaryNote: 'Stripping and repainting 250 assembled steel boxes cost ₹45,000 — more than the margin itself.',
        weeks: [
          { week: 1, cash: -45000, trust: 0, returns: 0, note: 'Expensive strip-and-repaint rework.' },
          { week: 2, cash: 34000, trust: 0, returns: 2, note: 'Delayed launch.' },
          { week: 3, cash: 32000, trust: 0, returns: 1, note: 'Slow recovery.' },
          { week: 4, cash: 18000, trust: 0, returns: 1, note: 'Far less cash than honest discount.' },
        ],
      },
      'stop-batch': {
        extraDays: 2,
        summaryNote: 'Paid ₹22,000 stop fee and scrapped 250 perfectly leak-proof insulated lunch boxes.',
        weeks: [
          { week: 1, cash: -22000, trust: 0, returns: 0, note: 'Scrapped functional stock.' },
          { week: 2, cash: 0, trust: -1, returns: 0, note: 'Out of stock.' },
          { week: 3, cash: 0, trust: 0, returns: 0, note: 'Zero revenue.' },
          { week: 4, cash: 0, trust: 0, returns: 0, note: 'Lost ₹1,47,000 vs discount.' },
        ],
      },
      recall: {
        extraDays: 5,
        summaryNote: 'Recalled functional lunch boxes over minor paint scuffs; wasted ₹36,000.',
        weeks: [
          { week: 1, cash: -36000, trust: 0, returns: 10, note: 'Unneeded recall.' },
          { week: 2, cash: 26000, trust: 0, returns: 1, note: 'Late discount sale.' },
          { week: 3, cash: 26000, trust: 0, returns: 0, note: 'Partial recovery.' },
          { week: 4, cash: 14000, trust: 0, returns: 0, note: 'Poor net cash.' },
        ],
      },
    },
    takeaway: 'When core function is 100% sound and only the outer finish scuffs, disclose and discount rather than repainting or scrapping.',
  },
];
